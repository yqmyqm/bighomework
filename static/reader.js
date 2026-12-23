const wordLayer=document.getElementById('words')
const toolsBox=document.getElementById('selectionTools')
let selectedText='',pictureData=null,pasteVersion=0
function hideSelection(){toolsBox.hidden=true;selectedText=''}
function renderWords(words){
 const fragment=document.createDocumentFragment()
 const measure=document.createElement('canvas').getContext('2d')
 measure.font='100px Times New Roman'
 const rects=pageItems.flatMap((item,i)=>item.boxes.map(box=>({i,box})))
 for(const [x,y,w,h,text] of words){
  if(w<=0||h<=0)continue
  const span=document.createElement('span')
  const cx=x+w/2,cy=y+h/2
  const hit=rects.find(({box:[a,b,c,d]})=>cx>=a&&cx<=c&&cy>=b&&cy<=d)
  if(hit)span.dataset.i=hit.i
  span.textContent=text+' '
  const size=10000*w/Math.max(1,measure.measureText(text).width)
  span.style.cssText='left:'+x*100+'%;top:'+y*100+'%;width:'+w*100+'%;height:'+h*100+'%;font-size:'+size+'cqw'
  fragment.append(span)
 }
 wordLayer.append(fragment)
}
wordLayer.onpointerdown=()=>{clearTip();hideSelection()}
wordLayer.onpointermove=e=>{
 if(e.buttons||!getSelection().isCollapsed||e.target.dataset.i===undefined)return clearTip()
 target(e.target)
}
wordLayer.onpointerleave=clearTip
document.addEventListener('selectionchange',()=>{
 const s=getSelection()
 if(!s.rangeCount||s.isCollapsed||!wordLayer.contains(s.anchorNode)||!wordLayer.contains(s.focusNode))return hideSelection()
 clearTip()
 selectedText=s.toString().replace(/\s+/g,' ').trim()
 if(!selectedText)return hideSelection()
 const r=s.getRangeAt(0).getBoundingClientRect()
 toolsBox.hidden=false
 toolsBox.style.left=Math.max(6,Math.min(innerWidth-170,r.left))+'px'
 toolsBox.style.top=(r.top>60?r.top-48:Math.min(innerHeight-50,r.bottom+6))+'px'
})
document.addEventListener('scroll',()=>toolsBox.hidden=true,true)
toolsBox.onmousedown=e=>e.preventDefault()
document.getElementById('copyText').onclick=async()=>{
 try{await navigator.clipboard.writeText(selectedText)}catch{document.execCommand('copy')}
 toolsBox.hidden=true
}
document.getElementById('askText').onclick=()=>{
 if(busy)return
 const text=selectedText
 if(mode!=='qa')tab('qa')
 clearImage()
 resetScope()
 el('q').value='请用中文解释以下原文'+(text.length>1050?'（已截取前 1050 字）':'')+'：\n'+text.slice(0,1050)
 getSelection().removeAllRanges();el('q').focus()
}
async function showDual(){
 const n=++serial,box=el('parallel')
 box.innerHTML='<p>正在读取本地缓存…</p>'
 try{
  const x=await research('preview')
  if(n!==serial)return
  translated=x
  box.innerHTML='<div class="dualHead"><b>第 '+pg+' 页 · 仅读缓存</b><button id="lang" onclick="toggleLanguage()">只看中文</button><button onclick="fontStep(-1)">A−</button><button onclick="fontStep(1)">A＋</button><button onclick="saveDual()">导出 MD</button></div><p>仅点击「翻译此段」才发送本段至 '+esc(chosen())+'。</p>'+x.rows.map((r,i)=>'<div class="pair" id="para'+i+'">'+rowContent(r,i)+'</div>').join('')+(x.extra.length?'<h3>本页其他已译语句</h3>'+x.extra.map(partial).join(''):'')
  applyReading()
 }catch(e){if(n===serial)box.textContent=e.message}
}
function partial(s){return '<div class="zh"><small>'+esc(s.model)+' · 单句缓存</small><div class="en">'+esc(s.en)+'</div>'+esc(s.zh)+'</div>'}
function rowContent(r,i){
 return '<div class="'+(r.zh?'en':'en pending')+'">'+esc(r.en)+'</div>'+(r.zh?'<div class="zh"><small>'+esc(r.model)+'</small><br>'+esc(r.zh)+'</div>':r.partial.map(partial).join('')+'<button onclick="translateOne('+i+',this)">翻译此段</button>')+'<button onclick="explain('+i+')">解释此段 ↗</button>'
}
async function translateOne(i,btn){
 const n=serial,m=chosen()
 btn.disabled=true;btn.textContent='翻译中…'
 try{
  const x=await research('paragraph',{index:i})
  if(n!==serial)return
  const r=translated.rows[i]
  r.zh=x.zh;r.model=m
  el('para'+i).innerHTML=rowContent(r,i)
 }catch(e){btn.textContent=e.message+' · 点击重试';btn.disabled=false}
}
function explain(i){if(busy)return;discuss();el('q').value='请用通俗中文解释这段原文的术语和逻辑。\n'+translated.rows[i].en.slice(0,1000)}
function saveDual(){downloadMD('# '+current().title+' · P. '+pg+'\n\n'+translated.rows.concat(translated.extra).map(r=>r.en+'\n\n'+(r.zh||r.partial.map(s=>s.en+'\n'+s.zh).join('\n'))).join('\n\n---\n\n'))}
function graphHover(nodes,g,edges){
 el('detail').insertAdjacentHTML('afterbegin','<label><input id="translateGraph" type="checkbox" '+(hoverOn.checked?'checked':'')+'> 悬停翻译英文 · 停留 0.7 秒按量调用</label><div id="termTip" hidden></div>')
 const tip=el('termTip'),toggle=el('translateGraph')
 let timer,version=0
 function clear(){version++;clearTimeout(timer);tip.hidden=true}
 function bind(element,text){
  element.onmouseenter=()=>{
   clear()
   if(!toggle.checked||!/[a-z]/i.test(text))return
   const n=version
   timer=setTimeout(async()=>{
    if(n!==version||!tip.isConnected||!document.querySelector('dialog').open)return
    const r=element.getBoundingClientRect(),d=document.querySelector('dialog')
    const box=d.getBoundingClientRect()
    tip.style.left=Math.max(5,Math.min(box.width-296,r.left-box.left))+'px'
    tip.style.top=r.bottom-box.top+d.scrollTop+4+'px'
    tip.hidden=false;tip.textContent='翻译中…'
    try{const x=await sendJSON('graph-term',{text,model:chosen()});if(n===version)tip.textContent=x.zh}
    catch(e){if(n===version)tip.textContent=e.message}
   },700)
  }
  element.onmouseleave=clear
 }
 toggle.onchange=clear
 document.querySelectorAll('#detail svg g[transform]').forEach((e,i)=>bind(e,nodes[i].k==null?nodes[i].text:g.nodes[nodes[i].k].title))
 document.querySelectorAll('#detail button').forEach((e,i)=>bind(e,g.nodes[edges[i].b].title+' '+edges[i].terms.join(' / ')))
}
function clearImage(){
 pasteVersion++;pictureData=null
 el('attachment').hidden=true;el('attachment').replaceChildren();el('check').hidden=mode==='search'
}
document.getElementById('q').addEventListener('paste',async e=>{
 const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'))
 if(!file||busy||mode!=='qa')return
 e.preventDefault()
 clearImage()
 const n=pasteVersion
 try{
  const img=await createImageBitmap(file)
  if(n!==pasteVersion){img.close();return}
  const scale=Math.min(1,2000/Math.max(img.width,img.height))
  const c=document.createElement('canvas')
  c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close()
  pictureData=c.toDataURL('image/jpeg',0.9)
  resetScope();el('check').hidden=true
  el('attachment').hidden=false
  el('attachment').innerHTML='<img alt="待发送图片"><small>仅发送图片和问题 · '+esc(lib.models.includes('deepseek-flash')?'Flash':chosen())+' · 不存历史</small><button onclick="clearImage()">移除</button>'
  el('attachment').firstChild.src=pictureData
 }catch{dialog('无法读取图片','请改用系统截图后粘贴。')}
})
async function askPicture(){
 busy=true;el('send').disabled=true
 const q=el('q').value.trim()||'请用两句大白话讲讲这张图。'
 el('result').innerHTML='<p>正在分析图片…</p><progress></progress>'
 try{
  const x=await sendJSON('image-question',{image:pictureData,q})
  el('result').innerHTML='<b>'+esc(q)+'</b><p>'+esc(x.trace[0].model)+' · '+x.trace[0].tokens+' tokens</p><div class="answer">'+esc(x.answer)+'</div>'
  clearImage();el('q').value=''
 }catch(e){el('result').textContent=e.message}
 finally{busy=false;el('send').disabled=false}
}
function pairList(pairs,ids){
 if(!pairs?.length)return '<p>英文关键词不足，无法估计词汇相似度。</p>'
 const name=i=>esc(lib.items.find(x=>x.id===ids[i]).title)
 const terms=arr=>esc(arr.join(' · ')||'未找到')
 return '<h3>两两关联 · '+pairs.length+' 组</h3><p>比较前四页英文用词。分数越接近 1，词汇越相似；它不能说明创新点是否兼容。</p>'+pairs.map((p,i)=>'<details '+(i===0?'open':'')+'><summary>'+p.score+'　'+name(p.a)+' × '+name(p.b)+'</summary><p>共同词　'+terms(p.common)+'</p><div>'+name(p.a)+' 更常见　'+terms(p.left)+'</div><div>'+name(p.b)+' 更常见　'+terms(p.right)+'</div></details>').join('')
}
