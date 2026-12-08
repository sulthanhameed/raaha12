import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {createHandlers} from './handlers.ts';
import {drainOrderEmails} from './email.ts';
import type {GatewayPayment} from './security.ts';
declare const EdgeRuntime: {waitUntil(promise:Promise<unknown>):void};
const env=(name:string)=>Deno.env.get(name)||'';
export function runtime() {
  const url=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),secret=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!secret)throw Error('Supabase function runtime configuration is missing.');
  const origins=env('ALLOWED_ORIGINS').split(',').map(s=>s.trim()).filter(Boolean);
  if(origins.some(origin=>!/^https?:\/\/[^/]+$/.test(origin)))throw Error('ALLOWED_ORIGINS must contain exact origins without paths or wildcards.');
  const config={origins,keyId:env('RAZORPAY_KEY_ID'),keySecret:env('RAZORPAY_KEY_SECRET'),webhookSecret:env('RAZORPAY_WEBHOOK_SECRET'),workerSecret:env('EMAIL_WORKER_SECRET')};
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const publicDb=createClient(url,anon,options),service=createClient(url,secret,options);
  const gateway=async <T>(path:string,body?:unknown):Promise<T>=>{
    if(!config.keyId||!config.keySecret)throw Error('Payment gateway is not configured.');
    const response=await fetch(`https://api.razorpay.com/v1/${path}`,{method:body?'POST':'GET',signal:AbortSignal.timeout(20000),headers:{Authorization:`Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(!response.ok)throw Error('Payment provider request failed.');
    return await response.json() as T;
  };
  const drainEmails=()=>drainOrderEmails(service,{apiKey:env('RESEND_API_KEY'),from:env('MAIL_FROM'),recipient:env('ORDER_NOTIFICATION_EMAIL')||'sultham456@gmail.com'});
  return createHandlers({config,service,
    authenticate:async token=>{
      const {data,error}=await publicDb.auth.getUser(token);
      if(error||!data.user)return null;
      return {id:data.user.id,email:data.user.email,db:createClient(url,anon,{...options,global:{headers:{Authorization:`Bearer ${token}`}}})};
    },
    createGatewayOrder:(amount,receipt)=>gateway<{id:string}>('orders',{amount,currency:'INR',receipt,notes:{restaurant_order_id:receipt}}),
    fetchPayment:id=>gateway<GatewayPayment>(`payments/${encodeURIComponent(id)}`),
    drainEmails,
    afterCapture:()=>{
      const work=drainEmails().catch(()=>console.error('Order email processing needs retry.'));
      if(typeof EdgeRuntime!=='undefined')EdgeRuntime.waitUntil(work);
      // The scheduled worker is the durable retry path, not this best-effort task.
    },
  });
}
