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
test('sign up without session requests confirmation, never claims a login',async()=>{
 const {auth,calls}=fakeAuth();
 assert.match(await submitPasswordAuth(auth,'signup',input),/confirmation link/);
 assert.equal(calls[0].name,'signUp');
 assert.deepEqual(calls[0].args[0].options,{emailRedirectTo:input.redirectTo});
});
test('sign up can reflect an existing server-side autoconfirm policy without changing it',async()=>{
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
