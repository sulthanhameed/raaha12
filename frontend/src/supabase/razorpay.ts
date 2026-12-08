type Confirmation={razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string};
type CheckoutOptions={key:string;amount:number;currency:string;name:string;order_id:string;prefill:{email:string};handler:(value:Confirmation)=>void;modal:{ondismiss:()=>void}};
declare global { interface Window { Razorpay?:new(options:CheckoutOptions)=>{open:()=>void;on:(event:string,callback:()=>void)=>void}; } }
let scriptPromise:Promise<void>|undefined;
function loadCheckout() {
 if(window.Razorpay)return Promise.resolve();
 if(!scriptPromise)scriptPromise=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.async=true;
  script.onload=()=>{if(window.Razorpay)resolve();else{scriptPromise=undefined;script.remove();reject(Error('Payment checkout failed to initialize.'));}};
  script.onerror=()=>{scriptPromise=undefined;script.remove();reject(Error('Could not load payment checkout. Check your connection and retry.'));};
  document.head.appendChild(script);
 });return scriptPromise;
}
export async function payWithRazorpay(payment:{key:string;razorpayOrderId:string;amount:number;currency:string;email:string}) {
 await loadCheckout();
 return new Promise<Confirmation>((resolve,reject)=>{
  const checkout=new window.Razorpay!({key:payment.key,amount:payment.amount,currency:payment.currency,name:'Raaha Restaurant & Grill',order_id:payment.razorpayOrderId,prefill:{email:payment.email},handler:resolve,modal:{ondismiss:()=>reject(Error('Checkout closed. No payment confirmation received. Check Account before retrying.'))}});
  checkout.on('payment.failed',()=>reject(Error('Payment did not complete. Check Account before retrying.')));
  checkout.open();
 });
}
