const el=id=>document.getElementById(id), esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let lib,id,pg=1,z=100,mode='qa',busy=false,refs=[]
const modes={qa:'问答',read:'精读',compare:'对比',search:'查原文'}
const examples={
qa:['这篇论文解决了什么问题？','核心方法有哪些创新？','作者如何验证各模块的作用？'],
read:['从研究问题、方法、实验、局限四方面精读，区分原文和推断。','用初学者能理解的语言解释方法流程。'],
compare:['这些论文解决的问题有哪些关联？逐篇比较创新和不同点，判断能否把创新点迁移到同一个研究问题，并设计一套可验证的融合方案。'],
search:['ablation study','Table 1','limitations']}
function dialog(t,b){document.querySelector('dialog').classList.remove('wide');el('heading').textContent=t;el('detail').innerHTML=b;document.querySelector('dialog').showModal()}
async function api(path,body){
 const r=await fetch('/'+path,body?{method:'POST',headers:{'X-Paper':'1'},body}:{})
 if(r.status===413)throw Error('文件超出限制')
 if(!r.headers.get('content-type')?.includes('json'))throw Error('本地服务异常，请检查启动窗口')
 const data=await r.json();if(data.error)throw Error(data.error);return data
}
function settings(){dialog('模型设置','<b>'+esc(chosen())+'</b><p>'+esc(lib.base)+'</p>'+(lib.key?'已读取密钥，尚未验证有效性':'未检测到密钥')+'<p>关闭启动窗口，双击项目里的「更新密钥.cmd」，粘贴 DeepSeek 密钥并回车，再双击「启动.cmd」。其他服务见 README。</p>每次研读使用 2 次调用，开启核查后共 3 次。查原文完全在本地运行。')}
function originalReport(){let d=lib.evaluation;dialog('本地检索评测',d?'<b>OCTOPUS · '+d.n+' 条检索题</b><p>指定证据页命中率 @5</p>'+d.rows.map(x=>esc(x.name)+'　'+x.hit+' / '+d.n+'　MRR@5 '+x.mrr+'　'+x.ms+' ms / 题<progress value="'+x.hit+'" max="'+d.n+'"></progress>').join('<br>')+'<p>固定题集，索引预热后计时。只测检索，不代表生成答案准确率。</p>':'请按 README 执行 evaluate.py 后刷新。')}
function historyView(){dialog('最近 30 次研读',lib.history.map((x,i)=>'<button onclick="restore('+i+')">'+esc(x.question)+'</button>').join('')||'还没有研读记录')}
function restore(i){if(busy)return;document.querySelector('dialog').close();let x=lib.history[i];select(x.ids[0]);show(x)}
function current(){return lib.items.find(x=>x.id===id)}
function list(){
 el('count').textContent=lib.items.length+' 篇'
 el('list').innerHTML=lib.items.filter(x=>x.title.toLowerCase().includes(el('filter').value.toLowerCase())).map(x=>'<button class="'+(x.id===id?'active':'')+'" onclick="select(\''+x.id+'\')">'+esc(x.title)+'<small>PDF　·　'+x.pages+' 页</small></button>').join('')
}
function select(uid,keep=false){
 if(busy)return
 id=uid;list();go(Number(localStorage.getItem("page:"+id))||1);navigation();if(!keep)tab(mode)
}
function go(n){
 if(!id)return
 pg=Math.min(current().pages,Math.max(1,Math.floor(n)||1))
 el('page').value=pg;el('total').textContent='/ '+current().pages
 el('sheet').src='/page/'+id+'/'+pg;el('sheet').hidden=false;el('empty').hidden=true
 el('pdf').href='/pdf/'+id+'#page='+pg;el('canvas').scrollTop=0;pageChanged()
}
function zoom(d){z=d?Math.max(50,Math.min(250,z+d)):100;el('zoom').textContent=z+'%';el('paperFrame').style.width=z+'%'}
function tab(m){
 if(busy)return
 clearImage();resetScope();mode=m
 el('tabs').innerHTML=Object.entries(modes).map(([k,v])=>'<button class="'+(k===m?'active':'')+'" onclick="tab(\''+k+'\')">'+v+'</button>').join('')
 el('extra').innerHTML=m==='compare'?'当前论文已选，再勾选 1–9 篇'+lib.items.filter(x=>x.id!==id).map(x=>'<label><input type="checkbox" value="'+x.id+'">'+esc(x.title)+'</label>').join(''):''
 el('check').hidden=m==='search'
 el('privacy').textContent=m==='search'?'本地检索 · 建议使用论文原文关键词':'发送问题及相关原文片段至模型服务，可能计费。'
 el('result').innerHTML='<div class="hero"><div class="star">✦</div><h2>'+({qa:'想了解论文的哪一部分？',read:'生成结构化研读笔记',compare:'比较创新点与融合思路',search:'查找原文证据'})[m]+'</h2><p>'+(m==='search'?'点击检索结果，跳转至对应页面。':'点击下方示例填入问题，确认后发送。')+'</p></div>'+examples[m].map((s,i)=>'<button class="prompt" onclick="fillQ('+i+')"><span>↗</span>'+s+'</button>').join('')
 if(m==='compare')el('extra').insertAdjacentHTML('beforeend','<button onclick="matrix()">本地对比 · 查看创新与差异证据</button>');if(m==='qa'&&id)shortcuts();el('q').value=['read','compare'].includes(m)?examples[m][0]:''
 el('q').placeholder=m==='search'?'输入关键词，Enter 检索':m==='qa'?'输入问题或 Ctrl + V 粘贴图片':'输入问题，Enter 发送'
 el('send').textContent=m==='search'?'检索 ↑':m==='compare'?'分析与融合 ↑':'发送 ↑'
 if(m==='compare')el('privacy').textContent='发送各篇相关片段至模型。勾选越多，费用越高。研究设想需验证。'
}
function fillQ(i){el('q').value=examples[mode][i];el('q').focus()}
function jump(i){let x=refs[i];select(x.id,true);go(x.page)}
function show(x){
 refs=x.refs
 last=x;let html=x.answer?'<b>'+esc(x.question)+'</b><p>'+x.trace.map(t=>esc(t.role)+' ✓').join(' → ')+'<br>'+x.seconds+' 秒 · '+x.trace.reduce((a,t)=>a+t.tokens,0)+' tokens</p><div class="answer">'+esc(x.answer).replace(/\[(\d+)\]/g,(_,i)=>'<button class="cite" onclick="jump('+(i-1)+')">['+i+']</button>')+'</div>':''
 el('result').innerHTML=html+'<h3>原文证据 · '+refs.length+'</h3>'+refs.map((r,i)=>'<button class="snippet" onclick="jump('+i+')"><b>['+(i+1)+'] '+esc(lib.items.find(a=>a.id===r.id).title)+' · 第 '+r.page+' 页 ↗</b>'+esc(r.text.slice(0,190))+'…</button>').join('')
 el('result').scrollTop=0
 if(x.answer){
 el('result').insertAdjacentHTML('afterbegin',summary(x))
 el('result').querySelector('.answer').insertAdjacentHTML('afterend','<div class="actions"><button onclick="follow()">继续追问</button><button onclick="clip()">存为笔记</button><button onclick="exportAnswer()">导出 MD</button></div>')
 }
 
}
async function run(){
 if(busy)return
 if(mode==='qa'&&pictureData)return askPicture()
 const q=el('q').value.trim(),ids=[id,...Array.from(document.querySelectorAll('#extra input:checked'),x=>x.value)]
 if(!id||!q||ids.length>10||mode==='compare'&&ids.length<2)return dialog('请检查输入','请选择论文并输入问题。对比需要 2–10 篇论文。')
 const scope={...pending};busy=true;el('send').disabled=true
 el('result').innerHTML='<p>'+(mode==='search'?'正在检索…':'正在研读，请稍候…')+'</p><progress></progress>'
 const token=crypto.randomUUID();const timer=watch(token);try{const x=await api('task',new Blob([JSON.stringify({ids,q,mode,model:chosen(),token,...scope,verify:el('verify').checked})],{type:'application/json'}));resetScope();show(x);if(x.answer){lib.history.unshift(x);lib.history.length=Math.min(lib.history.length,30)}}
 catch(e){el('result').textContent=e.message}
 finally{clearInterval(timer);busy=false;el('send').disabled=false}
}
el('q').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();run()}}
el('filter').oninput=list
el('file').onchange=async e=>{
 if(busy)return
 busy=true;let uid,errors=[]
 for(const f of e.target.files){
  try{if(f.size>40*1024**2)throw Error('超过 40 MB');let body=new FormData();body.append('pdf',f);uid=(await api('upload',body)).id}
  catch(err){errors.push(f.name+' '+err.message)}
 }
 busy=false;e.target.value='';el('filter').value='';await init(uid||id);if(errors.length)dialog('未导入',esc(errors.join(' / ')))
}
async function init(uid){lib=await api('library');initModels();select(uid||lib.items.find(i=>i.id===localStorage.getItem('current'))?.id||lib.items[0]?.id)}
init().catch(e=>dialog('加载失败',esc(e.message)))


