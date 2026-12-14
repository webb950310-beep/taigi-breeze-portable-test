// Local inference only. No service SDK or dynamic model downloads.
const { Worker } = require('node:worker_threads')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname,'models')
const id = process.argv[2]
if (!['zh_hant-en','zh-en'].includes(id)) process.exit(2)
const texts = JSON.parse(readFileSync(0,'utf8'))
if (!Array.isArray(texts) || !texts.length || texts.length>32 ||
    texts.some(t=>typeof t!=='string'||!t.trim()||[...t].length>120)) process.exit(2)
const model = {from:id.slice(0,-3),to:'en'}
const worker = new Worker(path.join(root,'package/worker/translator-worker.cjs'),{env:{}})
let seq=0
function call(name,...args){
 return new Promise((resolve,reject)=>{
  worker.once('message',m=>m.error?reject(Error('engine failed')):resolve(m.result))
  worker.postMessage({id:++seq,name,args})
 })
}
async function run(){
 const start=performance.now()
 const convert=id==='zh-en' ? require(path.join(root,'opencc/dist/umd/t2cn.js')).Converter({from:'tw',to:'cn'}) : t=>t
 const read=name=>Uint8Array.from(readFileSync(path.join(root,id,name))).buffer
 await call('initialize',{useNativeIntGemm:false,cacheSize:0})
 await call('loadTranslationModel',model,{model:read('model'),shortlist:read('lexicalShortlist'),
   vocabs:id==='zh-en'?[read('vocab')]:[read('srcVocab'),read('trgVocab')]})
 const initMs=performance.now()-start
 const results=[]
 for (const source of texts){
   const then=performance.now()
   const text=convert(source)
   const [result]=await call('translate',{models:[model],texts:[{text,html:false,qualityScores:false}]})
   results.push({input:text,en:result.target.text.trim(),ms:Math.round((performance.now()-then)*100)/100})
 }
 process.stdout.write(JSON.stringify({id,initMs:Math.round(initMs),results}))
}
run().catch(()=>{process.exitCode=1}).finally(()=>worker.terminate())
