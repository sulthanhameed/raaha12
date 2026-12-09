import { useEffect, useState, type FormEvent } from 'react';
import {accountData, db, unwrap} from './data';
import { Link } from 'react-router-dom';
import { useAuth } from './BackendProvider';
import { supabase, errorMessage } from './client';
import {Messages} from './Messages';

type RequestRow = { id: string; status: string; created_at: string; total?: number; payment_status?:string; visit_date?: string; visit_time?: string };
export function Account({ onNavigate }: { onNavigate: () => void }) {
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [version,setVersion]=useState(0);
  const [admin, setAdmin] = useState(false);
  const [orders, setOrders] = useState<RequestRow[]>([]);
  const [reservations, setReservations] = useState<RequestRow[]>([]);
  useEffect(() => {
    if (!user || !supabase) return;
    let live = true;
    accountData(user.id).then(data=>{
      if(!live)return;
      setName(data.profile?.name||'');setPhone(data.profile?.phone||'');setAdmin(data.admin);
      setOrders(data.orders||[]);setReservations(data.reservations||[]);
    }).catch(e=>{if(live)setMessage(errorMessage(e));});
    return () => { live = false; };
  }, [user?.id,version]);
  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!supabase) return; setBusy(true); setMessage('');
    try {
      // Email OTP avoids hash-router conflicts and redirect allowlist issues.
      const form = new FormData(event.currentTarget);
      const email = String(form.get('email')).trim();
      const code = String(form.get('code') || '').trim();
      if (code) {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error) throw error;
        setMessage('Signed in.');
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email });
        if (error) throw error;
        setMessage('Check your email for a sign-in code, then enter it below.');
      }
    } catch (e) { setMessage(errorMessage(e)); } finally { setBusy(false); }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase || !user) return; setBusy(true);
    try { unwrap(await db().from('profiles').upsert({id:user.id,name:name.trim(),phone:phone.trim()}));setMessage('Profile saved.'); }
    catch(e){setMessage(errorMessage(e));}finally{setBusy(false);}
  };
  if (!supabase) return <p>Set up Supabase using DEPLOYMENT.md to enable customer accounts.</p>;
  return <div className="backend-stack"><h2>{user ? 'Your account' : 'Sign in to Raaha'}</h2>
    {message && <p role="status">{message}</p>}
    {!user ? <form onSubmit={login} className="backend-stack">
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Email code (leave empty to request one)<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" /></label>
      <button className="btn btn-dark" disabled={busy}>{busy ? 'Please wait…' : 'Send code / Sign in'}</button>
    </form> : <>
      <p>{user.email}</p>
      <form onSubmit={save} className="backend-stack">
        <label>Name<input value={name} maxLength={100} onChange={e => setName(e.target.value)} required /></label>
        <label>Phone<input value={phone} maxLength={30} onChange={e => setPhone(e.target.value)} type="tel" /></label>
        <button className="btn btn-dark" disabled={busy}>Save profile</button>
      </form>
      {admin && <Link to="/admin" onClick={onNavigate}>Open restaurant admin</Link>}
      <button type="button" onClick={()=>setVersion(v=>v+1)}>Refresh orders & table requests</button>
      <p>Requests are pending until restaurant staff confirm them. Check the status below; payment and order acceptance are separate.</p>
      <h3>Your latest orders</h3>{!orders.length && <p>No orders yet.</p>}
      {orders.map(o => <p key={o.id}>#{o.id.slice(0, 8)} · ₹{o.total} · {o.status} · Payment: {o.payment_status}</p>)}
      <h3>Your table requests</h3>{!reservations.length && <p>No table requests yet.</p>}
      {reservations.map(r => <p key={r.id}>#{r.id.slice(0,8)} · {r.visit_date} {r.visit_time} · {r.status}</p>)}
      <Messages key={user.id} staff={admin}/>
      <button className="btn btn-outline" onClick={async () => { const { error } = await supabase!.auth.signOut(); setMessage(error ? error.message : 'Signed out.'); }}>Sign out</button>
    </>}
  </div>;
}
