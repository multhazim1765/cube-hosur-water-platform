import sharp from 'sharp'
import {ProjectInputError,requireThat} from '../app/model'

/** Validates and re-encodes camera evidence. Face detection itself runs in the browser. */
export async function attendancePhoto(fd:FormData,project:string){
 const file=fd.get('selfie')
 requireThat(file instanceof File&&file.size>0,'Capture a selfie with one visible face before recording attendance.')
 requireThat(file.size<=2*1024*1024&&['image/jpeg','image/png'].includes(file.type),'The selfie must be a JPG or PNG up to 2 MB. Retake the photo.')
 requireThat(fd.get('faceCount')==='1','The selfie must contain exactly one detected face. Retake the photo.')
 const capturedAt=Number(fd.get('photoTakenAt')),age=Date.now()-capturedAt
 requireThat(Number.isFinite(capturedAt)&&capturedAt>0&&age>=-30000&&age<=5*60e3,'The selfie has expired. Retake it before recording attendance.')
 try{
  const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:4_000_000,failOn:'warning'})
  const meta=await image.metadata()
  requireThat(['jpeg','png'].includes(meta.format||'')&&(meta.pages||1)===1,'Retake the selfie as a single JPG or PNG photo.')
  requireThat(meta.width&&meta.height&&Math.min(meta.width,meta.height)>=240,'The selfie is too small. Retake it with your camera.')
  // Full decoding rejects corrupt images; re-encoding strips metadata including EXIF location.
  const content=await image.rotate().resize({width:960,height:960,fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toBuffer()
  return {key:project+'/'+crypto.randomUUID(),content,at:new Date(capturedAt).toISOString()}
 }catch(error){
  if(error instanceof ProjectInputError)throw error
  throw new ProjectInputError('The selfie could not be read. Retake the photo.')
 }
}
