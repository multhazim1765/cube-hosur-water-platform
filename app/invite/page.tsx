import {findAuthUserByEmail,findInvitation,readProject} from "../../db"
import AuthScreen from "../auth-screen"
export const dynamic="force-dynamic"
export const metadata={title:"Accept invitation | CUBE Hosur Water Management"}
export default async function Invite({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token=""}=await searchParams
 const invitation=token?await findInvitation(token):undefined
 const project=invitation&&await readProject(invitation.project_name)
 const person=project&&project.p.people.find(x=>x.id===invitation.person_id&&x.active&&x.email.toLowerCase()===invitation.email)
 const invite=invitation&&person?{token,email:invitation.email,name:person.name,role:person.role,expires:invitation.expires_at.toISOString(),existing:Boolean(await findAuthUserByEmail(invitation.email))}:null
 return <AuthScreen mode="invite" token={token} invite={invite}/>
}
