import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Capacitor} from '@capacitor/core'
import Portal from '../app/portal'
import AuthScreen from '../app/auth-screen'
import {nativeFetch,saveServerUrl,serverUrl,setupNativeRuntime} from './native'
import '../app/globals.css'
import './mobile.css'

setupNativeRuntime(path=>window.dispatchEvent(new CustomEvent('cube:navigate',{detail:path})))
function App(){
 const [path,setPath]=useState('/sign-in'),[server,setServer]=useState(serverUrl()),[editing,setEditing]=useState(!serverUrl()),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{
  const onNavigate=(event:Event)=>setPath((event as CustomEvent<string>).detail)
  window.addEventListener('cube:navigate',onNavigate)
  let disposed=false
  if(Capacitor.isNativePlatform())void nativeFetch('/api/auth/get-session').then(async response=>{
   const session=await response.json() as {session?:unknown}|null
   if(!disposed&&response.ok&&session?.session)setPath('/')
  }).catch(()=>{})
  return()=>{disposed=true;window.removeEventListener('cube:navigate',onNavigate)}
 },[])
 async function connect(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('')
  try{
   saveServerUrl(server)
   const response=await nativeFetch('/api/auth/get-session')
   if(!response.ok)throw new Error('Server unavailable. Check the address and connection.')
   const session=await response.json() as {session?:unknown}|null
   setEditing(false);setPath(session?.session?'/':'/sign-in')
  }catch{setError('Cannot connect. Use your project’s HTTPS address with a trusted certificate, and check your connection.')}finally{setBusy(false)}
 }
 if(editing)return <main className="auth"><section className="authcard"><h1>CUBE Hosur Water</h1><p>Connect to your project server</p><form onSubmit={connect}><label>Server address<input type="url" required value={server} onChange={e=>setServer(e.target.value)} placeholder="https://water.example.org" autoCapitalize="none" spellCheck={false}/></label><small>Use the address provided by your project manager.</small>{error&&<div className="notice danger" role="alert">{error}</div>}<button className="primary" disabled={busy||!Capacitor.isNativePlatform()}>{busy?'Connecting…':'Connect'}</button>{!Capacitor.isNativePlatform()&&<small>This is the mobile build preview. Use the website in your browser, or install the Android/iPhone app.</small>}</form></section></main>
 return <>{path==='/'?<Portal/>:<><AuthScreen mode="sign-in"/><button className="mobile-server-link" onClick={()=>{setError('');setEditing(true)}}>Change project server</button></>}</>
}
createRoot(document.getElementById('root')!).render(<App/>)
