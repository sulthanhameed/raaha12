import { createClient } from '@supabase/supabase-js';
import { supabase } from './client';
export function db() {
  if (!supabase) throw Error('Supabase is not configured. Follow DEPLOYMENT.md.');
  return supabase;
}
export function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw Error(result.error.message);
  return result.data;
}
export async function accountData(userId: string) {
  const client = db();
  const [profile, admin, orders, reservations] = await Promise.all([
    client.from('profiles').select('name,phone').eq('id', userId).maybeSingle(),
    client.rpc('is_admin'),
    client.from('orders').select('id,status,total,payment_status,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
    client.from('reservations').select('id,status,visit_date,visit_time,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
  ]);
  return { profile: unwrap(profile), admin: !!unwrap(admin), orders: unwrap(orders), reservations: unwrap(reservations) };
}
// Freeze the bearer token for a queued cart operation. A later sign-in must
// never cause the previous customer's queued cart to overwrite another cart.
export async function customerDb(expectedUserId: string) {
  const { data, error } = await db().auth.getSession();
  if (error) throw error;
  if (data.session?.user.id !== expectedUserId) throw Error('Account changed. Please retry.');
  const token=data.session.access_token;
  return createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    accessToken: async()=>token,
  });
}
export async function paymentFunction<T>(action: 'checkout' | 'verify', body: unknown): Promise<T> {
  const client = db();
  const { data: session, error: authError } = await client.auth.getSession();
  if (authError) throw authError;
  if (!session.session) throw Error('Sign in before checkout.');
  const { data, error } = await client.functions.invoke(`payments/${action}`, { body: body as Record<string, unknown>, headers: { Authorization: `Bearer ${session.session.access_token}` } });
  if (error) {
    let message = error.message;
    if (error.context instanceof Response) {
      const response = await error.context.json().catch(() => null);
      message = response?.error || message;
    }
    throw Error(message);
  }
  return data as T;
}
