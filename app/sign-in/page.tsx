import {headers} from "next/headers"
import {redirect} from "next/navigation"
import {identify,localAccessAllowed} from "../../lib/access"
import AuthScreen from "../auth-screen"
export const dynamic="force-dynamic"
export const metadata={title:"Sign in | CUBE Hosur Water Management"}
export default async function SignIn(){
 const h=await headers()
 if(await identify(h))redirect("/")
 return <AuthScreen mode="sign-in" local={localAccessAllowed(h)}/>
}
