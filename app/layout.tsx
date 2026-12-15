import "./globals.css";
export const metadata = {title:"CUBE | Hosur Water Management",description:"Project operations for the Hosur women’s hostel grey water treatment pilot.",icons:{icon:"/favicon.svg"},manifest:"/app.webmanifest"};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body>{children}</body></html>
}
