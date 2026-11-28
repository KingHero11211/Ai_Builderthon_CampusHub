import {createServer} from 'node:http'
import {createReadStream,existsSync,statSync} from 'node:fs'
import {resolve,sep,extname} from 'node:path'
import {createStudentAuth} from './student-auth.mjs'
import {createApi} from './api.mjs'
if(existsSync('.env')) process.loadEnvFile('.env')
const root=resolve('dist'), index=resolve(root,'index.html')
if(!existsSync(index)) throw Error('Run npm run build before starting the server.')
const api=createApi()
const studentAuth=createStudentAuth()
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'}
createServer((req,res)=>void studentAuth.middleware(req,res,()=>api.middleware(req,res,()=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
  let path
  try {path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname))}
  catch {res.writeHead(400);return res.end()}
  if(path!==root && !path.startsWith(root+sep)){res.writeHead(404);return res.end()}
  if(!extname(path))path=index
  if(!existsSync(path)||!statSync(path).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'})
  if(req.method==='HEAD')return res.end()
  createReadStream(path).on('error',()=>res.destroy()).pipe(res)
}))).listen(Number(process.env.PORT || 5173),process.env.HOST || '127.0.0.1')

