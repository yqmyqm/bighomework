let last,pending={},textMode=false,outlineItems=[]
const getLocal=(key,otherwise)=>JSON.parse(localStorage.getItem(key)||'null')??otherwise
const notes=()=>getLocal('pm.notes',[])
const closeDialog=()=>document.querySelector('dialog').close()
function resetScope(){pending={};el('scope').innerHTML=''}
function scopeLabel(s){el('scope').innerHTML='<button onclick="resetScope()">'+esc(s)+'　×</button>'}
function discuss(){
 if(!id||busy)return
 tab('qa');pending={focus:pg};scopeLabel('仅第 '+pg+' 页')
 el('q').value='这页最想说明什么？用两句话讲清楚。'
 el('q').focus()
}
function follow(){
 if(busy||!last?.answer)return
 const x=last
 select(x.ids[0]);tab(x.ids.length>1?'compare':'qa')
 for(const box of document.querySelectorAll('#extra input'))box.checked=x.ids.includes(box.value)
 pending={previous:x.question,answer:x.answer}
 if(x.focus)pending.focus=x.focus
 scopeLabel('附上轮问答'+(x.focus?' · 第 '+x.focus+' 页':''))
 show(x);el('q').value='';el('q').focus()
}
function shortcuts(){
 el('result').insertAdjacentHTML('beforeend','<div class="eyebrow">研读工具</div><div class="tools"><button onclick="discuss()">本页讲解<small>限定证据范围</small></button><button onclick="outlineView()">图表索引<small>定位原文图表</small></button><button onclick="tab(\'read\');el(\'q\').value=\'按研究动机、方法、实验与局限生成组会汇报提纲，给出可能的追问。\'">组会提纲<small>整理汇报思路</small></button><button onclick="notebook()">阅读笔记<small>整理与导出</small></button></div>')
}
async function navigation(){
 outlineItems=[];el('navigator').innerHTML=''
 if(!id)return
 const uid=id
 const data=await api('outline/'+uid)
 if(uid===id){outlineItems=data;renderNav()}
}
function renderNav(){
 if(!id)return
 const marks=getLocal('marks:'+id,[])
 el('navigator').innerHTML='<div class="eyebrow">阅读导航</div><button class="navlink" onclick="outlineView()">图表索引 <b>'+outlineItems.length+'</b></button><button class="navlink" onclick="notebook()">本篇笔记 <b>'+notes().filter(n=>n.uid===id).length+'</b></button><div class="eyebrow">书签</div>'+(marks.map(p=>'<button class="pageTag" onclick="go('+p+')">P. '+p+'</button>').join('')||'<small>点击 ☆ 标记关键页</small>')
 el('mark').textContent=marks.includes(pg)?'★ 已标记':'☆ 书签'
}
function bookmark(){
 if(!id)return
 const key='marks:'+id,marks=getLocal(key,[])
 localStorage.setItem(key,JSON.stringify(marks.includes(pg)?marks.filter(p=>p!==pg):marks.concat(pg).sort((a,b)=>a-b)))
 renderNav()
}
function outlineView(){
 dialog('图表索引',outlineItems.map(r=>'<button onclick="go('+r.page+');closeDialog()"><b class="purple">'+r.label+'　·　第 '+r.page+' 页</b><br>'+esc(r.excerpt)+'</button>').join('')||'没有识别到独立图表标题。')
}
function plain(){if(id){dual=false;textMode=!textMode;pageChanged()}}
async function pageChanged(){
 refreshHover()
 localStorage.setItem('current',id);localStorage.setItem('page:'+id,pg)
 document.querySelector('#track i').style.width=(100*pg/current().pages)+'%'
 el('sheet').hidden=textMode;el('transcript').hidden=!textMode
 el('plain').textContent=textMode?'PDF 视图':'文本视图'
 renderNav()
 el('parallel').hidden=!dual
 el('dual').textContent=dual?'返回 PDF':'中英对照'
 if(dual){el('sheet').hidden=true;el('transcript').hidden=true;return showDual()}
 if(textMode){
 const url='text/'+id+'/'+pg
 el('transcript').textContent='提取中…'
 const x=await api(url)
 if(url==='text/'+id+'/'+pg)el('transcript').textContent=x.text||'本页没有可提取的文字'
 }
}
function notebook(){
 const data=notes()
 dialog('研读笔记','<div class="actions"><button onclick="editNote()">＋ 当前页笔记</button><button onclick="exportNotes()">导出全部 Markdown</button></div><p>仅保存于当前浏览器，清理浏览器数据前请导出。</p>'+data.map((n,i)=>'<div class="note"><b>'+esc(n.title)+' · P. '+n.page+'</b><p>'+esc(n.body.slice(0,130))+'</p><div class="actions"><button onclick="openNote('+i+')">回原文</button><button onclick="editNote('+i+')">编辑</button><button onclick="removeNote('+i+')">删除</button></div></div>').join(''))
}
function openNote(i){if(busy)return;const n=notes()[i];if(!lib.items.some(x=>x.id===n.uid))return dialog("论文已移除","请先在文库回收站恢复论文，笔记仍保留。");closeDialog();select(n.uid);go(n.page)}
function removeNote(i){if(confirm('确定删除这条笔记？')){const data=notes();data.splice(i,1);localStorage.setItem('pm.notes',JSON.stringify(data));renderNav();notebook()}}
function editNote(i=-1,initial='',source=null){
 if(!id)return dialog('笔记','请先导入论文')
 const data=notes(),n=data[i]||source||{uid:id,title:current().title,page:pg,body:initial}
 dialog('编辑笔记 · 第 '+n.page+' 页','<p>'+esc(n.title)+'</p><textarea id="memo" placeholder="记录你的理解、疑问或实验思路"></textarea><button id="saveNote" class="primary">保存笔记</button>')
 el('memo').value=n.body
 el('saveNote').onclick=()=>{
 const body=el('memo').value.trim()
 if(!body)return
 if(i<0)data.unshift({...n,body});else data[i]={...n,body}
 localStorage.setItem('pm.notes',JSON.stringify(data));renderNav();notebook()
 }
}
function answerMD(){
 return '## '+last.question+'\n\n'+last.answer+'\n\n### 证据索引\n'+last.refs.map((r,i)=>'['+(i+1)+'] '+lib.items.find(d=>d.id===r.id).title+' · PDF 第 '+r.page+' 页').join('\n\n')
}
function clip(){
 const r=last.refs[Number(last.answer.match(/\[(\d+)\]/)?.[1]||1)-1]
 editNote(-1,'',{uid:r.id,title:lib.items.find(x=>x.id===r.id).title,page:r.page,body:answerMD()})
}
function downloadMD(s){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([s],{type:'text/markdown;charset=utf-8'}))
 a.download='PaperMind-'+Date.now()+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function exportAnswer(){downloadMD(answerMD())}
function exportNotes(){downloadMD(notes().map(n=>'# '+n.title+' · P. '+n.page+'\n\n'+n.body).join('\n\n---\n\n'))}
function summary(x){
 return '<details><summary>查看协作记录与检索词</summary><p>'+esc(x.keys)+'</p>'+x.trace.map(t=>'<div class="navlink">'+esc(t.role)+'<small>'+esc(t.model)+' · '+t.tokens+' tokens</small></div>').join('')+'</details>'+(x.previous?'<small>追问自 '+esc(x.previous)+'</small><br>':'')
}
function oldReport(){
 const d=lib.evaluation
 if(!d)return originalReport()
 dialog('检索评测 · OCTOPUS','<p>开发集 · '+d.n+' 道有证据页的问题。指标只反映前五段中的页码命中情况。</p>'+d.rows.map(x=>'<b>'+esc(x.name)+'</b><div class="bar"><span>'+x.hit+' / '+d.n+' 命中</span><small>MRR@5 '+x.mrr+' · '+x.ms+' ms</small></div><progress value="'+x.hit+'" max="'+d.n+'"></progress>').join('')+'<h3>逐题排名</h3><small>数字顺序与上方方法一致，横线表示未命中。</small>'+d.rows[0].details.map((r,i)=>'<div class="rank">'+esc(r.query)+'<br><b>第 '+r.gold+' 页　'+d.rows.map(row=>row.details[i].rank||'—').join('　/　')+'</b></div>').join(''))
}
