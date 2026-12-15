import test from 'node:test'
import assert from 'node:assert/strict'
import {validateServerUrl,resolveApiUrl,encodeFormData,decodeBase64} from '../mobile/transport.ts'

test('mobile backend requires HTTPS and refuses credentials, paths and query strings',()=>{
 assert.equal(validateServerUrl(' https://cube.multo.dev/ '),'https://cube.multo.dev')
 for(const url of ['http://cube.multo.dev','https://user:pass@cube.multo.dev','https://cube.multo.dev/api','https://cube.multo.dev/?token=x','javascript:alert(1)'])assert.throws(()=>validateServerUrl(url))
})
test('native API transport cannot send session credentials to another host or a non-API path',()=>{
 const origin='https://cube.multo.dev'
 assert.equal(resolveApiUrl(origin,'/api?mode=project'),origin+'/api?mode=project')
 assert.equal(resolveApiUrl(origin,'/api/auth/sign-in/email'),origin+'/api/auth/sign-in/email')
 for(const path of ['https://evil.example/api','//evil.example/api','/api/../../sign-in','/api-other','/sign-in'])assert.throws(()=>resolveApiUrl(origin,path))
})
test('native multipart preserves selfie bytes, repeated fields and Unicode notes',async()=>{
 const bytes=new Uint8Array([0,1,2,127,128,254,255]),form=new FormData()
 form.append('note','Hosur · முகம்');form.append('panel','one');form.append('panel','two')
 form.append('selfie',new Blob([bytes],{type:'image/jpeg'}),'selfie.jpg')
 const entries=await encodeFormData(form)
 assert.deepEqual(entries.slice(0,3),[{key:'note',value:'Hosur · முகம்',type:'string'},{key:'panel',value:'one',type:'string'},{key:'panel',value:'two',type:'string'}])
 const file=entries[3]
 assert.deepEqual([file.key,file.type,file.fileName,file.contentType],['selfie','base64File','selfie.jpg','image/jpeg'])
 assert.deepEqual(decodeBase64(file.value),bytes)
})
