export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function requireValue<T>(value: T | null | undefined, message: string): T {
  if (value == null) throw new HttpError(400, message);
  return value;
}
export async function validHmac(message: string | Uint8Array, signature: string | null, secret: string): Promise<boolean> {
  if (!secret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = Uint8Array.from(signature.match(/../g)!, x => parseInt(x, 16));
  const data = typeof message === 'string' ? new TextEncoder().encode(message) : message;
  return crypto.subtle.verify('HMAC', key, bytes, data as BufferSource);
}
export async function secretMatches(actual: string | null, expected: string): Promise<boolean> {
  if (!actual || !expected) return false;
  const encode = (s: string) => new TextEncoder().encode(s);
  const [a,b] = await Promise.all([crypto.subtle.digest('SHA-256',encode(actual)),crypto.subtle.digest('SHA-256',encode(expected))]);
  let different=0;const x=new Uint8Array(a),y=new Uint8Array(b);
  for(let i=0;i<x.length;i++)different|=x[i]^y[i];
  return different===0;
}
export type GatewayPayment = { id: string; order_id: string; amount: number; currency: string; status: string; captured: boolean };
export type PaymentRow = { order_id: string; razorpay_order_id: string | null; amount_paise: number; currency: string; state: string };
export function verifyCaptured(payment: GatewayPayment, expected: PaymentRow) {
  if (payment.status !== 'captured' || payment.captured !== true || payment.order_id !== expected.razorpay_order_id ||
      Number(payment.amount) !== Number(expected.amount_paise) || payment.currency !== expected.currency) {
    throw new HttpError(409, 'Payment is not captured or does not match this order.');
  }
}
