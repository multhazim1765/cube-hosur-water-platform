import type {ImgHTMLAttributes} from 'react'
/** Shared screens use Next Image; native assets are bundled and need no image server. */
export default function Image({unoptimized,priority,src,alt,...props}:ImgHTMLAttributes<HTMLImageElement>&{unoptimized?:boolean,priority?:boolean}){
 void unoptimized;void priority
 // eslint-disable-next-line @next/next/no-img-element
 return <img {...props} src={src} alt={alt||''}/>
}
