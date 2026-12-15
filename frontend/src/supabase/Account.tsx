import { useEffect, useState, type FormEvent } from 'react';
import {accountData, db, unwrap} from './data';
import { Link } from 'react-router-dom';
import { useAuth } from './BackendProvider';
import { supabase, errorMessage } from './client';
import {Messages} from './Messages';
import {PasswordForm} from './PasswordForm';

type RequestRow = { id: string; status: string; created_at: string; total?: number; payment_status?:string; visit_date?: string; visit_time?: string };
export function Account({ onNavigate }: { onNavigate: () => void }) {
  const { user, recovery, finishRecovery } = useAuth();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [version,setVersion]=useState(0);
  const [admin, setAdmin] = useState(false);
  const [orders, setOrders] = useState<RequestRow[]>([]);
  const [reservations, setReservations] = useState<RequestRow[]>([]);
  useEffect(() => {
    setName('');setPhone('');setAdmin(false);setOrders([]);setReservations([]);setMessage('');
    if (!user || !supabase) return;
    let live = true;
    accountData(user.id).then(data=>{
      if(!live)return;
      setName(data.profile?.name||'');setPhone(data.profile?.phone||'');setAdmin(data.admin);
      setOrders(data.orders||[]);setReservations(data.reservations||[]);
    }).catch(e=>{if(live)setMessage(errorMessage(e));});
    return () => { live = false; };
  }, [user?.id,version]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase || !user) return; setBusy(true);
    try { unwrap(await db().from('profiles').upsert({id:user.id,name:name.trim(),phone:phone.trim()}));setMessage('Profile saved.'); }
    catch(e){setMessage(errorMessage(e));}finally{setBusy(false);}
  };
  if (!supabase) return <p>Set up Supabase using DEPLOYMENT.md to enable customer accounts.</p>;
  if(!user || recovery)return <PasswordForm key={recovery?'recovery':'login'} recovery={recovery} onRecovered={()=>{finishRecovery();setMessage('Password saved. You are signed in.');}}/>;
  return <div className="backend-stack account-profile"><header className="account-welcome"><span className="eyebrow">YOUR DETAILS</span><h2>At home at <em>Raaha.</em></h2><p>Your details, orders and a little time around our table.</p></header>
    {message && <p role="status">{message}</p>}
      <p>{user.email}</p>
      <form onSubmit={save} className="backend-stack">
        <label className="m3-field"><span>Your name</span><input value={name} maxLength={100} onChange={e => setName(e.target.value)} required /></label>
        <label className="m3-field"><span>Phone number</span><input value={phone} maxLength={30} onChange={e => setPhone(e.target.value)} type="tel" /></label>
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
  </div>;
}
