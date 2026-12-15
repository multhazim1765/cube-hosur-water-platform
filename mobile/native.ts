import {Capacitor,CapacitorHttp,type HttpOptions} from '@capacitor/core'
import {Camera,CameraDirection,CameraResultType,CameraSource} from '@capacitor/camera'
import {Geolocation} from '@capacitor/geolocation'
import {Directory,Filesystem} from '@capacitor/filesystem'
import {Share} from '@capacitor/share'
import {installClientRuntime,type LocationFix} from '../lib/client-runtime'
import {blobBase64,decodeBase64,encodeFormData,resolveApiUrl,validateServerUrl} from './transport'

const storageKey='cube.mobile.server'
export function serverUrl(){return localStorage.getItem(storageKey)||import.meta.env.VITE_CUBE_API_URL||'https://cube.multo.dev'}
export function saveServerUrl(value:string){const server=validateServerUrl(value);localStorage.setItem(storageKey,server);return server}

export async function nativeFetch(path:string,init:RequestInit={}):Promise<Response>{
 const server=validateServerUrl(serverUrl()),url=resolveApiUrl(server,path)
 const headers=new Headers(init.headers)
 // Native HTTP is not a browser cross-origin request. Keep the API's existing origin checks intact.
 headers.set('Origin',server)
 const options:HttpOptions={url,method:init.method||'GET',headers:Object.fromEntries(headers),responseType:'arraybuffer',connectTimeout:20000,readTimeout:30000,disableRedirects:true}
 if(init.body instanceof FormData){options.data=await encodeFormData(init.body);options.dataType='formData';options.headers!['Content-Type']='multipart/form-data'}
 else if(typeof init.body==='string')options.data=init.body
 else if(init.body)throw new Error('Unsupported upload format.')
 const result=await CapacitorHttp.request(options).catch(()=>{throw new Error('Cannot reach your project server. Check your connection and server address.')})
 const resultHeaders=new Headers(result.headers),json=(resultHeaders.get('content-type')||'').includes('json')
 // JSON responses are decoded by native Capacitor even when arraybuffer was requested.
 const body=result.status===204||result.status===304?null:json?JSON.stringify(result.data):result.status>=400&&Capacitor.getPlatform()==='android'?String(result.data||''):decodeBase64(String(result.data||''))
 return new Response(body,{status:result.status,headers:resultHeaders})
}

async function locate():Promise<LocationFix>{
 try{
  const permission=await Geolocation.requestPermissions({permissions:['location']})
  if(permission.location==='denied')throw {code:1,message:'Location permission denied.'}
  const pos=await Geolocation.getCurrentPosition({enableHighAccuracy:true,timeout:20000,maximumAge:0})
  return {lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,fixedAt:pos.timestamp||Date.now()}
 }catch(error){
  const code=typeof error==='object'&&error!==null&&'code' in error?String(error.code):''
  throw {code:code==='1'||code==='OS-PLUG-GLOC-0003'?1:code==='OS-PLUG-GLOC-0010'?3:2,message:'Enable location and allow access in the app settings, then retry.'}
 }
}
async function takePhoto(){
 const photo=await Camera.getPhoto({source:CameraSource.Camera,resultType:CameraResultType.Uri,direction:CameraDirection.Front,quality:85,width:960,height:960,correctOrientation:true,allowEditing:false,saveToGallery:false})
 if(!photo.webPath)throw new Error('The camera did not return a photo. Please retry.')
 const response=await fetch(photo.webPath)
 if(!response.ok)throw new Error('The captured photo could not be read.')
 return response.blob()
}
async function download(path:string,filename?:string){
 const response=await nativeFetch(path)
 if(!response.ok)throw new Error(response.status===401?'Sign in again to open this file.':'File unavailable.')
 const disposition=response.headers.get('content-disposition')||''
 const encoded=disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
 const name=(filename||(encoded?decodeURIComponent(encoded):disposition.match(/filename="([^"]+)"/)?.[1])||'cube-attachment').replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(0,150)
 const cachePath='cube-share/'+crypto.randomUUID()+'/'+name
 const file=await Filesystem.writeFile({path:cachePath,data:await blobBase64(await response.blob()),directory:Directory.Cache,recursive:true})
 try{await Share.share({title:name,files:[file.uri]})}finally{await Filesystem.deleteFile({path:cachePath,directory:Directory.Cache}).catch(()=>{})}
}
export function setupNativeRuntime(navigate:(path:string)=>void){
 installClientRuntime({native:Capacitor.isNativePlatform(),fetch:nativeFetch,navigate,appUrl:path=>validateServerUrl(serverUrl())+path,locate,takePhoto,download})
}
