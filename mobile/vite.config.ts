import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {fileURLToPath} from 'node:url'

export default defineConfig({
 root:fileURLToPath(new URL('.',import.meta.url)),
 plugins:[react()],
 resolve:{alias:{'next/image':fileURLToPath(new URL('./image.tsx',import.meta.url))}},
 // Only intentional mobile assets are copied here; no local certificates or server files.
 publicDir:fileURLToPath(new URL('./public',import.meta.url)),
 build:{outDir:fileURLToPath(new URL('./dist',import.meta.url)),emptyOutDir:true,chunkSizeWarningLimit:900},
})
