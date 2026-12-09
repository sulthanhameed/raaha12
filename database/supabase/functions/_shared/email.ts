import type {SupabaseClient} from 'npm:@supabase/supabase-js@2.120.0';
import {take} from './handlers.ts';
export type EmailConfig={apiKey:string;from:string;recipient:string};
export async function drainOrderEmails(service:SupabaseClient,config:EmailConfig,send:typeof fetch=fetch) {
  if(!config.apiKey||!config.from)throw Error('Configure RESEND_API_KEY and MAIL_FROM.');
  const jobs=take(await service.rpc('claim_order_emails'));
  for(const job of jobs||[]) {
    try {
      const event=job.event||'payment_captured';
      let subject:string,text:string;
      if(event==='customer_message') {
        const message=take(await service.from('customer_messages').select('customer_id,body,created_at').eq('id',job.message_id).single());
        if(!message)throw Error('Message missing.');
        const identity=take(await service.from('customer_emails').select('email').eq('user_id',message.customer_id).maybeSingle());
        subject='Raaha new customer message';
        text=`Customer: ${identity?.email||message.customer_id}\nSent: ${message.created_at}\n\n${message.body}\n\nOpen Restaurant admin → Messages to reply. Do not reply to this automated email.`;
      } else if(event==='reservation_created') {
        const booking=take(await service.from('reservations').select('*').eq('id',job.reservation_id).single());
        if(!booking)throw Error('Reservation missing.');
        const identity=take(await service.from('customer_emails').select('email').eq('user_id',booking.user_id).maybeSingle());
        subject=`Raaha table request #${booking.id.slice(0,8)}`;
        text=`New table request ${booking.id}\nName: ${booking.name}\nPhone: ${booking.phone}\nEmail: ${identity?.email||''}\nGuests: ${booking.guests}\nDate: ${booking.visit_date}\nTime: ${booking.visit_time} (Asia/Kolkata)\nMessage: ${booking.message}\nStatus: ${booking.status}\nOpen restaurant admin to review. This is not an automatic booking confirmation.`;
      } else if(event==='customer_registered'||event==='customer_verified') {
        const identity=take(await service.from('customer_emails').select('email').eq('user_id',job.user_id).maybeSingle());
        if(!identity)throw Error('Customer identity missing.');
        subject=event==='customer_verified'?'Raaha customer email verified':'Raaha new customer signup';
        text=`${subject}\nCustomer ID: ${job.user_id}\nEmail: ${identity.email}\nThis is a staff notification only. Verification links and tokens are sent only to the customer, never included here.`;
      } else if(event==='payment_captured'||event==='order_created') {
      const [o,i]=await Promise.all([service.from('orders').select('*').eq('id',job.order_id).single(),service.from('order_items').select('name,quantity,unit_price').eq('order_id',job.order_id)]);
      const order=take(o),items=take(i)||[];
      if(!order)throw Error('Order missing.');
      const [p,e]=await Promise.all([service.from('profiles').select('name,phone').eq('id',order.user_id).maybeSingle(),service.from('customer_emails').select('email').eq('user_id',order.user_id).maybeSingle()]);
      const profile=take(p),identity=take(e);
        const paid=event==='payment_captured';
        subject=`Raaha ${paid?'paid order':'new order'} #${order.id.slice(0,8)}`;
        text=`${paid?'Payment received for':'New order created:'} ${order.id}\nCustomer: ${profile?.name||''}\nEmail: ${identity?.email||''}\nPhone: ${profile?.phone||''}\n\n${items.map((item:{quantity:number;name:string;unit_price:number})=>`${item.quantity} x ${item.name}: INR ${item.unit_price} each`).join('\n')}\n\nTotal: INR ${order.total}\nPayment status: ${order.payment_status||'unpaid'}\nRestaurant status: ${order.status}\n${paid?'Payment receipt is separate from staff acceptance.':'This notification is NOT proof of payment. Check payment status before fulfilling.'} Open restaurant admin to review.`;
      } else throw Error('Unsupported notification event.');
      const response=await send('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(20000),
        headers:{Authorization:`Bearer ${config.apiKey}`,'Content-Type':'application/json','Idempotency-Key':event==='payment_captured'?`raaha-${job.order_id}-paid`:`raaha-${job.id}-${event}`},
        body:JSON.stringify({from:config.from,to:[config.recipient],subject,text}),
      });
      if(!response.ok)throw Error(`email_http_${response.status}`);
      take(await service.from('email_outbox').update({state:'sent',sent_at:new Date().toISOString(),last_error:null}).eq('id',job.id));
    }catch {
      console.error('Order email failed',{jobId:job.id});
      take(await service.from('email_outbox').update({state:'pending',next_attempt:new Date(Date.now()+Math.min(3600000,30000*2**job.attempts)).toISOString(),last_error:'delivery_failed'}).eq('id',job.id));
    }
  }
}
