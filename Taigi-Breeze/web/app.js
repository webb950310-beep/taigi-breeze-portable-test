'use strict';
(()=>{
 const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q);
 const txt=(id,t)=>$(id).textContent=t;
 function esc(t){const node=document.createElement('span');node.textContent=t??'';return node.innerHTML}
 async function copy(t){
   try{await navigator.clipboard.writeText(t);txt('status','已複製')}
   catch{txt('status','無法複製，請手動選取文字。')}
 }
 function setEnglish(t){
   english=t;
   $('play').disabled=!t||!window.speechSynthesis;
   $('copyResult').disabled=!t;
   window.speechSynthesis?.cancel()
 }
 let english='';
 $('copyResult').onclick=()=>copy(english);
 $('play').onclick=()=>{
   const voice=new SpeechSynthesisUtterance(english);voice.lang='en-US';
   voice.onerror=()=>txt('status','無法播放，請確認裝置語音設定。');
   speechSynthesis.cancel();speechSynthesis.speak(voice)
 };
 $('sLoad').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('sFile').click()}};

 const box=$('sCards'),editor=$('sEditor'),field=$('sText'),playback=$('sPlayer'),mic=$('sRecord');
 let archive={},rows=[],active=null,blob=null,objectURL=null,stream=null,recorder=null,timer=0,ticker=0,epoch=0,translation=0,controller;
 const status=s=>txt('sStatus',s);
 const live=()=>Boolean(archive.models?.breeze);
 const opt=$('sYating');
 let provider={status:'missing'};
 function indicate(){
   txt('sRun',opt.checked?'傳送給雅婷並用 Breeze 辨識':'只用 Breeze 辨識')
 }
 function access(){
   opt.disabled=false;opt.checked=false;indicate()
 }
 opt.onchange=indicate;
 let delay=0,queued=null,running=false,composing=false;
 const results=$('sEnglishResults');
 // Editing aid only. Never change the saved transcript or silently modify model inputs.
 const punctuation=$('punctuate');
 function withCommas(raw){
   const t=raw.replace(/(\p{Script=Han})[ \u3000]+(?=\p{Script=Han})/gu,'$1，');
   return t!==raw && /\p{Script=Han}$/u.test(t) ? t+'。' : t
 }
 punctuation.onclick=()=>{
   if(!active||composing||field.disabled)return;
   field.value=field.value===active.text?withCommas(active.text):active.text;
   schedule(0)
 };
 function invalidate(){
   translation++;clearTimeout(delay);queued=null;
   setEnglish('');txt('status','');results.replaceChildren();results.onclick=null;
   const n=field.value.trim().length;
   $('sCopy').disabled=!n;
   const original=active?.text||'',suggested=withCommas(original);
   punctuation.hidden=composing||original===suggested||![original,suggested].includes(field.value)||suggested.length>120;
   punctuation.textContent=field.value===original?'試用逗號斷句':'還原原始斷句';
   if(active)txt('sLabel',active.label+(field.value===original?' · 原始中文':' · 已編輯'));
   txt('sCount',n+' / 120');
   txt('sCheck',n>120?'超過 120 字，請自行分段。':!n?'輸入中文後會自動翻譯。':'可直接修改中文，停筆後自動更新英文。')
 }
 // Only queue the latest revision. The local translator handles one request at a time.
 function schedule(ms){
   invalidate();
   const text=field.value.trim(),seq=translation;
   if(composing||!text||text.length>120||editor.hidden)return;
   const submit=()=>{
     if(seq!==translation)return;
     queued={text,seq};$('sEnglish').hidden=false;
     results.textContent=running?'正在準備最新譯文…':'正在翻譯…';
     translateLatest()
   };
   if(ms)delay=setTimeout(submit,ms);else submit()
 }
 function fail(message){
   results.textContent=message+' ';
   const button=document.createElement('button');
   button.className='link';button.textContent='重新翻譯';button.onclick=()=>schedule(0);
   results.append(button)
 }
 async function translateLatest(){
   if(running||!queued)return;
   const {seq,text}=queued;queued=null;running=true;
   const abort=new AbortController(),timerId=setTimeout(()=>abort.abort(),33000);
   try{
     const res=await fetch('./translate',{method:'POST',headers:{'Content-Type':'application/json','X-Taigi-Local':'1'},body:JSON.stringify({text}),signal:abort.signal});
     if(!res.ok)throw Error();
     const response=await res.json();if(seq!==translation)return;
     if(response.busy){fail('翻譯主機忙碌中，已保留中文。');return}
     if(!response.models?.some(m=>m.results?.[0]?.en))throw Error();
     const best=response.models.find(m=>m.results?.[0]?.en).results[0];
     setEnglish(best.en);
     const line=document.createElement('div');line.lang='en';line.textContent=english;
     const note=document.createElement('small');
     const fallback=response.models[0]?.error?'已使用備援翻譯。':'';
     note.textContent=fallback+(best.alerts?.join('、')||'');
     results.replaceChildren(line,note)
   }catch{if(seq===translation)fail('翻譯未完成，已保留中文及原音。')}
   finally{clearTimeout(timerId);running=false;if(queued)translateLatest()}
 }
 function endMic(){
   clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;
   mic.disabled=!live();mic.innerHTML='開始聆聽';mic.classList.remove('hot')
 }
 function reset(){
   opt.checked=false;indicate();opt.disabled=false;composing=false;epoch++;controller?.abort();controller=null;clearInterval(ticker);$('sReject').disabled=false;
   if(recorder?.state==='recording')recorder.stop();
   field.disabled=false;endMic();playback.pause();playback.removeAttribute('src');playback.load();playback.hidden=true;
   if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;blob=null;
   $('sFile').value='';$('sSendRow').hidden=true;$('sRun').disabled=false;
   active=null;field.value='';txt('sLabel','繁體中文');invalidate();rows=[];box.replaceChildren();status('選擇原音後再比對中文。')
 }
 function chooseRow(index){
   composing=false;active=rows[index]||null;field.value=active?.text||'';editor.hidden=false;
   txt('sLabel',active?'已選擇　'+active.label:'自行填寫中文');
   all('#sCards button').forEach(b=>{
      const yes=Number(b.dataset.row)===index;
      b.closest('article').classList.toggle('picked',yes);b.setAttribute('aria-pressed',String(yes));
      b.textContent=yes?'已選擇 ✓':'選這個中文'
   });
   schedule(0);
   editor.scrollIntoView({block:'start'});if(!active)field.focus()
 }
 function render(entries){
   rows=entries;active=null;txt('sLabel','繁體中文');field.value='';invalidate();
   box.innerHTML=rows.map(card).join('');
 }
 function card(r,i){
   return '<article class="box sItem"><div><strong>'+esc(r.label)+'</strong><small>'+esc(r.kind)+(r.ms?' · '+(r.ms/1000).toFixed(2)+' 秒':'')+'</small></div><p>'+esc(r.text||r.error||'無結果')+'</p>'+(r.text&&r.error?'<small>'+esc(r.error)+'</small>':'')+
    (r.text?'<button class="outline" data-row="'+i+'" aria-pressed="false">選這個中文</button>':'')+'</article>'
 }
 box.onclick=e=>{const b=e.target.closest('[data-row]');if(b)chooseRow(Number(b.dataset.row))};
 $('sReject').onclick=()=>chooseRow(-1);field.addEventListener('compositionstart',()=>{composing=true;invalidate()});
 field.addEventListener('compositionend',()=>{composing=false;schedule(600)});
 field.oninput=e=>{if(e.isComposing||composing)invalidate();else schedule(600)};
 $('sClear').onclick=reset;$('sCopy').onclick=()=>copy(field.value.trim());
 $('sample').onclick=async()=>{
   reset();const seq=epoch
   try{const audio=await (await fetch('/test.wav')).blob();if(seq===epoch)stage(audio)}
   catch{status('找不到範例錄音。')}
 }
 function stage(b){
   if(!b.size||b.size>6000000){status('音檔須小於 6 MB 且包含聲音。');return}
   blob=b;objectURL=URL.createObjectURL(blob);playback.src=objectURL;playback.hidden=false;
   $('sSendRow').hidden=false;status('可先回聽，按辨識按鈕後才會送出音訊。')
 }
 $('sFile').onchange=e=>{const f=e.target.files[0];if(!f)return;reset();stage(f)};
 function stopCapture(){
   if(recorder?.state==='recording'){clearInterval(timer);mic.disabled=true;recorder.stop()}
   else if(mic.disabled&&live()&&!stream)reset()
 }
 mic.onclick=async()=>{
   if(recorder?.state==='recording'){stopCapture();return}
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status('裝置不支援錄音，可改選音檔。');return}
   reset();const seq=epoch;mic.disabled=true;status('等待麥克風權限…');
   try{
     const input=await navigator.mediaDevices.getUserMedia({audio:true});
     if(seq!==epoch){input.getTracks().forEach(t=>t.stop());return}
     stream=input;const chunks=[],r=new MediaRecorder(input);recorder=r;
     r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
     r.onstop=()=>{if(epoch===seq){endMic();stage(new Blob(chunks,{type:r.mimeType}))}};
     r.onerror=()=>{if(epoch===seq){reset();status('錄音中斷，請重新錄製。')}};
     r.start();const start=Date.now();mic.disabled=false;mic.classList.add('hot');mic.innerHTML='停止錄音';
     status('錄音中 · 最長 11 秒');
     timer=setInterval(()=>{const t=Date.now()-start;status('錄音中 · '+Math.floor(t/1000)+' / 11 秒');if(t>=11000)stopCapture()},200)
   }catch{if(epoch===seq){endMic();status('無法使用麥克風，請檢查權限或改選音檔。')}}
 };
 async function pcm(b){
   const ctx=new OfflineAudioContext(1,1,16000);
   const decoded=await ctx.decodeAudioData(await b.arrayBuffer());
   if(decoded.duration<.5||decoded.duration>12)throw Error('請使用 1 到 12 秒的音檔，不會自動截斷。');
   const raw=new DataView(new ArrayBuffer(2*decoded.length));
   const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));
   for(let i=0;i<decoded.length;i++){
      let sum=0;for(const ch of channels)sum+=ch[i];
      raw.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,sum/channels.length))*32767),true)
   }
   return raw.buffer
 }
 $('sRun').onclick=async()=>{
   if(!blob)return;
   if(!editor.hidden&&field.value.trim()&&!confirm('新辨識結果會取代目前手動填寫的中文，要繼續嗎？'))return;
   const remote=false;
   opt.disabled=true;$('sReject').disabled=true;field.disabled=true;
   const seq=epoch,abort=new AbortController();controller=abort;
   $('sRun').disabled=true;status('正在處理音訊…');
   const deadline=setTimeout(()=>abort.abort(),160000);
   try{
     const raw=await pcm(blob);
     if(epoch!==seq)return;
     const began=Date.now()
     const tick=()=>status('辨識中 · '+Math.floor((Date.now()-began)/1000)+' 秒'+(remote?'，請在私人預覽確認雅婷授權。':''))
     tick();ticker=setInterval(tick,1000)
     const local=async()=>{
       try{
        const resp=await fetch('/speech-local',{method:'POST',body:raw,headers:{'X-Taigi-Local':'1'},signal:abort.signal})
        const result=await resp.json()
        if(result.rows?.length)return result.rows[0]
        throw Error(result.error||'本機忙碌，請稍後再試。')
       }catch(e){return {id:'breeze',label:'Breeze ASR 26',error:e.message,kind:'本機'}}
     }
     const jobs=[local()]
     
     const items=[]
     await Promise.all(jobs.map(async job=>{
       const row=await job
       if(epoch!==seq)return;
       items.push(row)
       if(items.length===1){
         render(items);field.disabled=false;$('sReject').disabled=false
       }else{
         box.insertAdjacentHTML('beforeend',card(row,items.length-1))
       }
     }))
     if(epoch!==seq)return
     const count=items.filter(r=>r.text).length
     $('sSendRow').hidden=!!count
     $('sRun').disabled=false
     status('已取得 '+count+' / '+items.length+' 份結果。'+(count?'請選擇中文或直接編輯。':'請檢查錄音或手動輸入。'))
   }catch(e){if(epoch===seq){$('sRun').disabled=false;status(e.message.startsWith('請使用')?e.message:'辨識未完成，請確認格式與連線。音檔仍保留在本頁。')}}
   finally{clearTimeout(deadline);if(seq===epoch){access(provider);clearInterval(ticker);$('sReject').disabled=false;field.disabled=false}}
 };
 all('nav button:not(:disabled)').forEach(button=>button.onclick=()=>{
    if(button.getAttribute('aria-pressed')==='true')return;
    if(recorder||stream||controller){status('請先停止錄音或等待辨識完成。');return}
    playback.pause();
    $('voice').hidden=button.dataset.mode!=='voice';
    all('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    if($('voice').hidden)field.focus()
 });
 reset();
 fetch('/health').then(r=>r.json()).then(data=>{
   archive={models:{breeze:data.good}}
   mic.disabled=!live();$('sLoad').hidden=false;access()
   txt('sHint',data.good?'Breeze 已就緒 · '+(data.cpu==='fast'?'AVX2 加速':'相容模式')+' · 錄音上限 11 秒':'Breeze 尚未就緒，請執行 CHECK.bat。')
 }).catch(()=>status('請重新啟動 START.bat。'))
})();
