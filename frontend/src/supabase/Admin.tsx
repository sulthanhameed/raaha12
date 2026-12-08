import { useEffect, useState, type FormEvent } from 'react';
import {db,unwrap} from './data';
import { Link } from 'react-router-dom';
import { useAuth } from './BackendProvider';
import { supabase, errorMessage } from './client';

type Row = Record<string, string | number | boolean | null>;
type Tab = 'categories' | 'dishes' | 'orders' | 'reservations';
const statuses = { orders: ['pending','confirmed','preparing','ready','completed','cancelled'], reservations: ['pending','confirmed','cancelled','completed'] };
export function Admin() {
  const { user } = useAuth();
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [tab, setTab] = useState<Tab>('orders');
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setAllowed(false); setChecked(false);
    if (!user || !supabase) { setChecked(true); return; }
    Promise.resolve(db().rpc('is_admin')).then(result=>{const allowed=unwrap(result);if(live){setAllowed(!!allowed);setChecked(true);}}).catch(e=>{if(live){setChecked(true);setMessage(errorMessage(e));}});
    return () => { live = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!allowed || !supabase) return;
    let live = true; setRows([]); setDraft(null); setBusy(true);
    Promise.resolve((tab==='orders'||tab==='reservations'?db().from(tab).select('*').order('created_at',{ascending:false}):db().from(tab).select('*').order('sort_order')).limit(200)).then(result=>unwrap(result) as Row[]).then(data=>{if(live){setRows(data);setMessage('');setBusy(false);}}).catch(e=>{if(live){setMessage(errorMessage(e));setBusy(false);}});
    return () => { live = false; };
  }, [allowed, tab, version]);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!draft || !supabase) return;
    setBusy(true);
    try {
      unwrap(await (editing?db().from(tab).update(draft).eq('id',draft.id):db().from(tab).insert(draft)));
      setMessage('Saved. Reload the storefront to see menu changes.');setDraft(null);setVersion(v=>v+1);
    }catch(e){setMessage(errorMessage(e));}finally{setBusy(false);}
  };
  const changeStatus = async (row: Row, status: string) => {
    if (!supabase) return; setBusy(true);
    try {unwrap(await db().from(tab).update({status}).eq('id',row.id));setVersion(v=>v+1);setMessage('Status saved.');}
    catch(e){setMessage(errorMessage(e));}finally{setBusy(false);}
  };
  const remove = async (row: Row) => {
    if (!supabase || !confirm(`Delete ${row.name}? This cannot be undone.`)) return;
    setBusy(true);try{unwrap(await db().from(tab).delete().eq('id',row.id));setMessage('Deleted.');setVersion(v=>v+1);}
    catch(e){setMessage(errorMessage(e));}finally{setBusy(false);}
  };
  return <main className="inner-main"><div className="shell backend-stack">
    <Link to="/">← Restaurant home</Link><h1>Restaurant admin</h1>
    {!checked ? <p>Checking access…</p> : !allowed ? <p role="alert">Administrator access required. Sign in using the Account button with an account provisioned as an admin.</p> : <>
      <p>Latest 200 records per view. Orders and table requests require manual confirmation. Payment status is separate from restaurant fulfillment. Refunds must be managed and reconciled in Razorpay; changing an order status does not refund money.</p>
      <div className="backend-tabs">{(['orders','reservations','categories','dishes'] as Tab[]).map(t=><button className="btn btn-outline" disabled={busy} aria-pressed={tab===t} key={t} onClick={()=>setTab(t)}>{t}</button>)}<button onClick={()=>setVersion(v=>v+1)} disabled={busy}>Refresh</button></div>
      {(tab==='dishes' || tab==='categories') && <button className="btn btn-dark" onClick={()=>{setEditing(false);setDraft(tab==='categories' ? {id:'',name:'',image:'',note:'',sort_order:0} : {id:'',category_id:'',name:'',price:0,dietary:'nonveg',image:'',portion:'',menu_page:1,available:true,sort_order:0});}}>Add {tab==='categories'?'category':'dish'}</button>}
      {draft && <form onSubmit={save} className="backend-editor backend-stack">{Object.entries(draft).map(([key,value])=><label key={key}>{key}{typeof value==='boolean' ? <input type="checkbox" checked={value} onChange={e=>setDraft({...draft,[key]:e.target.checked})}/> : <input required={!['note','portion'].includes(key)} disabled={editing && key==='id'} type={typeof value==='number'?'number':'text'} step={key==='price'?'0.01':undefined} value={String(value ?? '')} onChange={e=>setDraft({...draft,[key]:typeof value==='number'?Number(e.target.value):e.target.value})}/>}</label>)}
      <button className="btn btn-dark" disabled={busy}>Save</button><button type="button" onClick={()=>setDraft(null)}>Cancel</button>
      <label>Upload menu image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
        const file=e.target.files?.[0]; if(!file || !supabase)return;
        setBusy(true);
        try{if(file.size>5242880)throw Error('Maximum image size is 5 MB.');
          if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose JPEG, PNG or WebP.');
          const path=`${crypto.randomUUID()}.${file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg'}`;
          unwrap(await db().storage.from('menu-images').upload(path,file,{contentType:file.type}));
          const data={url:db().storage.from('menu-images').getPublicUrl(path).data.publicUrl};
          setDraft(current=>current?{...current,image:data.url}:null);
        }catch(err){setMessage(errorMessage(err));}finally{setBusy(false);}
      }}/></label></form>}
      {busy && <p role="status">Working…</p>}
      {!busy && !rows.length && <p>No records.</p>}
      {rows.map(row=><article key={String(row.id)} className="backend-record"><h3>{String(row.name || row.id)}</h3>
        {tab==='orders' || tab==='reservations' ? <>
          <dl>{Object.entries(row).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v??'')}</dd></div>)}</dl>
          <label>Status<select disabled={busy} value={String(row.status)} onChange={e=>void changeStatus(row,e.target.value)}>{statuses[tab].map(s=><option key={s}>{s}</option>)}</select></label>
          {tab==='orders' && <OrderDetails orderId={String(row.id)}/>}
        </> : <><p>{String(row.category_id||'')} {row.price!=null ? `₹${row.price}`:''} {row.available===false?'(unavailable)':''}</p><button disabled={busy} onClick={()=>{setEditing(true);setDraft({...row});}}>Edit</button> <button disabled={busy} onClick={()=>void remove(row)}>Delete</button></>}
      </article>)}
    </>}
    {message && <p role="status">{message}</p>}
  </div></main>;
}
function OrderDetails({orderId}:{orderId:string}) {
  const [text,setText]=useState('');
  return <><button onClick={async()=>{
    if(!supabase)return;
    try {
      const client=db();
      const order=unwrap(await client.from('orders').select('user_id').eq('id',orderId).single());
      if(!order)throw Error('Order not found.');
      const [items,profile,identity,payment,emails]=await Promise.all([
        client.from('order_items').select('quantity,name,unit_price').eq('order_id',orderId),
        client.from('profiles').select('name,phone').eq('id',order.user_id).maybeSingle(),
        client.from('customer_emails').select('email').eq('user_id',order.user_id).maybeSingle(),
        client.from('payments').select('state,razorpay_order_id,razorpay_payment_id').eq('order_id',orderId).maybeSingle(),
        client.from('email_outbox').select('state,attempts,sent_at').eq('order_id',orderId),
      ]);
      const data={items:unwrap(items),profile:unwrap(profile),identity:unwrap(identity),payment:unwrap(payment),emails:unwrap(emails)};
      setText(`${data.profile?.name||'No profile'} ${data.profile?.phone||''} ${data.identity?.email||''}\n${(data.items||[]).map(i=>`${i.quantity} × ${i.name} — ₹${i.unit_price} each`).join('\n')}\nPayment: ${JSON.stringify(data.payment)}\nEmail: ${JSON.stringify(data.emails)}`);
    }catch(e){setText(errorMessage(e));}
  }}>View order items & customer</button><p style={{whiteSpace:'pre-wrap'}}>{text}</p></>;
}
