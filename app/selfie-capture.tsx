'use client'

import {useEffect,useRef,useState} from 'react'
import Image from 'next/image'
import {Camera,RefreshCw,X} from 'lucide-react'
import type {FaceDetector,Detection} from '@mediapipe/tasks-vision'
import {isNativeApp,takeNativePhoto} from '../lib/client-runtime'

export type Selfie={blob:Blob,capturedAt:number}
type Preview=Selfie&{url:string}

function guidance(faces:Detection[],width:number,height:number){
 if(!faces.length)return 'No face detected. Look at the camera in good light.'
 if(faces.length!==1)return 'More than one face detected. Only you should be in the photo.'
 const box=faces[0].boundingBox
 if(!box||box.width<width*.2||box.height<height*.2)return 'Move a little closer to the camera.'
 if(box.originX<0||box.originY<0||box.originX+box.width>width||box.originY+box.height>height)return 'Keep your whole face inside the camera view.'
 return ''
}

/** Camera-only capture: the exact captured frame is checked again before preview. */
type CaptureProps={action:string,onConfirm:(photo:Selfie)=>void,onCancel:()=>void}
export default function SelfieCapture(props:CaptureProps){return isNativeApp()?<NativeSelfieCapture {...props}/>:<BrowserSelfieCapture {...props}/>}

async function createDetector(){
 const {FaceDetector,FilesetResolver}=await import('@mediapipe/tasks-vision')
 const files=await FilesetResolver.forVisionTasks('/mediapipe/wasm')
 return FaceDetector.createFromOptions(files,{baseOptions:{modelAssetPath:'/blaze_face_short_range.tflite',delegate:'CPU'},runningMode:'IMAGE',minDetectionConfidence:.7})
}

function NativeSelfieCapture({action,onConfirm,onCancel}:CaptureProps){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('Open the camera and take a clear photo of your face.'),[photo,setPhoto]=useState<Preview|null>(null)
 const active=useRef(true)
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[])
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo])
 async function capture(){
  if(busy)return
  setBusy(true);setMessage('Opening your camera…');setPhoto(null)
  let model:FaceDetector|undefined,image:ImageBitmap|undefined
  try{
   const blob=await takeNativePhoto(),capturedAt=Date.now()
   if(!active.current)return
   setMessage('Checking your photo for one visible face…')
   image=await createImageBitmap(blob)
   model=await createDetector()
   if(!active.current)return
   const text=guidance(model.detect(image).detections,image.width,image.height)
   if(text)throw new Error(text)
   if(Math.min(image.width,image.height)<240)throw new Error('The photo is too small. Retake it with your camera.')
   setPhoto({blob,capturedAt,url:URL.createObjectURL(blob)});setMessage('One face detected. Check your photo before continuing.')
  }catch(error){if(active.current)setMessage(error instanceof Error?error.message:'The camera did not return a usable photo. Allow camera access and try again.')}finally{model?.close();image?.close();if(active.current)setBusy(false)}
 }
 return <div className="selfie-capture" aria-label="Attendance selfie"><div className="row"><h3>{action} selfie</h3><button type="button" className="icon" aria-label="Cancel selfie" disabled={busy} onClick={onCancel}><X/></button></div>
  {photo?<Image unoptimized src={photo.url} width={640} height={480} alt="Your captured attendance selfie" className="selfie-preview"/>:<div className="native-selfie-placeholder"><Camera size={40}/><p>Take a selfie with one visible face</p></div>}
  <p role="status">{message}</p><div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>void capture()}><Camera/>{busy?'Please wait…':photo?'Retake':'Open camera'}</button>{photo&&<button type="button" className="primary" disabled={busy} onClick={()=>onConfirm({blob:photo.blob,capturedAt:photo.capturedAt})}>Use photo & {action.toLowerCase()}</button>}<button type="button" className="link" disabled={busy} onClick={onCancel}>Cancel</button></div><small>Your photo will be saved with attendance for your project manager to review.</small></div>
}

function BrowserSelfieCapture({action,onConfirm,onCancel}:CaptureProps){
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLCanvasElement|null>(null),detector=useRef<FaceDetector|null>(null)
 const mounted=useRef(false)
 const [attempt,setAttempt]=useState(0),[phase,setPhase]=useState<'loading'|'live'|'capturing'|'error'>('loading')
 const [message,setMessage]=useState('Opening the camera and loading face detection…'),[ready,setReady]=useState(false),[photo,setPhoto]=useState<Preview|null>(null)

 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url)},[photo])
 useEffect(()=>{
  if(photo)return
  let cancelled=false,stream:MediaStream|undefined,model:FaceDetector|undefined,timer:ReturnType<typeof setTimeout>|undefined
  const element=video.current
  const stop=()=>{if(timer)clearTimeout(timer);stream?.getTracks().forEach(track=>track.stop());if(detector.current===model)detector.current=null;model?.close();model=undefined;if(element&&element.srcObject===stream)element.srcObject=null}
  async function open(){
   try{
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access needs HTTPS and a supported browser. Open this app over HTTPS on your phone.')
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}})
    if(cancelled){stop();return}
    if(!element)throw new Error('The camera preview could not open. Try again.')
    element.srcObject=stream
    await element.play()
    if(cancelled)return
    if(Math.min(element.videoWidth,element.videoHeight)<240)throw new Error('Camera resolution is too low.')
    model=await createDetector()
    if(cancelled){stop();return}
    detector.current=model
    canvas.current=document.createElement('canvas')
    setPhase('live')
    function check(){
     if(cancelled)return
     try{
      const frame=drawFrame(element!)
      if(frame){const text=guidance(model!.detect(frame).detections,frame.width,frame.height);setMessage(text||'One face detected. Ready to take your selfie.');setReady(!text)}
     }catch{setReady(false);setPhase('error');setMessage('Face detection could not run on this device. Close other apps and retry, or use another browser.');stop();return}
     timer=setTimeout(check,300)
    }
    check()
   }catch(error){
    stop()
    if(cancelled)return
    const name=error instanceof Error?error.name:''
    setReady(false);setPhase('error')
    setMessage(name==='NotAllowedError'?'Camera permission is blocked. Allow camera access in your browser settings, then retry.':name==='NotFoundError'?'No camera was found. Use a phone or computer with a camera.':name==='NotReadableError'?'The camera is busy. Close other apps using it, then retry.':error instanceof Error&&error.message.startsWith('Camera access needs')?error.message:'The camera or face detector could not load. Check your connection and retry.')
   }
  }
  void open()
  return()=>{cancelled=true;stop()}
 },[attempt,photo])

 function drawFrame(element:HTMLVideoElement){
  if(element.readyState<2||!element.videoWidth||!element.videoHeight)return null
  const frame=canvas.current
  if(!frame)return null
  const scale=Math.min(1,960/Math.max(element.videoWidth,element.videoHeight))
  frame.width=Math.round(element.videoWidth*scale);frame.height=Math.round(element.videoHeight*scale)
  const context=frame.getContext('2d')
  if(!context)throw new Error('Camera image unavailable.')
  context.drawImage(element,0,0,frame.width,frame.height)
  return frame
 }
 function retake(){setPhoto(null);setReady(false);setPhase('loading');setMessage('Opening the camera and loading face detection…');setAttempt(n=>n+1)}
 async function capture(){
  if(!ready||phase!=='live'||!video.current||!detector.current)return
  setPhase('capturing');setReady(false)
  try{
   const frame=drawFrame(video.current)
   if(!frame)throw new Error('The camera is not ready. Try again.')
   const text=guidance(detector.current.detect(frame).detections,frame.width,frame.height)
   if(text){setMessage(text);setPhase('live');return}
   const capturedAt=Date.now()
   const blob=await new Promise<Blob|null>(resolve=>frame.toBlob(resolve,'image/jpeg',.85))
   if(!blob)throw new Error('The photo could not be captured. Try again.')
   if(mounted.current)setPhoto({blob,capturedAt,url:URL.createObjectURL(blob)})
  }catch(error){if(mounted.current){setMessage(error instanceof Error?error.message:'Retake the photo.');setPhase('live')}}
 }
 return <div className="selfie-capture" aria-label="Attendance selfie">
  <div className="row"><h3>{action} selfie</h3><button type="button" className="icon" aria-label="Cancel selfie" onClick={onCancel}><X/></button></div>
  {photo?<Image unoptimized src={photo.url} width={640} height={480} alt="Your captured attendance selfie" className="selfie-preview"/>:<video ref={video} autoPlay muted playsInline className="selfie-preview selfie-mirror" aria-label="Front camera preview"/>}
  <p role={phase==='error'?'alert':'status'}>{photo?'Check that your face is clearly visible.':message}</p>
  <div className="actions">
   {photo?<><button type="button" className="secondary" onClick={retake}><RefreshCw/>Retake</button><button type="button" className="primary" onClick={()=>onConfirm({blob:photo.blob,capturedAt:photo.capturedAt})}>Use photo & {action.toLowerCase()}</button></>:phase==='error'?<button type="button" className="secondary" onClick={retake}><RefreshCw/>Retry camera</button>:<button type="button" className="primary" disabled={!ready||phase!=='live'} onClick={()=>void capture()}><Camera/>{phase==='capturing'?'Capturing…':'Take selfie'}</button>}
   <button type="button" className="link" onClick={onCancel}>Cancel</button>
  </div>
  <small>The photo will be saved with your attendance and can be reviewed by your project manager.</small>
 </div>
}
