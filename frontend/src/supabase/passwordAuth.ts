import type {SupabaseClient} from '@supabase/supabase-js';

export type AuthMode='signin'|'signup'|'reset'|'recovery';
type PasswordClient=Pick<SupabaseClient['auth'],'signInWithPassword'|'signUp'|'resetPasswordForEmail'|'updateUser'>;
export async function submitPasswordAuth(auth:PasswordClient,mode:AuthMode,input:{email:string;password:string;confirmation:string;redirectTo:string}) {
 const email=input.email.trim();
 if(mode!=='recovery'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid email address.');
 if(mode==='signup'||mode==='recovery') {
  if(input.password.length<8||input.password.length>128)throw Error('Choose a password between 8 and 128 characters.');
  if(input.password!==input.confirmation)throw Error('Passwords do not match.');
 }
 if(mode==='signin') {
  if(!input.password)throw Error('Enter your password.');
  const {error}=await auth.signInWithPassword({email,password:input.password});
  if(error)throw error;
  return 'Signed in.';
 }
 if(mode==='signup') {
  const {data,error}=await auth.signUp({email,password:input.password,options:{emailRedirectTo:input.redirectTo}});
  if(error)throw error;
  return data.session?'Account created. You are signed in.':'If this address is eligible, check your email for the account confirmation link. After confirming, sign in with your password.';
 }
 if(mode==='reset') {
  const {error}=await auth.resetPasswordForEmail(email,{redirectTo:input.redirectTo});
  if(error)throw error;
  return 'If an account exists, a password reset link has been requested. Open it in this same browser to set your password. Check Spam too.';
 }
 const {error}=await auth.updateUser({password:input.password});
 if(error)throw error;
 return 'Password saved. You are signed in.';
}
