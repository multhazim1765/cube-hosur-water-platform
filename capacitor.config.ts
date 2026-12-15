import type {CapacitorConfig} from '@capacitor/cli'

const config:CapacitorConfig={
 appId:'org.cube.hosurwater',
 appName:'CUBE Hosur Water',
 webDir:'mobile/dist',
 android:{path:'mobile/android'},
 ios:{path:'mobile/ios'},
 // UI and face model are bundled. The Next.js backend is reached through native HTTP.
 plugins:{CapacitorHttp:{enabled:false},CapacitorCookies:{enabled:false}},
}
export default config
