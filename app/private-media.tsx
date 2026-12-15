'use client'
import {useEffect,useState,type ReactNode} from 'react'
import Image from 'next/image'
import {clientFetch,downloadNativeFile,isNativeApp} from '../lib/client-runtime'

export function PrivateDownload({href,filename,children,className='link'}:{href:string,filename?:string,children:ReactNode,className?:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 return <><a href={href} download={filename||true} className={className} aria-disabled={busy} onClick={async e=>{
  if(!isNativeApp())return
  e.preventDefault();if(busy)return
  setBusy(true);setError('')
  try{await downloadNativeFile(href,filename)}catch(err){setError(err instanceof Error?err.message:'Could not open the file. Try again.')}finally{setBusy(false)}
 }}>{busy?'Opening file…':children}</a>{error&&<small role="alert">{error}</small>}</>
}

/** Authenticated native requests fetch image bytes before displaying a local blob. */
export function PrivatePhoto({src,alt}:{src:string,alt:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState('')
 useEffect(()=>{
  if(!isNativeApp())return
  let disposed=false,objectUrl=''
  void clientFetch(src).then(async response=>{
   if(!response.ok)throw new Error('Photo unavailable.')
   const blob=await response.blob()
   if(disposed)return
   objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);setError('')
  }).catch(()=>{if(!disposed)setError('Photo unavailable. Close and reopen this record to retry.')})
  return()=>{disposed=true;if(objectUrl)URL.revokeObjectURL(objectUrl)}
 },[src])
 const imageSrc=isNativeApp()?url:src
 return imageSrc?<Image unoptimized src={imageSrc} width={640} height={480} alt={alt}/>:<small role={error?'alert':'status'}>{error||'Loading photo…'}</small>
}
