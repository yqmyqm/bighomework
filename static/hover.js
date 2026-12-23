let layoutSerial=0,hoverTimer,activeHit,allowPage=false,pageItems=[],pendingTips=new Map()
const hoverEl=k=>document.getElementById(k)
const layer=hoverEl('hotspots'),bubble=hoverEl('hoverTip'),hoverOn=hoverEl('hoverOn')
const hoverState=hoverEl('hoverState'),ocrBtn=hoverEl('ocrBtn'),unlock=hoverEl('unlock')
function clearTip(){
 clearTimeout(hoverTimer)
 bubble.hidden=true
 activeHit=null
 layer.querySelectorAll('.lit').forEach(r=>r.classList.remove('lit'))
}
function tip(hit,message,badge){
 if(hit!==activeHit)return
 const rect=hit.getBoundingClientRect()
 bubble.innerHTML='<small>'+esc(badge)+'</small><div>'+esc(message)+'</div>'
 bubble.hidden=false
 const w=bubble.offsetWidth,h=bubble.offsetHeight
 bubble.style.left=Math.max(8,Math.min(innerWidth-w-8,rect.left))+'px'
 bubble.style.top=Math.max(8,rect.bottom+h+14<innerHeight?rect.bottom+7:rect.top-h-7)+'px'
}
function target(hit){
 if(!hit||!hoverOn.checked||hit===activeHit)return
 clearTip()
 activeHit=hit
 const index=+hit.dataset.i,item=pageItems[index]
 layer.querySelectorAll('[data-i="'+index+'"]').forEach(r=>r.classList.add('lit'))
 if(item.skip&&!allowPage){
  tip(hit,'此处已暂停翻译。需要时点上方「本页启用」。',item.skip+' · 未调用模型')
  return
 }
 hoverTimer=setTimeout(async()=>{
  if(!getSelection().isCollapsed||activeHit!==hit||document.hidden||document.querySelector('dialog[open]'))return
  const model=chosen(),key=[id,pg,index,model].join('/')
  tip(hit,'正在翻译…',model)
  try{
   if(!pendingTips.has(key)){
    const request=sendJSON('sentence',{id,page:pg,index,model,allow:allowPage})
    pendingTips.set(key,request)
    request.finally(()=>pendingTips.delete(key)).catch(()=>{})
   }
   const x=await pendingTips.get(key)
   if(chosen()===model)tip(hit,x.zh,(item.ocr?'图片识别 · ':'')+model+(x.cached?' · 本地缓存':''))
  }catch(e){tip(hit,e.message,'翻译失败')}
 },700)
}
function addHits(items){
 const fragment=document.createDocumentFragment()
 for(const item of items){
  const i=pageItems.push(item)-1
  for(const [x,y,r,b] of item.boxes){
   const mark=document.createElement('i')
   mark.dataset.i=i
   mark.style.cssText='left:'+100*x+'%;top:'+100*y+'%;width:'+100*(r-x)+'%;height:'+100*(b-y)+'%'
   fragment.append(mark)
  }
 }
 layer.append(fragment)
}
async function refreshHover(){
 clearTip()
 const version=++layoutSerial
 pageItems=[];layer.replaceChildren();wordLayer.replaceChildren();hideSelection()
 allowPage=false;unlock.hidden=ocrBtn.hidden=true
 hoverEl('hoverbar').hidden=dual||textMode
 hoverEl('paperFrame').hidden=dual||textMode
 layer.hidden=!hoverOn.checked
 if(dual||textMode||!id)return

 if(!lib.hoverVersion){hoverState.textContent='请关闭旧版启动窗口并重新启动';return}
 hoverState.textContent='正在定位原文…'
 try{
  const data=await api('layout/'+id+'/'+pg)
  if(version!==layoutSerial)return
  addHits(data.items)
  renderWords(data.words||[])
  if(!hoverOn.checked){hoverState.textContent='拖动选取文字，复制或问 AI · 开启悬停按量计费';return}
  function status(){
   const skip=[...new Set(pageItems.map(t=>t.skip).filter(Boolean))]
   unlock.hidden=!skip.length;unlock.textContent=allowPage?'恢复跳过':'本页启用'
   hoverState.textContent=skip.length&&!allowPage?skip.join('、')+'已暂停':'已定位 '+pageItems.length+' 处 · 停留 0.7 秒计费，缓存免费'
  }
  status()
  unlock.onclick=()=>{clearTip();allowPage=!allowPage;status()}
  ocrBtn.hidden=false;ocrBtn.disabled=false;ocrBtn.textContent='识别图中文字'
  ocrBtn.onclick=async()=>{
   ocrBtn.disabled=true;ocrBtn.textContent='本地识别中…'
   try{
    const extra=await api('ocr/'+id+'/'+pg)
    if(version!==layoutSerial)return
    addHits(extra.items);status();ocrBtn.textContent='OCR +'+extra.items.length
   }catch(e){if(version===layoutSerial){ocrBtn.textContent='重试 OCR';ocrBtn.disabled=false;hoverState.textContent=e.message}}
  }
  if(data.pictures&&data.ocrReady&&!data.items.some(x=>x.skip))ocrBtn.click()
 }catch(e){if(version===layoutSerial)hoverState.textContent=e.message}
}
hoverOn.onchange=refreshHover
layer.addEventListener('pointermove',e=>{
 if(e.target.dataset.i!==undefined)target(e.target)
 else clearTip()
})
layer.addEventListener('click',e=>{if(e.target.dataset.i!==undefined)target(e.target)})
layer.addEventListener('pointerleave',clearTip)
window.addEventListener('resize',clearTip)
window.addEventListener('blur',clearTip)
document.addEventListener('scroll',clearTip,true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')clearTip()})
