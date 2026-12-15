import { copyFile, mkdir, readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

// Serve the WASM runtime from this app, matching the pinned npm package.
const source = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url)
const destination = new URL('../public/mediapipe/wasm/', import.meta.url)
const model = await readFile(new URL('../public/blaze_face_short_range.tflite', import.meta.url))
if (createHash('sha256').update(model).digest('hex') !== 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f') {
  throw new Error('The bundled BlazeFace model is missing or has changed. Restore public/blaze_face_short_range.tflite.')
}
await mkdir(destination, { recursive: true })
for (const name of await readdir(source)) {
  if (/\.(js|wasm)$/.test(name)) await copyFile(new URL(name, source), new URL(name, destination))
}
console.log('Prepared local MediaPipe face detection runtime.')
