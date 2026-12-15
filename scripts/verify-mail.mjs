import {mailConfigured,verifyMail} from '../lib/mail.ts'

if(!mailConfigured()){
 console.error('Set SMTP_HOST (or SMTP_URL) and MAIL_FROM in .env.local before verifying email.')
 process.exitCode=1
}else{
 try{await verifyMail();console.log('SMTP connection and authentication verified. No email was sent.')}
 catch(error){console.error('SMTP verification failed ('+(error?.code||'connection error')+'). Check the host, port, credentials and sender settings.');process.exitCode=1}
}
