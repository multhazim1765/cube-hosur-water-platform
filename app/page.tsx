import {headers} from "next/headers"
import {redirect} from "next/navigation"
import {identify} from "../lib/access"
import Portal from "./portal"
export const dynamic="force-dynamic"
export default async function Home(){
 // The API enforces membership on every request; this only routes signed-out visitors to sign-in.
 if(!await identify(await headers()))redirect("/sign-in")
 return <Portal/>
}
