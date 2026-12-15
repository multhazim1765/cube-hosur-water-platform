import {mkdir,copyFile,cp} from 'node:fs/promises'
import './prepare-face-assets.mjs'
import './prepare-mobile-icons.mjs'
const target=new URL('../mobile/public/',import.meta.url)
await mkdir(target,{recursive:true})
for(const name of ['favicon.svg','blaze_face_short_range.tflite','FACE_MODEL.md'])await copyFile(new URL('../public/'+name,import.meta.url),new URL(name,target))
await cp(new URL('../public/mediapipe/',import.meta.url),new URL('mediapipe/',target),{recursive:true})
console.log('Prepared bundled mobile face model and runtime.')
