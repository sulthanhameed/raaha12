import {useRef,useState,type FormEvent} from 'react';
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
 return <section className="backend-stack" aria-label="Account sign in">
  <h3>{active==='signup'?'Create your account':active==='reset'?'Reset your password':active==='recovery'?'Choose a new password':'Welcome back'}</h3>
  {!recovery&&<div className="backend-tabs"><button type="button" aria-pressed={active==='signin'} disabled={busy} onClick={()=>switchMode('signin')}>Sign in</button><button type="button" aria-pressed={active==='signup'} disabled={busy} onClick={()=>switchMode('signup')}>Create account</button></div>}
  <form className="backend-stack" onSubmit={submit}>
   {active!=='recovery'&&<label>Email<input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" maxLength={320} required disabled={busy}/></label>}
   {active!=='reset'&&<label>{active==='recovery'?'New password':'Password'}<input name="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={isNew?'new-password':'current-password'} minLength={isNew?8:undefined} maxLength={isNew?128:undefined} required disabled={busy}/></label>}
   {isNew&&<><label>Confirm password<input name="confirmation" type="password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy}/></label><small>Use 8–128 characters. Never share your password with restaurant staff.</small></>}
   <button className="btn btn-dark" disabled={busy}>{busy?'Please wait…':active==='signup'?'Create account':active==='reset'?'Send reset link':active==='recovery'?'Save new password':'Sign in'}</button>
  </form>
  {!recovery&&active!=='reset'&&<button type="button" disabled={busy} onClick={()=>switchMode('reset')}>Forgot password?</button>}
  {!recovery&&<p>Previously signed in with an email code? Use “Forgot password?” to set a password for that same account. No new account is needed.</p>}
  {active==='signup'&&<p>Supabase may require you to confirm your email once. Normal sign-in uses your password, not an emailed code.</p>}
  {notice&&<p role={failed?'alert':'status'}>{notice}</p>}
 </section>;
}
