import type {SupabaseClient} from 'npm:@supabase/supabase-js@2.120.0';
import {take} from './handlers.ts';
export type EmailConfig={apiKey:string;from:string;recipient:string};
export async function drainOrderEmails(service:SupabaseClient,config:EmailConfig,send:typeof fetch=fetch) {
  if(!config.apiKey||!config.from)throw Error('Configure RESEND_API_KEY and MAIL_FROM.');
  const jobs=take(await service.rpc('claim_order_emails'));
  for(const job of jobs||[]) {
    try {
      const [o,i]=await Promise.all([service.from('orders').select('*').eq('id',job.order_id).single(),service.from('order_items').select('name,quantity,unit_price').eq('order_id',job.order_id)]);
      const order=take(o),items=take(i)||[];
      if(!order)throw Error('Order missing.');
      const [p,e]=await Promise.all([service.from('profiles').select('name,phone').eq('id',order.user_id).maybeSingle(),service.from('customer_emails').select('email').eq('user_id',order.user_id).maybeSingle()]);
      const profile=take(p),identity=take(e);
      const response=await send('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(20000),
        headers:{Authorization:`Bearer ${config.apiKey}`,'Content-Type':'application/json','Idempotency-Key':`raaha-${order.id}-paid`},
        body:JSON.stringify({from:config.from,to:[config.recipient],subject:`Raaha paid order #${order.id.slice(0,8)}`,
          text:`Payment received for order ${order.id}\nCustomer: ${profile?.name||''}\nEmail: ${identity?.email||''}\nPhone: ${profile?.phone||''}\n\n${items.map((item:{quantity:number;name:string;unit_price:number})=>`${item.quantity} x ${item.name}: INR ${item.unit_price} each`).join('\n')}\n\nTotal paid: INR ${order.total}\nRestaurant status: ${order.status}\nPayment receipt is separate from staff acceptance. Open restaurant admin to accept and fulfill this order.`}),
      });
      if(!response.ok)throw Error(`email_http_${response.status}`);
      take(await service.from('email_outbox').update({state:'sent',sent_at:new Date().toISOString(),last_error:null}).eq('id',job.id));
    }catch {
      console.error('Order email failed',{jobId:job.id});
      take(await service.from('email_outbox').update({state:'pending',next_attempt:new Date(Date.now()+Math.min(3600000,30000*2**job.attempts)).toISOString(),last_error:'delivery_failed'}).eq('id',job.id));
    }
  }
}
