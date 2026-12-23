import http from 'node:http'
import os from 'node:os'
import fs from 'node:fs'
import zlib from 'node:zlib'
import QRCode from 'qrcode'
const host=process.argv[2]||Object.values(os.networkInterfaces()).flat().find(n=>n.family==='IPv4'&&!n.internal&&/^192\.168\./.test(n.address))?.address
const device=Object.values(os.networkInterfaces()).flat().find(n=>n.address===host&&n.family==='IPv4'&&!n.internal)
if(!device||!/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host))throw new Error('Choose a private LAN address')
const ip=s=>s.split('.').reduce((n,v)=>(n<<8)+Number(v),0)
const mask=ip(device.netmask)
const url='http://'+host+':4178/'
let cached,compressed,mtime
function refresh(){
  const ts=fs.statSync('output/Skytrail.html').mtimeMs
  if(ts!==mtime){cached=fs.readFileSync('output/Skytrail.html');compressed=zlib.gzipSync(cached,{level:4});mtime=ts}
}
refresh()
const server=http.createServer((req,res)=>{
  const peer=req.socket.remoteAddress
  if((ip(peer)&mask)!==(ip(host)&mask)||req.headers.host!==host+':4178'){res.writeHead(403);res.end();return}
  if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url.split('?')[0])){
    res.writeHead(req.url==='/favicon.ico'?204:404);res.end();return
  }
  refresh()
  const gzip=String(req.headers['accept-encoding']).includes('gzip')
  const body=gzip?compressed:cached
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':body.length,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Encoding':gzip?'gzip':'identity'})
  if(req.method==='GET'&&peer!==host)console.log('LAN game page requested',new Date().toISOString())
  res.end(req.method==='HEAD'?undefined:body)
})
server.listen(4178,host,async()=>{
  await QRCode.toFile('output/Play-Skytrail.png',url,{scale:10,margin:4,errorCorrectionLevel:'M'})
  console.log(url,'ready',compressed.length)
})
