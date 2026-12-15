import AuthScreen from "../auth-screen"
export const dynamic="force-dynamic"
export const metadata={title:"Reset password | CUBE Hosur Water Management"}
export default async function ResetPassword({searchParams}:{searchParams:Promise<{token?:string,error?:string}>}){
 const {token="",error}=await searchParams
 return <AuthScreen mode="reset" token={token} problem={!token||error?"This reset link is invalid or has expired. Request a new one from the sign-in page.":""}/>
}
