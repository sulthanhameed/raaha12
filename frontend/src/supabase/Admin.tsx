import { useEffect, useState, type FormEvent } from 'react';
import {db,unwrap} from './data';
import { Link } from 'react-router-dom';
import { useAuth } from './BackendProvider';
import { supabase, errorMessage } from './client';
import {Messages} from './Messages';

type Row = Record<string, string | number | boolean | null>;
type Tab = 'overview' | 'categories' | 'dishes' | 'orders' | 'reservations' | 'messages';
const sections: {id:Tab;label:string;description:string}[]=[{id:'overview',label:'Overview',description:'Your restaurant at a glance'},{id:'orders',label:'Orders',description:'Review payments and manage preparation'},{id:'reservations',label:'Table bookings',description:'Review and confirm table requests'},{id:'messages',label:'Customer inbox',description:'Read enquiries and reply to customers'},{id:'categories',label:'Menu categories',description:'Organize the restaurant menu'},{id:'dishes',label:'Dishes & prices',description:'Manage dishes, availability and images'}];
const statuses = { orders: ['pending','confirmed','preparing','ready','completed','cancelled'], reservations: ['pending','confirmed','cancelled','completed'] };
export function Admin() {
  const { user } = useAuth();
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [search,setSearch]=useState('');
  const [statusFilter,setStatusFilter]=useState('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setAllowed(false); setChecked(false);setRows([]);setDraft(null);
    if (!user || !supabase) { setChecked(true); return; }
    Promise.resolve(db().rpc('is_admin')).then(result=>{const allowed=unwrap(result);if(live){setAllowed(!!allowed);setChecked(true);}}).catch(e=>{if(live){setChecked(true);setMessage(errorMessage(e));}});
    return () => { live = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!allowed || !supabase || (tab==='messages'||tab==='overview')) return;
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
  const filteredRows=rows.filter(row=>(statusFilter==='all'||row.status===statusFilter)&&(!search||Object.values(row).some(value=>String(value??'').toLowerCase().includes(search.toLowerCase()))));
  return <main className="inner-main admin-main"><div className="shell backend-stack">
    <header className="admin-heading"><div><Link to="/">← Restaurant home</Link><span className="admin-eyebrow">RAAHA / RESTAURANT OPERATIONS</span><h1>Restaurant dashboard</h1><p>Orders, tables and conversations. One place to run your restaurant.</p></div><span className="admin-owner">{user?.email||'Staff sign-in required'}</span></header>
    {!checked ? <p>Checking access…</p> : !allowed ? <p role="alert">Administrator access required. Sign in using the Account button with an account provisioned as an admin.</p> : <>
      <p>Latest 200 records per view. Orders and table requests require manual confirmation. Payment status is separate from restaurant fulfillment. Refunds must be managed and reconciled in Razorpay; changing an order status does not refund money.</p>
      <details className="backend-record"><summary>How to manage customer requests</summary><ol><li>Orders: open “View order items & customer” to see items, contact and payment details. Confirm payment separately before preparing an order.</li><li>Reservations: read the customer’s message, date, time and guests. Select confirmed, cancelled or completed as appropriate.</li><li>Messages: choose a customer conversation and send a reply. Customers read replies from Account → Messages.</li><li>Use Refresh to load the latest requests. Status changes appear in the customer’s Account after they refresh.</li><li>Email alerts to sultham456@gmail.com require the configured email provider and scheduled worker. This dashboard remains the source of truth.</li></ol></details>
      <div className="admin-workspace"><nav className="admin-sidebar" aria-label="Dashboard sections">{sections.map(section=><button type="button" disabled={busy} aria-current={tab===section.id?'page':undefined} key={section.id} onClick={()=>{setSearch('');setStatusFilter('all');setDraft(null);setTab(section.id);}}>{section.label}<span>↗</span></button>)}</nav>
      <div className="admin-content"><div className="admin-section-heading"><div><h2>{sections.find(s=>s.id===tab)?.label}</h2><p>{sections.find(s=>s.id===tab)?.description}</p></div><button className="btn btn-outline" onClick={()=>setVersion(v=>v+1)} disabled={busy}>Refresh</button></div>
      {tab==='overview' && <Overview key={`${user?.id}-${version}`} onSelect={setTab}/> }
      {tab==='messages' && <Messages key={`${user?.id}-${version}`} staff/>}
      {tab!=='messages' && tab!=='overview' && <>
      <div className="admin-filters"><label>Search this view<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, reference or details…"/></label>{(tab==='orders'||tab==='reservations')&&<label>Request status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{statuses[tab].map(status=><option key={status}>{status}</option>)}</select></label>}</div>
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
      {!busy && !filteredRows.length && <p>No records.</p>}
      {filteredRows.map(row=><article key={String(row.id)} className="backend-record"><h3>{String(row.name || row.id)}</h3>
        {tab==='orders' || tab==='reservations' ? <>
          <dl>{Object.entries(row).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v??'')}</dd></div>)}</dl>
          <label>Status<select disabled={busy} value={String(row.status)} onChange={e=>void changeStatus(row,e.target.value)}>{statuses[tab].map(s=><option key={s}>{s}</option>)}</select></label>
          {tab==='orders' && <OrderDetails orderId={String(row.id)}/>}
        </> : <><p>{String(row.category_id||'')} {row.price!=null ? `₹${row.price}`:''} {row.available===false?'(unavailable)':''}</p><button disabled={busy} onClick={()=>{setEditing(true);setDraft({...row});}}>Edit</button> <button disabled={busy} onClick={()=>void remove(row)}>Delete</button></>}
      </article>)}
      </>}
      </div></div>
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

function Overview({onSelect}:{onSelect:(tab:Tab)=>void}) {
 const [counts,setCounts]=useState<{orders:number;bookings:number;paid:number;dishes:number}|null>(null);
 const [recent,setRecent]=useState<Row[]>([]),[error,setError]=useState('');
 useEffect(()=>{
  let live=true;
  (async()=>{
   const client=db();
   const [orders,bookings,paid,dishes,recentOrders]=await Promise.all([
    client.from('orders').select('id',{count:'exact',head:true}).eq('status','pending'),
    client.from('reservations').select('id',{count:'exact',head:true}).eq('status','pending'),
    client.from('orders').select('id',{count:'exact',head:true}).eq('payment_status','paid').in('status',['pending','confirmed','preparing','ready']),
    client.from('dishes').select('id',{count:'exact',head:true}).eq('available',true),
    client.from('orders').select('id,total,status,payment_status,created_at').order('created_at',{ascending:false}).limit(5),
   ]);
   for(const result of [orders,bookings,paid,dishes,recentOrders])unwrap(result);
   if(live){setCounts({orders:orders.count||0,bookings:bookings.count||0,paid:paid.count||0,dishes:dishes.count||0});setRecent(recentOrders.data||[]);}
  })().catch(e=>{if(live)setError(errorMessage(e));});
  return()=>{live=false;};
 },[]);
 if(error)return <p role="alert">Unable to load overview: {error}</p>;
 if(!counts)return <p role="status">Loading restaurant overview…</p>;
 return <div className="backend-stack"><div className="admin-stats">{[
  {label:'Orders awaiting review',value:counts.orders,tab:'orders' as Tab},
  {label:'Pending table requests',value:counts.bookings,tab:'reservations' as Tab},
  {label:'Paid active orders',value:counts.paid,tab:'orders' as Tab},
  {label:'Available dishes',value:counts.dishes,tab:'dishes' as Tab},
 ].map(card=><button className="admin-stat" key={card.label} onClick={()=>onSelect(card.tab)}><span>{card.label}</span><strong>{card.value}</strong><small>View details ↗</small></button>)}</div>
 <section className="backend-record"><h3>Latest orders</h3><p>Latest five orders. Payment and fulfillment are tracked separately.</p>{!recent.length?<p>No orders yet.</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Reference</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>{recent.map(row=><tr key={String(row.id)}><td>#{String(row.id).slice(0,8)}</td><td>₹{Number(row.total).toFixed(2)}</td><td>{String(row.payment_status)}</td><td>{String(row.status)}</td></tr>)}</tbody></table></div>}<button className="btn btn-outline" onClick={()=>onSelect('orders')}>Manage orders</button></section>
 <section className="admin-notice"><h3>Daily checklist</h3><p>Review pending orders → check payment → confirm bookings → answer customer messages. Press Refresh for new activity; this dashboard does not update automatically.</p><p>Restaurant inbox: <strong>sultham456@gmail.com</strong>. Email delivery requires the configured provider and scheduled worker. Never fulfill an order based only on an email alert.</p><button className="btn btn-dark" onClick={()=>onSelect('messages')}>Open customer inbox</button></section></div>;
}
