import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandlers} from '../_shared/handlers.ts';
import {validHmac,verifyCaptured,secretMatches} from '../_shared/security.ts';
import {drainOrderEmails} from '../_shared/email.ts';
const id='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222';
const config={origins:['https://restaurant.example'],keyId:'rzp_test_example',keySecret:'test-secret',webhookSecret:'webhook-secret',workerSecret:'private-worker-secret'};
async function sign(text,key) {
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function setup({admin=false,captured=true,owned=true,limited=false}={}) {
 const calls=[],state={payment:null,verified:false,emails:0};
 const query=(table)=>{
  let method='GET',body;const q={};
  for(const name of ['select','eq','order','limit','single','maybeSingle'])q[name]=()=>q;
  for(const name of ['insert','upsert','update','delete'])q[name]=b=>{method=name;body=b;calls.push({table,method,body});return q;};
  q.then=(resolve,reject)=>Promise.resolve().then(()=>{
   if(table==='orders')return {data:owned?{id:orderId,user_id:id,total:260,payment_status:state.verified?'paid':'unpaid',status:'pending'}:null,error:null};
   if(table==='payments'){
    if(method==='insert')state.payment={...body,razorpay_order_id:null};
    if(method==='update')state.payment={...state.payment,...body};
    return {data:state.payment,error:null};
   }
   return {data:[],error:null};
  }).then(resolve,reject);return q;
 };
 const db={from:query,rpc:async(name,body)=>{calls.push({rpc:name,body});return {data:name==='is_admin'?admin:orderId,error:null};}};
 const service={from:query,rpc:async(name,body)=>{calls.push({rpc:name,body});if(name==='consume_payment_request')return {data:!limited,error:null};state.verified=true;return {data:orderId,error:null};}};
 const handlers=createHandlers({config,service,authenticate:async token=>token==='valid'?{id,email:'customer@example.test',db}:null,
  createGatewayOrder:async(amount,receipt)=>{calls.push({gateway:{amount,receipt}});return {id:'order_gateway'};},
  fetchPayment:async paymentId=>({id:paymentId,order_id:'order_gateway',amount:26000,currency:'INR',captured,status:captured?'captured':'authorized'}),
  afterCapture:()=>{state.emails++;},drainEmails:async()=>{state.emails++;},
 });
 const call=(path,body,headers={})=>handlers.payments(new Request(`https://project.supabase.co/functions/v1/payments/${path}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer valid',...headers},body:JSON.stringify(body)}));
 return {...handlers,call,calls,state};
}
const cart={requestId:orderId,items:[{dish_id:'shawarma-roll',quantity:2}]};
test('Web Crypto HMAC and worker secret validation',async()=>{
 assert.ok(await validHmac('body',await sign('body','key'),'key'));
 for(const sig of [null,'xyz','0'.repeat(64),await sign('changed','key')])assert.equal(await validHmac('body',sig,'key'),false);
 assert.equal(await secretMatches('correct','correct'),true);assert.equal(await secretMatches('wrong','correct'),false);
});
test('capture must match bound gateway order, amount and currency',()=>{
 const expected={razorpay_order_id:'order_a',amount_paise:26000,currency:'INR'};
 const payment={order_id:'order_a',amount:26000,currency:'INR',captured:true,status:'captured'};
 verifyCaptured(payment,expected);
 for(const patch of [{amount:1},{currency:'USD'},{order_id:'order_other'},{captured:false},{status:'authorized'}])assert.throws(()=>verifyCaptured({...payment,...patch},expected));
});
test('CORS, method, bearer validation and persistent payment limit',async()=>{
 const {payments,call}=setup();
 assert.equal((await call('checkout',cart,{Origin:'https://evil.example'})).status,403);
 assert.equal((await call('checkout',cart,{Authorization:''})).status,401);
 assert.equal((await call('checkout',cart,{Authorization:'Bearer forged'})).status,401);
 assert.equal((await payments(new Request('https://project.supabase.co/functions/v1/payments/checkout'))).status,405);
 const preflight=await payments(new Request('https://project.supabase.co/functions/v1/payments/checkout',{method:'OPTIONS',headers:{Origin:config.origins[0]}}));
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),config.origins[0]);
 assert.equal((await setup({limited:true}).call('checkout',cart)).status,429);
});
test('checkout uses DB total in paise and reuses the provider order',async()=>{
 const {call,calls}=setup();const first=await call('checkout',cart);assert.equal(first.status,200);
 const body=await first.json();assert.equal(body.amount,26000);assert.equal(body.razorpayOrderId,'order_gateway');assert.equal(body.key,config.keyId);
 assert.equal(JSON.stringify(body).includes(config.keySecret),false);
 assert.equal((await call('checkout',cart)).status,200);assert.equal(calls.filter(c=>c.gateway).length,1);
 assert.equal((await call('checkout',{...cart,amount:1})).status,400);
 assert.equal((await call('checkout',{...cart,items:[{dish_id:'shawarma-roll',quantity:2,price:1}]})).status,400);
});
test('forged proof rejected; verified capture triggers outbox processing',async()=>{
 const {call,state}=setup();await call('checkout',cart);
 const proof={razorpay_order_id:'order_gateway',razorpay_payment_id:'pay_gateway',razorpay_signature:'0'.repeat(64)};
 assert.equal((await call('verify',proof)).status,400);assert.equal(state.verified,false);
 proof.razorpay_signature=await sign('order_gateway|pay_gateway',config.keySecret);
 const response=await call('verify',proof);assert.equal(response.status,200);assert.equal((await response.json()).paid,true);assert.equal(state.emails,1);
});
test('authorized-only capture and foreign order are rejected',async()=>{
 const proof={razorpay_order_id:'order_gateway',razorpay_payment_id:'pay_gateway',razorpay_signature:await sign('order_gateway|pay_gateway',config.keySecret)};
 const a=setup({captured:false});await a.call('checkout',cart);assert.equal((await a.call('verify',proof)).status,409);assert.equal(a.state.verified,false);
 const b=setup({owned:false});b.state.payment={order_id:orderId,razorpay_order_id:'order_gateway',amount_paise:26000,currency:'INR'};assert.equal((await b.call('verify',proof)).status,404);
});
test('raw webhook requires valid HMAC before fetching or recording payment',async()=>{
 const {call,webhook,state}=setup();await call('checkout',cart);
 const raw=JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_gateway'}}}});
 const req=sig=>new Request('https://project.supabase.co/functions/v1/razorpay-webhook',{method:'POST',headers:{'Content-Type':'application/json','x-razorpay-signature':sig},body:raw});
 assert.equal((await webhook(req('0'.repeat(64)))).status,400);assert.equal(state.verified,false);
 assert.equal((await webhook(req(await sign(raw,config.webhookSecret)))).status,200);assert.equal(state.verified,true);
});
test('email worker requires private scheduler secret',async()=>{
 const {emails,state}=setup();
 assert.equal((await emails(new Request('https://project.supabase.co/functions/v1/send-order-emails',{method:'POST'}))).status,401);
 assert.equal((await emails(new Request('https://project.supabase.co/functions/v1/send-order-emails',{method:'POST',headers:{'x-worker-secret':config.workerSecret}}))).status,200);assert.equal(state.emails,1);
});
test('Resend recipient, idempotency and durable failed-mail retry',async()=>{
 const updates=[],sent=[];let fail=false;
 const service={rpc:async()=>({data:[{id:'job',order_id:orderId,attempts:1}],error:null}),from(table){
  let body;const q={select:()=>q,eq:()=>q,single:()=>q,maybeSingle:()=>q,update:b=>{body=b;return q;},then(resolve){
   if(body){updates.push(body);return Promise.resolve({error:null}).then(resolve);}
   const data=table==='orders'?{id:orderId,user_id:id,total:260,status:'pending'}:table==='order_items'?[{name:'Shawarma',quantity:2,unit_price:130}]:table==='profiles'?{name:'Customer',phone:'9876543210'}:{email:'customer@example.test'};
   return Promise.resolve({data,error:null}).then(resolve);
  }};return q;
 }};
 const send=async(_url,options)=>{sent.push(options);return new Response('{}',{status:fail?503:200});};
 await drainOrderEmails(service,{apiKey:'fake-private-key',from:'orders@example.test',recipient:'sultham456@gmail.com'},send);
 assert.deepEqual(JSON.parse(sent[0].body).to,['sultham456@gmail.com']);assert.equal(sent[0].headers['Idempotency-Key'],`raaha-${orderId}-paid`);assert.equal(updates.at(-1).state,'sent');
 fail=true;await drainOrderEmails(service,{apiKey:'fake-private-key',from:'orders@example.test',recipient:'sultham456@gmail.com'},send);assert.equal(updates.at(-1).state,'pending');
});
test('oversized request is rejected before JSON processing',async()=>{
 const {payments}=setup();const response=await payments(new Request('https://project.supabase.co/functions/v1/payments/checkout',{method:'POST',headers:{Authorization:'Bearer valid'},body:'x'.repeat(70000)}));assert.equal(response.status,413);
});
test('booking, unpaid order and customer events notify staff without verification tokens',async()=>{
 for(const event of ['reservation_created','order_created','customer_registered','customer_verified','customer_message']) {
  const sent=[],updates=[];
  const service={rpc:async()=>({data:[{id:'notification',event,order_id:orderId,reservation_id:orderId,user_id:id,attempts:1}],error:null}),from(table){
   let update;const q={select:()=>q,eq:()=>q,single:()=>q,maybeSingle:()=>q,update:b=>{update=b;return q;},then(resolve){
    if(update){updates.push(update);return Promise.resolve({error:null}).then(resolve);}
    const data=table==='customer_messages'?{customer_id:id,body:'Please check my booking',created_at:'2027-01-01'}:table==='reservations'?{id:orderId,user_id:id,name:'Guest',phone:'9876543210',guests:'2',visit_date:'2027-01-01',visit_time:'13:00',message:'Window seat',status:'pending'}:table==='orders'?{id:orderId,user_id:id,total:130,status:'pending',payment_status:'unpaid'}:table==='order_items'?[{name:'Shawarma',quantity:1,unit_price:130}]:table==='profiles'?{name:'Guest'}:{email:'guest@example.test'};
    return Promise.resolve({data,error:null}).then(resolve);
   }};return q;
  }};
  await drainOrderEmails(service,{apiKey:'test-only',from:'orders@example.test',recipient:'sultham456@gmail.com'},async(_url,options)=>{sent.push(options);return new Response('{}');});
  assert.equal(sent.length,1);const body=JSON.parse(sent[0].body);
  assert.deepEqual(body.to,['sultham456@gmail.com']);assert.equal(updates.at(-1).state,'sent');
  assert.equal(sent[0].headers['Idempotency-Key'],`raaha-notification-${event}`);
  if(event==='reservation_created')assert.match(body.text,/Window seat/);
  if(event==='order_created')assert.match(body.text,/NOT proof of payment/);
  if(event.startsWith('customer_')){assert.match(body.text,/guest@example.test/);assert.doesNotMatch(body.text,/https?:\/\//);}
 }
});
