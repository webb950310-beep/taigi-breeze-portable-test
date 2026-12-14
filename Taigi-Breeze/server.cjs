'use strict'
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto')
const {execFile,spawn,execFileSync}=require('node:child_process')
process.chdir(__dirname)
const stopFile='.taigi-stop'
if(process.argv.includes('--stop')){
 try{fs.writeFileSync(stopFile,'stop');console.log('Stop requested. Close the web page.')}catch{console.log('Use Ctrl+C in the server window.')}
 process.exit()
}
const win=process.platform==='win32', check=process.argv.includes('--check')
let cpu='base',busy=false,working=false,origin,good=false
const expected='39f53dd4369d6f182778533e49609087440880d56fdab5e637c30e0a287624a3'
const allowed={'/':['web/index.html','text/html; charset=utf-8'],'/style.css':['web/style.css','text/css'],'/app.js':['web/app.js','text/javascript'],'/test.wav':['test.wav','audio/wav']}
function execute(file,args,data,timeout){
 return new Promise((resolve,reject)=>{
  const c=execFile(file,args,{windowsHide:true,timeout,maxBuffer:1024*1024,encoding:'utf8'},(err,s)=>err?reject(err):resolve(s))
  c.stdin.on('error',()=>{});c.stdin.end(data)
 })
}
async function translate(text){
 const models=[]
 for(const key of ['zh_hant-en','zh-en']){
  try{
   const result=JSON.parse(await execute(process.execPath,['translate.cjs',key],JSON.stringify([text]),15000))
   if(!result.results[0]?.en)throw Error()
   models.push(result);break
  }catch{models.push({error:'英譯未完成'})}
 }
 return {models}
}
function wav(pcm){
 const buf=Buffer.alloc(44)
 buf.write('RIFF');buf.writeUInt32LE(pcm.length+36,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16)
 buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(16000,24);buf.writeUInt32LE(32000,28)
 buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(pcm.length,40)
 return Buffer.concat([buf,pcm])
}
async function recognize(audio){
 const ctx=Math.max(600,150+Math.ceil((audio.length-44)/640))
 const args=['-m','models/breeze.bin','-f','-','-of','stream','-ac',String(ctx),'-l','zh','-t',String(Math.min(4,Math.max(1,os.cpus().length-1))),'-bs','1','-bo','1','-nf','-nt','-np','-ng']
 const start=Date.now(),r={id:'breeze',label:'Breeze ASR 26',kind:'本機辨識'}
 try{
  if(!good)throw Error()
  const out=await execute(win?'runtime/'+cpu+'.exe':'runtime/whisper-cli',args,audio,150000)
  const text=out.trim().replace(/\s+/gu,' ')
  if(!text||text.length>300||text.includes('\ufffd'))throw Error()
  r.text=text
 }catch(e){r.error=e.killed?'辨識逾時，請改用短句。':'本機辨識未成功，請執行 CHECK.bat。'}
 r.ms=Date.now()-start
 return r
}
const server=http.createServer(async(req,res)=>{
 const reply=(data,status=200,mime='application/json')=>{
  res.writeHead(status,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
   'Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=()',
   'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; media-src 'self' blob:; form-action 'none'"})
  res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
 }
 if('http://'+req.headers.host!==origin)return reply({},403)
 try{
  if(req.method==='GET'){
   if(req.url==='/health')return reply({good,cpu})
   if(!Object.hasOwn(allowed,req.url))return reply({},404)
   const [path,type]=allowed[req.url];return reply(fs.readFileSync(path),200,type)
  }
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-taigi-local']!=='1')return reply({},403)
  const audio=req.url==='/speech-local'
  if(!audio&&req.url!=='/translate')return reply({},404)
  const len=Number(req.headers['content-length'])
  if(!Number.isInteger(len)||len<1||len>(audio?384000:2048))return reply({},413)
  const chunks=[]
  for await(const chunk of req)chunks.push(chunk)
  const data=Buffer.concat(chunks)
  if(!audio){
   const {text}=JSON.parse(data)
   if(typeof text!=='string'||!text.trim()||text.length>120)return reply({},400)
   if(working)return reply({busy:true})
   working=true
   try{return reply(await translate(text))}finally{working=false}
  }
  if(busy)return reply({busy:true})
  if(len<32000||len%2)return reply({error:'請錄製 1 至 12 秒的語音。'},400)
  let loud=0
  for(let i=0;i<len;i+=2)if(Math.abs(data.readInt16LE(i))>120)loud++
  if(loud<500)return reply({error:'錄音太小聲，請靠近麥克風。'},400)
  busy=true
  try{const r=await recognize(wav(data));reply({rows:[r],ms:r.ms})}finally{busy=false}
 }catch{if(!res.headersSent)reply({},400)}
})
async function main(){
 console.log('Taigi  |  Windows x64  |  Breeze ASR 26')
 if(win&&process.arch!=='x64')throw Error('Need x64')
 if(win&&!process.argv.includes('--base')){
  try{if(execFileSync('runtime/cpu.exe',{windowsHide:true}).toString().trim()==='fast')cpu='fast'}catch{}
 }
 console.log('CPU:',cpu,' RAM:',Math.round(os.totalmem()/2**30),'GiB  Available:',(os.freemem()/2**30).toFixed(1),'GiB')
 if(os.freemem()<2*2**30)console.log('Low memory. Close other apps before testing.')
 console.log('Network adapter:',Object.values(os.networkInterfaces()).flat().some(i=>!i.internal)?'detected (online access unverified)':'offline / local mode only')
 console.log('Checking model ...')
 try{
  const hash=crypto.createHash('sha256')
  for await(const chunk of fs.createReadStream('models/breeze.bin'))hash.update(chunk)
  good=hash.digest('hex')===expected&&fs.existsSync(win?'runtime/'+cpu+'.exe':'runtime/whisper-cli')
 }catch{}
 console.log(good?'Breeze SHA-256 OK':'Breeze missing or damaged. Check models/breeze.bin. Text translation still available.')
 if(check){
  const r=await recognize(fs.readFileSync('test.wav'))
  console.log('CV04:',r.text||r.error,r.ms,'ms')
  const t=await translate('今天我要去圖書館。')
  const en=t.models.find(x=>x.results)?.results[0].en
  console.log('English:',en||'FAIL')
  if(!r.text||!en)process.exitCode=1
  return
 }
 try{fs.unlinkSync(stopFile)}catch{}
 server.listen(0,'127.0.0.1',()=>{
  const watcher=setInterval(()=>{
   if(fs.existsSync(stopFile)){
    clearInterval(watcher); server.close()
    console.log('Stopped. Waiting for pending local work.')
   }
  },600)
  origin='http://127.0.0.1:'+server.address().port
  console.log('Open in Edge or Chrome:',origin+'/')
  console.log('Keep this window open. Press Ctrl+C to stop.')
  if(win&&!process.argv.includes('--no-open'))spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open URL manually.'))
 })
}
main().catch(()=>{console.log('Startup failed. Extract the entire ZIP first.');process.exitCode=1})
