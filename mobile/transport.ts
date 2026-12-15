export function validateServerUrl(value:string){
 const url=new URL(value.trim())
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Enter the HTTPS server address only, for example https://water.example.org.')
 return url.origin
}
export function resolveApiUrl(server:string,path:string){
 const url=new URL(path,server)
 if(url.origin!==server||!/^\/api(?:\/|$)/.test(url.pathname))throw new Error('Only this project server’s API can be requested.')
 return url.href
}
export async function blobBase64(blob:Blob){
 const bytes=new Uint8Array(await blob.arrayBuffer())
 let binary=''
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(binary)
}
/** Matches Capacitor's native multipart encoding on Android and iOS. */
export async function encodeFormData(form:FormData){
 const entries:Record<string,string>[]=[]
 for(const [key,value] of form){
  if(typeof value==='string')entries.push({key,value,type:'string'})
  else entries.push({key,type:'base64File',value:await blobBase64(value),fileName:value.name.replace(/[\r\n"\\]/g,'_'),contentType:value.type||'application/octet-stream'})
 }
 return entries
}
export function decodeBase64(value:string){return Uint8Array.from(atob(value.replace(/\s/g,'')),c=>c.charCodeAt(0))}
