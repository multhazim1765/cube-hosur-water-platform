import sharp from 'sharp'
import {access,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const root=new URL('../',import.meta.url),icon=new URL('../public/favicon.svg',import.meta.url)
const input=await sharp(await readFile(icon)).png().toBuffer()
const exists=path=>access(new URL(path,root)).then(()=>true,()=>false)
if(await exists('mobile/android/app/src/main/res/')){
 for(const [density,size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]){
  for(const name of ['ic_launcher','ic_launcher_round'])await sharp(input).resize(size,size).png().toFile(fileURLToPath(new URL(`mobile/android/app/src/main/res/mipmap-${density}/${name}.png`,root)))
  const side=Math.round(size*2.25),logo=Math.round(side*.58)
  const foreground=await sharp(input).resize(logo,logo).toBuffer()
  await sharp({create:{width:side,height:side,channels:4,background:'#00000000'}}).composite([{input:foreground,gravity:'center'}]).png().toFile(fileURLToPath(new URL(`mobile/android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`,root)))
 }
}
const ios='mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'
if(await exists(ios))await sharp(input).resize(1024,1024).flatten({background:'#1264ec'}).png().toFile(fileURLToPath(new URL(ios,root)))
if(await exists('mobile/ios/App/App/Assets.xcassets/Splash.imageset/')){
 const logo=await sharp(input).resize(440,440).png().toBuffer()
 const splash=await sharp({create:{width:2732,height:2732,channels:3,background:'#10234a'}}).composite([{input:logo,gravity:'center'}]).png().toBuffer()
 for(const name of ['splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'])await writeFile(new URL('mobile/ios/App/App/Assets.xcassets/Splash.imageset/'+name,root),splash)
}
console.log('Prepared mobile app icons from the project favicon.')
