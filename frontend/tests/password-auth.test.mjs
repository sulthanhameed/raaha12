import test from 'node:test';
import assert from 'node:assert/strict';
import {submitPasswordAuth} from '../src/supabase/passwordAuth.ts';
const input={email:' guest@example.test ',password:'a-test-password-42',confirmation:'a-test-password-42',redirectTo:'https://restaurant.example/'};
function fakeAuth({session=null,error=null}={}) {
 const calls=[];
 const auth=Object.fromEntries(['signInWithPassword','signUp','resetPasswordForEmail','updateUser'].map(name=>[name,async(...args)=>{calls.push({name,args});return {data:{session},error};}]));
 return {auth,calls};
}
test('sign in uses email/password only, trimming email but not password',async()=>{
 const {auth,calls}=fakeAuth();
 assert.equal(await submitPasswordAuth(auth,'signin',{...input,password:' password with spaces '}),'Signed in.');
 assert.deepEqual(calls,[{name:'signInWithPassword',args:[{email:'guest@example.test',password:' password with spaces '}]}]);
});
test('sign up without session never claims a login or requests email confirmation',async()=>{
 const {auth,calls}=fakeAuth();
 const message=await submitPasswordAuth(auth,'signup',input);
 assert.match(message,/No sign-in session/);
 assert.doesNotMatch(message,/confirm|check your email|Account created/i);
 assert.equal(calls[0].name,'signUp');
 assert.deepEqual(calls[0].args,[{email:'guest@example.test',password:input.password}]);
});
test('sign up signs in immediately when Supabase returns an autoconfirmed session',async()=>{
 const {auth}=fakeAuth({session:{access_token:'mock-only'}});
 assert.equal(await submitPasswordAuth(auth,'signup',input),'Account created. You are signed in.');
});
test('invalid input and password mismatch do not call Auth',async()=>{
 const {auth,calls}=fakeAuth();
 for(const values of [{password:'short',confirmation:'short'},{confirmation:'different'},{email:'not-email'},{password:'x'.repeat(129),confirmation:'x'.repeat(129)}]) {
  await assert.rejects(()=>submitPasswordAuth(auth,'signup',{...input,...values}));
 }
 assert.equal(calls.length,0);
});
test('password reset requests a same-site callback without account enumeration',async()=>{
 const {auth,calls}=fakeAuth();
 assert.match(await submitPasswordAuth(auth,'reset',input),/^If an account exists/);
 assert.deepEqual(calls,[{name:'resetPasswordForEmail',args:['guest@example.test',{redirectTo:input.redirectTo}]}]);
});
test('recovery sets password through authenticated SDK, not database writes',async()=>{
 const {auth,calls}=fakeAuth();
 assert.match(await submitPasswordAuth(auth,'recovery',{...input,email:''}),/Password saved/);
 assert.deepEqual(calls,[{name:'updateUser',args:[{password:input.password}]}]);
});
test('Auth errors are surfaced and no success is invented',async()=>{
 for(const mode of ['signin','signup','reset','recovery']) {
  const {auth}=fakeAuth({error:Error('Auth request rejected')});
  await assert.rejects(()=>submitPasswordAuth(auth,mode,input),/Auth request rejected/);
 }
});

test('signup UI and local Auth config do not require email confirmation',async()=>{
 const {readFileSync}=await import('node:fs');
 const form=readFileSync(new URL('../src/supabase/PasswordForm.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(form,/confirm your email|confirmation link/i);
 const config=readFileSync(new URL('../../database/supabase/config.toml',import.meta.url),'utf8');
 assert.match(config,/enable_confirmations = false/);
});
