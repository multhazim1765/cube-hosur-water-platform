'use client'
import React,{useState} from 'react'
import {LogIn,KeyRound,MailCheck,UserPlus,FlaskConical} from 'lucide-react'
import {clientFetch,navigateTo,appLink} from '../lib/client-runtime'

type Mode='sign-in'|'forgot'|'reset'|'invite'
type Invite={token:string,email:string,name:string,role:string,expires:string,existing:boolean}

function Brand(){
 return <div className="authbrand"><svg viewBox="0 0 44 48" width="36" fill="none" aria-hidden="true"><path d="M22 2 41 13 22 24 3 13Z" fill="#63c5ff"/><path d="M3 16 20.5 26 20.5 46 3 36Z" fill="#3488ff"/><path d="M23.5 26 41 16 41 36 23.5 46Z" fill="#c9e6ff"/><path d="M3 24 20.5 34M23.5 34 41 24" stroke="#11264a" strokeWidth="3"/></svg><span>CUBE<small>IIT MADRAS</small></span></div>
}

async function post(url:string,body:unknown){
 const res=await clientFetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Cube':'1'},body:JSON.stringify(body),credentials:'same-origin'})
 const data=await res.json().catch(()=>({})) as {error?:string,message?:string,code?:string}
 return {ok:res.ok,status:res.status,message:data.error||data.message||''}
}

/** Single mobile-friendly screen for sign-in, password reset and invitation acceptance. */
export default function AuthScreen({mode:initial,local=false,token='',invite,problem=''}:{mode:Mode,local?:boolean,token?:string,invite?:Invite|null,problem?:string}){
 const [mode,setMode]=useState<Mode>(initial),[busy,setBusy]=useState(false),[error,setError]=useState(problem),[done,setDone]=useState('')
 function swap(m:Mode){setMode(m);setError('');setDone('')}
 async function run(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(busy)return
  const f=new FormData(e.currentTarget),get=(k:string)=>String(f.get(k)||'')
  setBusy(true);setError('');setDone('')
  try{
   if(mode==='sign-in'){
    const r=await post('/api/auth/sign-in/email',{email:get('email').trim(),password:get('password'),rememberMe:true})
    if(!r.ok)throw Error(r.status===429?'Too many attempts. Wait a minute and try again.':r.status===401||r.status===400?'Email or password is incorrect.':r.message||'Sign-in failed. Try again.')
    navigateTo('/')
    return
   }
   if(mode==='forgot'){
    const r=await post('/api/auth/request-password-reset',{email:get('email').trim(),redirectTo:appLink('/reset-password')})
    if(!r.ok&&r.status!==400)throw Error(r.status===429?'Too many requests. Try again in a few minutes.':'Could not send the reset email. Try again.')
    setDone('If that email belongs to a team member, a reset link is on its way. It expires in 1 hour.')
    return
   }
   const password=get('password')
   if(password!==get('confirm'))throw Error('The passwords do not match.')
   if(mode==='reset'){
    const r=await post('/api/auth/reset-password',{newPassword:password,token})
    if(!r.ok)throw Error(r.message.toLowerCase().includes('token')?'This reset link is invalid or has expired. Request a new one.':r.message||'Could not reset the password.')
    setDone('Password updated. Other sessions were signed out. Sign in with your new password.')
    setMode('sign-in')
    return
   }
   const r=await post('/api/invitations',{token,password,name:get('name')})
   if(!r.ok)throw Error(r.message||'The invitation could not be accepted.')
   navigateTo('/')
  }catch(err){setError(err instanceof Error?err.message:'Something went wrong. Try again.')}
  finally{setBusy(false)}
 }
 async function openLocal(){
  setBusy(true);setError('')
  const res=await clientFetch('/api/local',{method:'POST',headers:{'X-Cube':'1'}}).catch(()=>null)
  if(res?.ok){navigateTo('/');return}
  setBusy(false);setError('Local demo access is disabled on this server.')
 }
 const passwordFields=<>
  <label>{mode==='invite'&&invite?.existing?'Your current password':'New password'}<input name="password" type="password" required minLength={10} maxLength={128} autoComplete={mode==='invite'&&invite?.existing?'current-password':'new-password'}/></label>
  <label>Confirm password<input name="confirm" type="password" required minLength={10} maxLength={128} autoComplete={mode==='invite'&&invite?.existing?'current-password':'new-password'}/></label>
  {!(mode==='invite'&&invite?.existing)&&<small>At least 10 characters. A passphrase is easiest to remember.</small>}
 </>
 const heading:Record<Mode,[string,string]>={
  'sign-in':['Sign in','Use the email address your project manager invited.'],
  forgot:['Reset your password','Enter your email and we will send a reset link.'],
  reset:['Choose a new password','Signing in again will be required on your other devices.'],
  invite:['Accept invitation',invite?`${invite.name} · ${invite.role}`:'Invitation unavailable'],
 }
 const [title,sub]=heading[mode]
 const icon={'sign-in':LogIn,forgot:MailCheck,reset:KeyRound,invite:UserPlus}[mode]
 const Icon=icon
 return <main className="auth">
  <section className="authcard">
   <Brand/>
   <div className="authhead"><span className="box blue"><Icon size={20}/></span><div><h1>{title}</h1><small>{sub}</small></div></div>
   {done&&<div className="notice" role="status">{done}</div>}
   {mode==='invite'&&!invite?<div className="notice danger" role="alert">{error||'This invitation link is invalid, expired or already used. Ask your project manager to send a new one.'}</div>:
   <form onSubmit={run} key={mode}>
    {mode==='invite'&&invite&&<><label>Email<input value={invite.email} readOnly autoComplete="username"/></label>{!invite.existing&&<label>Your name<input name="name" defaultValue={invite.name} required maxLength={120} autoComplete="name"/></label>}{invite.existing&&<small>An account already exists for this email. Confirm its password to accept.</small>}</>}
    {(mode==='sign-in'||mode==='forgot')&&<label>Email<input name="email" type="email" required autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false}/></label>}
    {mode==='sign-in'&&<label>Password<input name="password" type="password" required autoComplete="current-password"/></label>}
    {(mode==='reset'||mode==='invite')&&passwordFields}
    {error&&<div role="alert" className="notice danger">{error}</div>}
    <button className="primary wide" disabled={busy||(mode==='reset'&&!token)}>{busy?'Please wait…':mode==='sign-in'?'Sign in':mode==='forgot'?'Send reset link':mode==='reset'?'Update password':invite?.existing?'Accept and sign in':'Create password and sign in'}</button>
   </form>}
   <div className="authlinks">
    {mode==='sign-in'&&<button className="link" onClick={()=>swap('forgot')}>Forgot password?</button>}
    {mode!=='sign-in'&&<a className="link" href="/sign-in" onClick={e=>{if(mode!=='invite'){e.preventDefault();swap('sign-in')}}}>Back to sign in</a>}
   </div>
   {mode==='sign-in'&&<p className="authnote">Access is by invitation only. Ask your project manager if you need an account.</p>}
   {mode==='sign-in'&&local&&<div className="authlocal"><small>Development only · this computer</small><button className="secondary wide" disabled={busy} onClick={openLocal}><FlaskConical/>Open local demo</button></div>}
  </section>
 </main>
}
