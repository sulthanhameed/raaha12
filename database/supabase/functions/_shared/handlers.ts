import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { HttpError, validHmac, verifyCaptured, secretMatches, type GatewayPayment, type PaymentRow } from './security.ts';
export type Config = { origins: string[]; keyId: string; keySecret: string; webhookSecret: string; workerSecret: string };
export type Dependencies = {
  config: Config;
  service: SupabaseClient;
  authenticate: (token: string) => Promise<{ id: string; email?: string; db: SupabaseClient } | null>;
  createGatewayOrder: (amount: number, receipt: string) => Promise<{ id: string }>;
  fetchPayment: (id: string) => Promise<GatewayPayment>;
  afterCapture: () => void;
  drainEmails: () => Promise<void>;
};
export function take<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new HttpError(400, result.error.message);
  return result.data;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Invalid request object.');
  return value as Record<string, unknown>;
}
function fields(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some(k => !keys.includes(k))) throw new HttpError(400, 'Unexpected request fields.');
}
function text(value: unknown, pattern: RegExp, message: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) throw new HttpError(400, message);
  return value;
}
async function readJson(request: Request, limit = 65536) {
  // Enforce an actual streaming limit, not just a client-controlled Content-Length.
  const reader = request.body?.getReader(); if (!reader) throw new HttpError(400, 'Request body required.');
  let size=0;const chunks:Uint8Array[]=[];
  while(true) { const {value,done}=await reader.read();if(done)break;size+=value.byteLength;
    if(size>limit){await reader.cancel();throw new HttpError(413,'Request too large.');}chunks.push(value); }
  const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
  return result;
}
function json(body: unknown, status: number, cors: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });
}
export function createHandlers(deps: Dependencies) {
  const {service,config}=deps;
  const capture = async (payment: GatewayPayment) => {
    const expected=take(await service.from('payments').select('*').eq('razorpay_order_id',payment.order_id).single()) as PaymentRow | null;
    if(!expected)throw new HttpError(404,'Payment order not found.');
    verifyCaptured(payment,expected);
    const id=take(await service.rpc('record_captured_payment',{p_razorpay_order_id:payment.order_id,p_payment_id:payment.id,p_amount:Number(payment.amount),p_currency:payment.currency}));
    deps.afterCapture();return id;
  };
  const guard = (handler:(request:Request)=>Promise<unknown>,browser:boolean) => async (request: Request):Promise<Response> => {
    const origin=request.headers.get('origin');
    const cors:Record<string,string>={'Vary':'Origin'};
    if(origin && config.origins.includes(origin)) Object.assign(cors,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'});
    if(browser && origin && !config.origins.includes(origin))return json({error:'Origin not allowed.'},403,cors);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(request.method!=='POST')return json({error:'Method not allowed.'},405,cors);
    try { return json(await handler(request),200,cors); }
    catch(error) {
      const status=error instanceof HttpError?error.status:500;
      if(status>=500)console.error('Supabase function request failed',{status});
      return json({error:status>=500?'Service temporarily unavailable. Check your account before retrying.':(error as Error).message},status,cors);
    }
  };
  const payments=guard(async request=>{
    const token=/^Bearer (.+)$/i.exec(request.headers.get('authorization')||'')?.[1];
    if(!token)throw new HttpError(401,'Sign in to continue.');
    const user=await deps.authenticate(token);
    if(!user)throw new HttpError(401,'Session expired. Sign in again.');
    if(!take(await service.rpc('consume_payment_request',{p_user_id:user.id})))throw new HttpError(429,'Too many payment requests. Please wait a minute.');
    if(!config.keyId||!config.keySecret)throw new HttpError(503,'Online payments are not configured.');
    let body;try{body=object(JSON.parse(new TextDecoder().decode(await readJson(request))));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Invalid JSON.');}
    const action=new URL(request.url).pathname.split('/').pop();
    if(action==='checkout') {
      fields(body,['items','requestId']);
      const requestId=text(body.requestId,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,'Invalid request ID.');
      if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100)throw new HttpError(400,'Choose 1 to 100 dishes.');
      const items=body.items.map(value=>{const i=object(value);fields(i,['dish_id','quantity']);
        const dish_id=text(i.dish_id,/^[a-z0-9-]{1,80}$/,'Invalid dish ID.');
        if(typeof i.quantity!=='number'||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)throw new HttpError(400,'Quantity must be 1 to 20.');
        return {dish_id,quantity:i.quantity};});
      const orderId=take(await user.db.rpc('place_order',{p_items:items,p_request_id:requestId}));
      const order=take(await user.db.from('orders').select('id,user_id,total,payment_status,status').eq('id',orderId).eq('user_id',user.id).single());
      if(!order)throw new HttpError(404,'Order not found.');
      if(order.payment_status==='paid')return {id:orderId,paid:true};
      if(order.status==='cancelled')throw new HttpError(409,'This order has been cancelled.');
      const amount=Math.round(Number(order.total)*100);
      if(!Number.isSafeInteger(amount)||amount<=0)throw new HttpError(400,'Invalid order total.');
      let existing=take(await service.from('payments').select('*').eq('order_id',orderId).maybeSingle()) as PaymentRow|null;
      if(!existing) {
        const claim=await service.from('payments').insert({order_id:orderId,amount_paise:amount,currency:'INR'});
        if(claim.error && claim.error.code!=='23505')take(claim);
        if(!claim.error) {
          let provider;
          try{provider=await deps.createGatewayOrder(amount,String(orderId));}
          catch{await service.from('payments').update({state:'requires_review'}).eq('order_id',orderId);throw new HttpError(502,'Payment initialization requires review.');}
          take(await service.from('payments').update({razorpay_order_id:provider.id,state:'created'}).eq('order_id',orderId));
        }
        existing=take(await service.from('payments').select('*').eq('order_id',orderId).single());
      }
      if(!existing?.razorpay_order_id)throw new HttpError(409,'Payment initialization is pending or needs restaurant review. Do not create another order.');
      return {id:orderId,key:config.keyId,razorpayOrderId:existing.razorpay_order_id,amount:Number(existing.amount_paise),currency:existing.currency,email:user.email};
    }
    if(action==='verify') {
      fields(body,['razorpay_order_id','razorpay_payment_id','razorpay_signature']);
      const orderId=text(body.razorpay_order_id,/^order_[A-Za-z0-9]{1,90}$/,'Invalid payment order.');
      const paymentId=text(body.razorpay_payment_id,/^pay_[A-Za-z0-9]{1,90}$/,'Invalid payment ID.');
      const signature=text(body.razorpay_signature,/^[a-f0-9]{64}$/i,'Invalid payment signature.');
      const expected=take(await service.from('payments').select('*').eq('razorpay_order_id',orderId).single());
      if(!expected)throw new HttpError(404,'Payment not found.');
      const owned=take(await user.db.from('orders').select('id').eq('id',expected.order_id).eq('user_id',user.id).maybeSingle());
      if(!owned)throw new HttpError(404,'Order not found.');
      if(!await validHmac(`${orderId}|${paymentId}`,signature,config.keySecret))throw new HttpError(400,'Invalid payment signature.');
      const payment=await deps.fetchPayment(paymentId);
      if(payment.id!==paymentId||payment.order_id!==orderId)throw new HttpError(409,'Payment reference mismatch.');
      return {id:await capture(payment),paid:true};
    }
    throw new HttpError(404,'Unknown payment action.');
  },true);
  const webhook=guard(async request=>{
    if(!config.webhookSecret)throw new HttpError(503,'Webhook is not configured.');
    const raw=await readJson(request,262144);
    if(!await validHmac(raw,request.headers.get('x-razorpay-signature'),config.webhookSecret))throw new HttpError(400,'Invalid webhook signature.');
    let event;try{event=JSON.parse(new TextDecoder().decode(raw));}catch{throw new HttpError(400,'Invalid webhook JSON.');}
    if(event.event==='payment.captured') {
      const id=text(event.payload?.payment?.entity?.id,/^pay_[A-Za-z0-9]{1,90}$/,'Missing payment ID.');
      const payment=await deps.fetchPayment(id);
      if(payment.id!==id)throw new HttpError(409,'Payment reference mismatch.');
      await capture(payment);
    }
    return {received:true};
  },false);
  const emails=guard(async request=>{
    if(!config.workerSecret)throw new HttpError(503,'Email worker is not configured.');
    if(!await secretMatches(request.headers.get('x-worker-secret'),config.workerSecret))throw new HttpError(401,'Unauthorized email worker.');
    await deps.drainEmails();return {processed:true};
  },false);
  return {payments,webhook,emails};
}
