import {createConnection} from 'mysql2/promise'
import {mysqlConfig} from '../db/config.mjs'

const missing=['MYSQL_HOST','MYSQL_DATABASE','MYSQL_USER','MYSQL_PASSWORD'].filter(key=>!process.env[key]?.trim())
if(missing.length){console.error('Fill '+missing.join(', ')+' in .env.hosted.local. Do not share the password in chat.');process.exitCode=1}
else if(process.env.CUBE_DEPLOYMENT!=='shared'||process.env.MYSQL_TLS!=='1'||/^(localhost|127\.0\.0\.1|::1)$/.test(process.env.MYSQL_HOST)){
 console.error('Hosted checks require a remote host, MYSQL_TLS=1 and CUBE_DEPLOYMENT=shared. The local database was not accessed.');process.exitCode=1
}else{
 let connection
 try{
  connection=await createConnection({...mysqlConfig(),connectTimeout:15000})
  const [[row]]=await connection.query('SELECT VERSION() AS version')
  const [tables]=await connection.query('SHOW TABLES')
  const names=new Set(tables.map(table=>String(Object.values(table)[0])))
  const required=['projects','attachments','auth_user','auth_session','auth_account','auth_verification','invitations','attendance_requests']
  console.log('Hosted database connection verified with certificate-checked TLS. Server: '+row.version)
  console.log(required.every(name=>names.has(name))?'Core app schema is present.':'Core app schema still needs setup and migrations.')
 }catch(error){console.error('Hosted database verification failed ('+(error?.code||'connection error')+'). Check the saved credentials and provider connection settings.');process.exitCode=1}
 finally{if(connection)await connection.end()}
}
