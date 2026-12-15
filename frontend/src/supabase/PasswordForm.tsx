import {useRef,useState,type FormEvent} from 'react';
import {ArrowRight,Check} from 'lucide-react';
import {supabase,errorMessage} from './client';
import {submitPasswordAuth,type AuthMode} from './passwordAuth';

export function PasswordForm({recovery=false,onRecovered=()=>{}}:{recovery?:boolean;onRecovered?:()=>void}) {
 const [mode,setMode]=useState<AuthMode>('signin');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failed,setFailed]=useState(false);
 const submitting=useRef(false);
 const active:AuthMode=recovery?'recovery':mode;
 const isNew=active==='signup'||active==='recovery';
 const switchMode=(next:AuthMode)=>{setMode(next);setPassword('');setConfirmation('');setNotice('');setFailed(false);};
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(!supabase||submitting.current)return;
  submitting.current=true;setBusy(true);setNotice('');setFailed(false);
  try {
   // PKCE callbacks use the site path/query, not a HashRouter fragment.
   const message=await submitPasswordAuth(supabase.auth,active,{email,password,confirmation,redirectTo:window.location.origin+window.location.pathname});
   setNotice(message);setPassword('');setConfirmation('');
   if(active==='recovery')onRecovered();
  }catch(error){setFailed(true);setNotice(errorMessage(error));}
  finally{submitting.current=false;setBusy(false);}
 };
 return <section className="account-auth" aria-label="Account sign in">
  <header className="account-welcome">
   <span className="eyebrow">{active==='reset'||active==='recovery'?'ACCOUNT HELP':'YOUR DETAILS'}</span>
   <h2>{active==='reset'?<>A fresh <em>start.</em></>:active==='recovery'?<>Make it <em>yours.</em></>:<>Welcome to <em>Raaha.</em></>}</h2>
   <p>{active==='signup'?'A place for your favourites, orders and moments around our table.':active==='reset'?'Enter your email and we’ll send you a link to choose a new password.':active==='recovery'?'Choose a new password to get back to your Raaha account.':'Good food. Familiar faces. Sign in and make yourself at home.'}</p>
  </header>
  {!recovery&&active!=='reset'&&<div className="account-auth-switch" role="group" aria-label="Account options"><button type="button" aria-pressed={active==='signin'} disabled={busy} onClick={()=>switchMode('signin')}>Sign in</button><button type="button" aria-pressed={active==='signup'} disabled={busy} onClick={()=>switchMode('signup')}>Create account</button></div>}
  <form className="account-auth-form" onSubmit={submit}>
   {active!=='recovery'&&<label className="m3-field"><span>Email address</span><input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" maxLength={320} required disabled={busy}/></label>}
   {active!=='reset'&&<label className="m3-field"><span>{active==='recovery'?'New password':'Password'}</span><input name="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={isNew?'new-password':'current-password'} placeholder={isNew?'Choose a password':'Enter your password'} minLength={isNew?8:undefined} maxLength={isNew?128:undefined} required disabled={busy}/></label>}
   {isNew&&<><label className="m3-field"><span>Confirm password</span><input name="confirmation" type="password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Re-enter your password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy}/></label><small className="account-form-hint">Use 8–128 characters. Keep your password private.</small></>}
   {active==='signin'&&<button className="account-text-action account-forgot" type="button" disabled={busy} onClick={()=>switchMode('reset')}>Forgot password?</button>}
   <button className="btn btn-dark account-submit" disabled={busy}>{busy?'Please wait…':active==='signup'?'Create account':active==='reset'?'Send reset link':active==='recovery'?'Save new password':'Sign in'}{active==='recovery'?<Check size={18} aria-hidden="true"/>:<ArrowRight size={18} aria-hidden="true"/>}</button>
  </form>
  {active==='reset'&&<button className="account-text-action account-back" type="button" disabled={busy} onClick={()=>switchMode('signin')}>← Back to sign in</button>}
  {notice&&<p className={`account-auth-notice${failed?' is-error':''}`} role={failed?'alert':'status'}>{notice}</p>}
  {active==='signup'&&<p className="account-form-hint">You may need to confirm your email once before signing in.</p>}
  {!recovery&&<details className="account-auth-help"><summary>Already visited us with an email code?</summary><p>Use “Forgot password?” with the same email to set a password. Your orders and bookings stay with your account.</p></details>}
 </section>;
}
