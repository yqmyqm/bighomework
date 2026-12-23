let dual=false,serial=0,translated=null
const chosen=()=>el('model').value
function initModels(){
 if(!Array.isArray(lib.models)||!lib.models.length){
  lib.models=[lib.model||'deepseek-flash']
  dialog('需要重启旧版服务','检测到旧版 PaperMind。请关闭旧的启动窗口，重新双击启动.cmd，然后刷新本页。')
 }
 el('model').innerHTML=lib.models.map(m=>'<option value="'+esc(m)+'">'+esc(m==='deepseek-flash'?'DeepSeek Flash':m==='deepseek-v4-pro'?'DeepSeek Pro':m)+'</option>').join('')
 const prev=localStorage.getItem('pm.model')
 el('model').value=lib.models.includes(prev)?prev:lib.models.includes(lib.model)?lib.model:lib.models[0]
 el('setting').textContent='⚙ 设置'
}
function switchModel(){clearTip();localStorage.setItem('pm.model',chosen());if(dual)showDual()}
const sendJSON=(url,x)=>api(url,new Blob([JSON.stringify(x)],{type:'application/json'}))
const research=(action,x={})=>sendJSON('research',{action,id,page:pg,model:chosen(),...x})
function wide(t,b){dialog(t,b);document.querySelector('dialog').classList.add('wide')}
function applyReading(){
 const panel=el('parallel')
 panel.classList.toggle('chinese',localStorage.getItem('pm.zh')==='1'&&!!translated?.rows)
 panel.style.setProperty('--reading',Number(localStorage.getItem('pm.size')||16)+'px')
 if(el('lang'))el('lang').textContent=panel.classList.contains('chinese')?'中英对照':'只看中文'
}
function toggleLanguage(){localStorage.setItem('pm.zh',localStorage.getItem('pm.zh')==='1'?'0':'1');applyReading()}
function fontStep(n){localStorage.setItem('pm.size',Math.max(13,Math.min(26,Number(localStorage.getItem('pm.size')||16)+n)));applyReading()}
function toggleDual(){if(!id)return;dual=!dual;textMode=false;pageChanged();el('canvas').scrollTop=0}
function watch(token){
 if(mode==='search')return
 const steps=['检索规划','本地检索','论文研读',...(el('verify').checked?['证据核查']:[])]
 const area=document.createElement('div')
 el('result').append(area)
 function render(label){area.innerHTML=steps.map((s,i)=>'<div class="step '+(s===label?'now':'')+'">'+(i<steps.indexOf(label)?'✓':i+1)+'　'+s+(s===label?' · 进行中':'')+'</div>').join('')}
 render('')
 return setInterval(async()=>{try{render((await api('stage/'+token)).label)}catch{}},650)
}
function locate(uid,p){if(!busy){closeDialog();select(uid);go(p)}}
async function matrix(translate=false){
 const ids=[id,...Array.from(document.querySelectorAll('#extra input:checked'),x=>x.value)]
 if(!id||ids.length<2||ids.length>10)return dialog('对比矩阵','请再勾选 1–9 篇论文。')
 try{
 const m=chosen()
 if(translate&&!confirm('将矩阵候选句发送至 '+m+' 翻译，调用一次。'))return
 wide('创新与迁移证据矩阵','<progress></progress>')
 const progress=el('detail').firstChild
 const x=await research(translate?'matrix_zh':'matrix',{ids})
 if(!progress.isConnected)return
 wide('创新与迁移证据矩阵','<p>本地关键词匹配的原文候选句，点击可核对。要判断能否融合，请在对比页点击「分析与融合」。</p>'+pairList(x.pairs,ids)+(translate?'<p>中文译文 · '+esc(m)+'</p>':'<button onclick="matrix(true)">翻译矩阵为中文</button>')+'<div style="overflow:auto"><table style="min-width:'+(100+ids.length*255)+'px"><thead><tr><th>维度</th>'+ids.map(uid=>'<th>'+esc(lib.items.find(a=>a.id===uid).title)+'</th>').join('')+'</tr></thead><tbody>'+x.rows.map(r=>'<tr><th>'+r.name+'</th>'+r.cells.map(c=>'<td>'+(c?'<button onclick="locate(\''+c.id+'\','+c.page+')"><b>P.'+c.page+'</b> '+esc(c.text)+(c.zh?'<div class="zh">'+esc(c.zh)+'</div>':'')+'</button>':'未定位')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>')
 }catch(e){dialog('对比失败',esc(e.message))}
}
async function network(){
 const g=await api('graph')
 if(!g.nodes.length)return dialog('知识图谱','请先导入论文')
 function draw(i){
 const node=g.nodes[i],edges=g.links.filter(l=>l.a===i)
 const nodes=[{x:365,y:156,text:node.title.slice(0,24),k:i}]
 const paths=[]
 edges.forEach((e,j)=>{
 const x=140+j*220,y=280
 nodes.push({x,y,text:g.nodes[e.b].title.slice(0,22),k:e.b})
 paths.push('<path d="M365 156 L'+x+' '+y+'"/>')
 })
 node.terms?.slice(0,4).forEach((t,j)=>{const x=95+j*180;nodes.push({x,y:43,text:t});paths.push('<path d="M365 156 L'+x+' 43"/>')})
 wide('论文知识图谱','<select id="focusNode">'+g.nodes.map((n,k)=>'<option value="'+k+'">'+esc(n.title)+'</option>').join('')+'</select><svg viewBox="0 0 730 325"><g stroke="#beb8fa" stroke-width="2">'+paths.join('')+'</g>'+nodes.map(({x,y,text,k})=>'<g transform="translate('+x+' '+y+')" '+(k!=null?'class="point" data-index="'+k+'"':'')+'><rect x="-'+(k==null?78:106)+'" y="-23" width="'+(k==null?156:212)+'" height="46" rx="15" fill="'+(k===i?'#554ad4':k==null?'#e6f5f4':'#edeaff')+'"/><text text-anchor="middle" y="5" font-size="13" fill="'+(k===i?'white':'#302e58')+'">'+esc(text.slice(0,23))+'</text></g>').join('')+'</svg><p>基于前四页英文词汇的 TF-IDF 余弦相似度。上方为关键词，下方为相关论文，连线不代表引用关系。</p>'+edges.map(e=>'<button onclick="locate(\''+g.nodes[e.b].id+'\',1)">'+esc(g.nodes[e.b].title)+' · '+e.score+'　'+esc(e.terms.join(' / '))+'</button>').join(''))
 graphHover(nodes,g,edges)
 el('focusNode').value=i;el('focusNode').onchange=e=>draw(+e.target.value)
 document.querySelectorAll('.point').forEach(g=>g.onclick=()=>draw(+g.dataset.index))
 }
 draw(Math.max(0,g.nodes.findIndex(n=>n.id===id)))
}
function report(){
 const d=lib.evaluation
 wide('检索自测 · 系统找对页了吗？','<p>这是答辩用的检索实验，日常读论文可以跳过。每道题都事先标好了答案所在页。系统找出 5 段原文，只要其中一段来自指定页，就算命中。这里不判断 AI 回答是否正确，也不调用付费模型。</p><p>例如，答案在第 12 页，第 3 段才来自该页，这道题就记为命中、排名 3。排名越靠前越好，MRR 是排名倒数的平均值，最高为 1。</p><div class="actions"><button id="rerun">重新评测 · 本地运行</button><button id="downloadResults">导出明细 JSON</button></div><p id="status"></p><div id="metrics"></div>')
 el('rerun').onclick=async()=>{
 const button=el('rerun'),status=el('status')
 button.disabled=true;status.textContent='正在运行三组检索…'
 try{lib.evaluation=await sendJSON('evaluate',{});if(button.isConnected)report()}catch(e){status.textContent=e.message;button.disabled=false}
 }
 el('downloadResults').disabled=!d
 if(!d){el('status').textContent='导入 README 指定版本的评测论文后点击重新评测。';return}
 el('downloadResults').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download='evaluation.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 const titles=[...new Set(d.rows[0].details.map(x=>x.title||'OCTOPUS'))]
 el('metrics').innerHTML='<select id="dataset"><option value="">全部论文</option>'+titles.map(t=>'<option>'+esc(t)+'</option>').join('')+'</select>　<label><input type="checkbox" id="miss">只看出现漏检的题</label><div id="scores"></div>'
 function render(){
 const title=el('dataset').value,filter=x=>!title||(x.title||'OCTOPUS')===title
 const cases=d.rows[0].details.filter(filter),absent=(d.absent||[]).filter(filter)
 el('scores').innerHTML='<p>'+cases.length+' 道定位题 · 页码命中率@5 和 MRR@5 · 耗时为全套平均值</p>'+d.rows.map(x=>{
 const all=x.details.filter(filter),hit=all.filter(v=>v.rank).length
 return '<div class="bar"><b>'+esc(({'BM25':'关键词检索','BM25 + TF-IDF / RRF':'关键词与字符相似度融合','图表优先 + BM25':'优先匹配图表编号'}[x.name]||x.name))+'</b><span>'+hit+' / '+cases.length+'　MRR '+(all.reduce((s,v)=>s+(v.rank?1/v.rank:0),0)/cases.length).toFixed(3)+'　'+x.ms+' ms</span></div><progress value="'+hit+'" max="'+cases.length+'"></progress>'
 }).join('')+'<details><summary>'+absent.length+' 道无答案题 · 待人工核验拒答</summary>'+absent.map(x=>'<p>'+esc(x.query)+'</p>').join('')+'</details><h3>逐题排名 · 按上方方法顺序</h3>'+d.rows[0].details.map((x,i)=>{
 const ranks=d.rows.map(row=>row.details[i].rank)
 if(!filter(x)||el('miss').checked&&ranks.every(Boolean))return ''
 return '<div class="rank">'+esc(x.title||'OCTOPUS')+' · '+esc(x.query)+'<br><b>第 '+x.gold+' 页　'+ranks.map(n=>n||'未命中').join('　/　')+'</b></div>'
 }).join('')
 }
 el('dataset').onchange=el('miss').onchange=render;render()
}
