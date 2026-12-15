/** Small boundary shared by the website and bundled Android/iOS frontend. */
export type LocationFix={lat:number,lng:number,accuracy:number,fixedAt:number}
export type ClientRuntime={
 native:boolean
 fetch:(path:string,init?:RequestInit)=>Promise<Response>
 navigate:(path:string)=>void
 appUrl:(path:string)=>string
 locate:()=>Promise<LocationFix>
 takePhoto:()=>Promise<Blob>
 download:(path:string,filename?:string)=>Promise<void>
}
let runtime:ClientRuntime|undefined
export function installClientRuntime(value:ClientRuntime){runtime=value}
export function isNativeApp(){return runtime?.native===true}
export function clientFetch(path:string,init?:RequestInit){return runtime?runtime.fetch(path,init):fetch(path,init)}
export function navigateTo(path:string){if(runtime)runtime.navigate(path);else window.location.replace(path)}
export function appLink(path:string){return runtime?runtime.appUrl(path):window.location.origin+path}
export function takeNativePhoto(){if(!runtime)throw new Error('Native camera unavailable.');return runtime.takePhoto()}
export function downloadNativeFile(path:string,filename?:string){if(!runtime)throw new Error('Native download unavailable.');return runtime.download(path,filename)}
export function locateAttendance():Promise<LocationFix>{
 if(runtime?.native)return runtime.locate()
 if(!window.isSecureContext||!navigator.geolocation)return Promise.reject({code:2,message:'Location needs HTTPS and a browser with location support.'})
 return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(
  pos=>resolve({lat:pos.coords.latitude,lng:pos.coords.longitude,accuracy:pos.coords.accuracy,fixedAt:pos.timestamp||Date.now()}),
  reject,{enableHighAccuracy:true,timeout:20000,maximumAge:0}))
}
