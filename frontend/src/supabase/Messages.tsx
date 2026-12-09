import {useEffect,useState,type FormEvent} from 'react';
import {db,unwrap} from './data';
import {errorMessage} from './client';
import {useAuth} from './BackendProvider';

type Message={id:string;customer_id:string;sender_role:string;body:string;created_at:string};
export function Messages({staff=false}:{staff?:boolean}) {
 const {user}=useAuth();
 const [rows,setRows]=useState<Message[]>([]),[selected,setSelected]=useState('');
 const [identities,setIdentities]=useState<Record<string,string>>({});
 const [body,setBody]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{
  let live=true;setRows([]);setNotice('');setBusy(true);
  if(!user){setBusy(false);return;}
  (async()=>{
   const result=unwrap(await db().from('customer_messages').select('id,customer_id,sender_role,body,created_at').order('created_at',{ascending:false}).limit(200)) as Message[];
   let labels:Record<string,string>={};
   if(staff&&result.length){const ids=[...new Set(result.map(r=>r.customer_id))];const people=unwrap(await db().from('customer_emails').select('user_id,email').in('user_id',ids));labels=Object.fromEntries((people||[]).map(p=>[p.user_id,p.email]));}
   if(live){setRows(result.reverse());setIdentities(labels);setSelected(current=>staff?(result.some(r=>r.customer_id===current)?current:result[0]?.customer_id||''):user.id);}
  })().catch(e=>{if(live)setNotice(errorMessage(e));}).finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;};
 },[user?.id,staff,version]);
 const send=async(e:FormEvent)=>{
  e.preventDefault();if(!user||!body.trim()||busy)return;
  setBusy(true);setNotice('');
  try{unwrap(await db().rpc('send_customer_message',{p_customer_id:staff?selected:user.id,p_body:body.trim()}));setBody('');setVersion(v=>v+1);}
  catch(e){setNotice(errorMessage(e));}finally{setBusy(false);}
 };
 const customers=[...new Set(rows.map(r=>r.customer_id))];
 return <section className="backend-stack" aria-label={staff?'Customer inbox':'Messages to restaurant'}>
  <h3>{staff?'Customer inbox':'Message the restaurant'}</h3>
  <p>{staff?'Select a customer, read their enquiry and reply below. Replies appear in the customer’s Account → Messages; they are not emailed to the customer.':'Ask about an order or booking. Include its reference number if relevant. Replies appear here—return to Account and press Refresh messages. For urgent requests, call the restaurant.'}</p>
  <button type="button" disabled={busy} onClick={()=>setVersion(v=>v+1)}>Refresh messages</button>
  {staff&&<label>Customer conversation<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setBody('');}}><option value="">Select customer</option>{customers.map(id=><option key={id} value={id}>{identities[id]||id}</option>)}</select></label>}
  <p>Latest 200 messages. Refresh to check for updates.</p>
  {busy&&<p role="status">Loading / sending…</p>}
  {!busy&&!rows.filter(r=>r.customer_id===(staff?selected:user?.id)).length&&<p>No messages yet.</p>}
  <div className="backend-stack">{rows.filter(r=>r.customer_id===(staff?selected:user?.id)).map(r=><article className="backend-record" key={r.id}><strong>{r.sender_role==='staff'?'Restaurant':'Customer'}</strong> · <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString()}</time><p style={{whiteSpace:'pre-wrap'}}>{r.body}</p></article>)}</div>
  <form className="backend-stack" onSubmit={send}><label>{staff?'Reply to customer':'Your message'}<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={2000} required rows={4} disabled={busy||!user||(staff&&!selected)}/></label><small>{body.length}/2000 characters</small><button className="btn btn-dark" disabled={busy||!body.trim()||(staff&&!selected)}>{staff?'Send reply':'Send message'}</button></form>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
