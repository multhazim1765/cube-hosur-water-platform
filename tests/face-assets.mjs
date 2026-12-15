import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {FilesetResolver} from '@mediapipe/tasks-vision'

test('bundled BlazeFace model matches the official version 1 checksum',async()=>{
 const model=await readFile(new URL('../public/blaze_face_short_range.tflite',import.meta.url))
 assert.equal(model.subarray(4,8).toString(),'TFL3')
 assert.equal(createHash('sha256').update(model).digest('hex'),'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f')
})

test('the installed MediaPipe package resolves to locally served WASM assets',async()=>{
 const files=await FilesetResolver.forVisionTasks('/mediapipe/wasm')
 for(const path of Object.values(files)){
  assert.ok(path.startsWith('/mediapipe/wasm/'))
  await access(new URL('../public'+path,import.meta.url))
 }
})
