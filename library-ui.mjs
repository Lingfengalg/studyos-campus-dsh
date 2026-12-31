import { extract } from "./reader.mjs";

let secret=location.hash.slice(1);
history.replaceState(null,"",location.pathname);
const el=id=>document.getElementById(id);
const set=(id,text)=>{el(id).textContent=text;};
const show=(id,visible)=>{el(id).hidden=!visible;};
function make(tag,cls="",...content){
  const target=document.createElement(tag);
  if(cls)target.className=cls;
  target.append(...content);return target;
}
const labels={textbook:"教材",paper:"历年卷",slides:"课件",solutions:"答案",syllabus:"考纲",notes:"笔记"};
const unit=row=>row.format==="pdf"?"页":row.format==="pptx"?"张":"段";
const reader=el("reader");
const message=()=>reader.open?"reader-status":"notice";
function guard(action){
  return async ev=>{
    set(message(),"");
    try { await action(ev); }
    catch (err) {
      set(message(),err instanceof Problem?err.message:"暂时无法访问本机库。请让同一台电脑上的 DSH 重新打开资料库。");
    }
  };
}
class Problem extends Error{}
async function api(route,data={}){
  const r=await fetch("/"+route,{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
    headers:{"content-type":"application/json","x-studyos-local":secret},body:JSON.stringify(data)});
  if(!r.ok)throw new Problem(r.status===403?"这个窗口已失效，请从本机 DSH 重新打开。":
      r.status===413?"文件过大，请拆分成小一些的资料。":"请检查科目、年份、资料大小和内容格式。");
  return r.json();
}
let data={},selected=[],current,page=1,more=null,queryTicket=0,pageTicket=0;
const name=f=>f.name.replace(/\.[^.]+$/,"").replace(/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,120);
function guess(f){
  const title=name(f),matches=title.match(/(?:19|20)[0-9]{2}/g)||[];
  const kind=/解析|参考答案|题解|solutions?|keys?/i.test(title)?"solutions":/考试范围|考纲|大纲|syllabus/i.test(title)?"syllabus":
    /真题|试卷|期[中末]|历年|exam|paper/i.test(title)?"paper":/课件|讲义|lecture|slide/i.test(title)||/\.pptx$/i.test(f.name)?"slides":
    /笔记|notes?/i.test(title)||/\.(md|txt|tsv|csv)$/i.test(f.name)?"notes":"textbook";
  return {f,title,kind:el("type").value==="auto"?kind:el("type").value,
    year:el("year").value.trim()||(matches.length===1?matches[0]:"")};
}
function field(node,title,value,change){
  node.setAttribute("aria-label",title);node.value=value;
  node.oninput=()=>change(node.value);
  return node;
}
function drawFiles(){
  el("picked").replaceChildren(...selected.map((v,i)=>{
    const title=field(make("input"),"资料名称 "+(i+1),v.title,x=>v.title=x);
    title.maxLength=120;
    const year=field(make("input"),"资料年份 "+(i+1),v.year,x=>v.year=x);
    year.maxLength=4;year.placeholder="年份";year.inputMode="numeric";
    const types=make("select");
    for(const [key,label] of Object.entries(labels))types.add(new Option(label,key));
    field(types,"资料类型 "+(i+1),v.kind,x=>v.kind=x);
    const del=make("button","","×");
    del.setAttribute("aria-label","移除待导入文件 "+(i+1));
    del.onclick=()=>{selected.splice(i,1);drawFiles();};
    return make("div","selection",make("div","caption",title,del),types,year);
  }));
  el("save").disabled=!selected.length;
  set("save",selected.length?"建立本地索引 · "+selected.length+" 份":"建立本地索引");
}
let busy=false;
function pick(files){
  if(busy)return;
  if(files.length+selected.length>20){set("import-status","每批最多 20 份，请分批添加。");return;}
  selected.push(...Array.from(files).map(guess));
  el("choose").value="";
  set("import-status","核对每份资料的标题、类别和年份后再导入。");
  drawFiles();
}
function loading(value){
  busy=value;
  for(const node of document.querySelectorAll(".setup :is(button,input,select),#end"))node.disabled=value;
  show("progress",value);
}
async function save(){
  const subject=el("course").value.trim();
  if(!subject){el("course").focus();set("import-status","先写一个科目名称，同一科的资料会自动归在一起。");return;}
  if(!selected.length||busy)return;
  if(selected.some(v=>!v.title.trim()||v.year&&!/^(19\d\d|20\d\d|2100)$/.test(v.year))){
    set("import-status","请核对标题。年份可留空，填写时用 1900–2100 之间的四位数字。");return;
  }
  loading(true);
  let added=0,skipped=0,possible=0,fail="";
  const retry=[];
  try{
    for(const [i,v] of selected.entries()){
      const progress=(p,n)=>{
        el("progress").value=(i+p/n)/selected.length;
        set("import-status","解析 "+(i+1)+" / "+selected.length+" · "+v.title+(n===1?"":" · 第 "+p+" / "+n+" 页"));
      };
      progress(0,1);
      try{
        const parsed=await extract(v.f,progress);
        const result=await api("import",{subject,title:v.title.trim(),year:v.year?Number(v.year):null,kind:v.kind,...parsed});
        if(result.duplicate)skipped++;else added++;
        if(result.item.text_pages<result.item.page_count)possible++;
      }catch(error){
        retry.push(v);
        const why=error instanceof Problem||/^[\u4e00-\u9fa5]/.test(error.message)?error.message:
          error.name==="PasswordException"?"PDF 需要密码，请先在本机解锁。":"解析失败，请检查格式或另存为纯文本。";
        if(!fail)fail=v.title+"："+why;
      }
    }
    selected=retry;
    const note="新增 "+added+" 份，重复跳过 "+skipped+" 份。"+(possible?possible+" 份有空白或扫描页。":"")+
      (fail?"未完成 "+retry.length+" 份，可重试。"+fail:"");
    set("import-status",note);
    el("filter").value=el("query").value="";
    await reload();
  } finally {loading(false);drawFiles();}
}
function context(){
  const filter=el("filter").value;
  return {subject:filter,rows:data.sources.filter(d=>!filter||d.subject===filter)};
}
function overview(){
  const {rows,subject}=context();
  const stats=[["科目",new Set(data.sources.map(r=>r.subject)).size],["资料",data.total],
    ["历年卷",data.sources.filter(r=>r.kind==="paper").length],["已索引页 / 段",data.sources.reduce((n,r)=>n+r.text_pages,0)]];
  el("stats").replaceChildren(...stats.map(([k,v])=>make("div","count",make("strong","",String(v)),make("span","",k))));
  const active=el("course").value.trim()||subject;
  const sources=active?data.sources.filter(r=>r.subject===active):rows;
  const papers=sources.filter(r=>r.kind==="paper");
  const years=Array.from(new Set(papers.map(r=>r.year).filter(Boolean))).sort((a,b)=>b-a);
  const unknown=papers.filter(r=>!r.year).length;
  const missing=sources.reduce((n,r)=>n+r.page_count-r.text_pages,0);
  const summary=[years.length?"历年卷："+years.slice(0,9).join("、")+(years.length>9?" 等 "+years.length+" 年":""):"",
    unknown?unknown+" 份试卷未标年份":"",missing?missing+" 页 / 段待核对文字":""].filter(Boolean);
  set("gaps",[active&&"正在整理："+active,...summary].filter(Boolean).join(" · "));
  const next=[["教材与考纲",["textbook","syllabus"],"确认考查范围"],["历年试卷",["paper"],"按年份整理"],["答案与课件",["solutions","slides","notes"],"核对解题依据"]];
  el("steps").replaceChildren(...next.map(([label,kinds,tip],i)=>{
    const n=sources.filter(r=>kinds.includes(r.kind)&&r.text_pages).length;
    const go=make("button",n?"step done":"step",make("em","",n?"✓":String(i+1)),
      make("span","",make("b","",label),make("span","",n?"已索引 "+n+" 份":tip)));
    go.title="添加"+label;
    go.onclick=()=>{
      if(busy)return;
      if(active)el("course").value=active;
      if(selected.length){
        set("import-status","请先处理已选择的资料，再切换添加类型。");
        el("save").focus();return;
      }
      el("year").value="";
      el("type").value=kinds.length===1?kinds[0]:"auto";
      if(!active){el("course").focus();set("import-status","先填科目，再选择"+label+"。");return;}
      el("choose").click();
    };
    return go;
  }));
}
async function reload(){
  const last=el("filter").value;
  data=await api("list");
  const names=data.subjects.map(r=>r.subject);
  el("courses").replaceChildren(...names.map(n=>new Option(n,n)));
  el("filter").replaceChildren(new Option("全部科目",""),...names.map(n=>new Option(n,n)));
  if(names.includes(last))el("filter").value=last;
  overview();
  await find();
}
function item(row){
  const meta=make("div","meta",make("span","pill",labels[row.kind]),make("span","",row.subject),
    make("span","",row.year?String(row.year):row.format.toUpperCase()));
  const position=row.page?"第 "+row.page+" "+unit(row)+(row.possible_question?" · 疑似第 "+row.possible_question+" 题":""):
    row.text_pages+" / "+row.page_count+" "+unit(row)+"有文字";
  meta.append(make("span",!row.text_pages?"warn":"",position));
  if(!row.text_pages)meta.append(make("span","warn","待补文字"));
  if((row.allow_until||data.sources.find(x=>x.source_id===row.source_id)?.allow_until||0)>Date.now())meta.append(make("span","warn","已开摘录"));
  const open=make("button","",row.page?"查看原文":"查看");
  open.onclick=guard(()=>view(row.source_id,row.page||1,row.page?el("query").value.trim():""));
  return make("article","item",make("div","",make("h3","",row.title),meta),open);
}
async function find(append=false){
  const ticket=++queryTicket;
  const {subject,rows}=context();
  const query=el("query").value.trim();
  if(query.length>100)throw new Problem("请用不超过 100 字的关键词。");
  const list=el("items");
  let results=rows,matches=[];
  if(query){
    const found=await api("search",{query,...subject?{subject}:{},limit:12,offset:append?more:0});
    if(ticket!==queryTicket)return;
    matches=found.matches;
    more=found.next_offset;
    const visible=new Set(matches.map(x=>x.source_id));
    results=append?[]:rows.filter(r=>!visible.has(r.source_id)&&r.title.toLowerCase().includes(query.toLowerCase()));
  }else more=null;
  if(!append)list.replaceChildren();
  list.append(...matches.map(item),...results.map(item));
  set("matches",list.childElementCount+(query?" 条匹配":" 份"));
  if(!list.childElementCount)list.append(make("div","blank",
    make("h3","",data.total?"没找到匹配资料":"从一门课开始"),
    make("p","",data.total?"试试更短的关键词，或查看扫描页是否已补文字。":"先选一份教材，再加一套历年卷。以后可直接问 DSH「这个知识点在哪一年考过？」")));
  show("more",more!==null);
}
function rights(){
  const yes=(current.allow_until||0)>Date.now();
  set("access",yes?"已开启至 "+new Date(current.allow_until).toLocaleTimeString()+"，当前 DSH 模型可分段读取这份资料。":
    "默认只给模型目录与匹配位置。开启后，同一插件进程中的 DSH 会话可在 15 分钟内分段读取整份资料。");
  set("grant",yes?"立即关闭摘录":"允许本轮模型摘录 15 分钟");
}
function editing(yes){
  show("edit-fields",yes);
  el("edit").setAttribute("aria-expanded",String(yes));
  for(const id of ["prev","next","position","grant","remove","fill","edit"]) {
    el(id).disabled=yes||(id==="prev"&&page===1)||(id==="next"&&page===current?.page_count);
  }
  if(!yes)return;
  for(const k of ["title","subject","year","kind"])el("edit-"+k).value=current[k]??"";
  el("edit-title").focus();
}
for(const [kind,label] of Object.entries(labels))el("edit-kind").add(new Option(label,kind));
el("edit").onclick=()=>editing(true);
el("cancel-edit").onclick=()=>{editing(false);el("edit").focus();};
el("save-edit").onclick=guard(async()=>{
  const row=current, pos=page, year=el("edit-year").value.trim();
  const update={year:year?Number(year):null};
  for(const k of ["title","subject","kind"])update[k]=el("edit-"+k).value.trim();
  if(!update.subject||!update.title||(year&&!/^(19\d\d|20\d\d|2100)$/.test(year)))
    throw new Problem("请核对名称、科目和年份。年份可留空。");
  try{
    await api("revise",{source_id:row.source_id,update,expected:row});
  }catch(e){
    if(e instanceof Problem)throw new Problem("未修改，请核对字段，确认目标科目没有这一份资料。如其他窗口有更新请重新打开。");
    throw e;
  }
  el("course").value=update.subject;
  el("filter").value=el("query").value="";
  await reload();
  if(!reader.open||current.source_id!==row.source_id)return;
  await view(row.source_id,pos);
  set("reader-status","已保存，原文件未移动。");
});
async function view(key,pos,query=""){
  const ticket=++pageTicket;
  const row=data.sources.find(x=>x.source_id===key);
  if(!row||!Number.isInteger(pos)||pos<1||pos>row.page_count)throw new Problem("请输入有效的位置。");
  const body=await api("page",{source_id:key,page:pos,query});
  if(ticket!==pageTicket)return;
  current=row;page=pos;
  set("source-title",row.title);
  set("source-meta",[row.subject,labels[row.kind],row.year,row.format.toUpperCase()].filter(Boolean).join(" · "));
  el("position").max=row.page_count;el("position").value=page;
  set("pages","/ "+row.page_count+" "+unit(row));
  el("prev").disabled=page<=1;el("next").disabled=page>=row.page_count;
  editing(false);
  const box=el("text");
  set("text",body.text||"暂无文字");box.scrollTop=0;
  let mark;
  if(body.position!=null&&query){
    const at=body.position, until=at+Math.max(query.length,1);
    mark=make("mark","",body.text.slice(at,until));
    box.replaceChildren(body.text.slice(0,at),mark,body.text.slice(until));
  }
  show("missing",!body.has_text);el("supplement").value="";
  rights();set("reader-status","");
  if(!reader.open)reader.showModal();
  if(mark)box.scrollTop=mark.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight/3;
}
el("choose").onchange=e=>pick(e.target.files);
for(const event of ["dragover","drop"])document.addEventListener(event,e=>e.preventDefault());
el("drop").ondragover=()=>el("drop").classList.add("hot");
el("drop").ondragleave=()=>el("drop").classList.remove("hot");
el("drop").ondrop=e=>{el("drop").classList.remove("hot");pick(e.dataTransfer.files);};
el("type").onchange=()=>{for(const v of selected)v.kind=guess(v.f).kind;drawFiles();};
el("year").onchange=()=>{for(const v of selected)v.year=guess(v.f).year;drawFiles();};
el("course").oninput=()=>{if(data.sources)overview();};
el("save").onclick=guard(save);
el("go").onclick=guard(()=>find());
el("more").onclick=guard(()=>find(true));
el("query").onkeydown=guard(e=>e.key==="Enter"&&find());
el("query").oninput=guard(()=>!el("query").value&&find());
el("filter").onchange=guard(()=>{if(!busy&&!selected.length)el("course").value=el("filter").value;overview();return find();});
el("close").onclick=()=>reader.close();
reader.onclose=()=>{++pageTicket;set("text","");el("supplement").value="";};
el("prev").onclick=guard(()=>view(current.source_id,page-1));
el("next").onclick=guard(()=>view(current.source_id,page+1));
el("position").onchange=guard(()=>view(current.source_id,Number(el("position").value)));
el("fill").onclick=guard(async()=>{
  const key=current.source_id, pos=page;
  await api("supplement",{source_id:key,page:pos,text:el("supplement").value,expected:current});
  await reload();
  await view(key,pos);
});
el("grant").onclick=guard(async()=>{
  const row=current,yes=!(row.allow_until>Date.now());
  if(yes&&!confirm("向同一插件进程下的 DSH 会话开放这份资料 15 分钟？模型将能读取原文。请先确认资料可分享、模型可信。"))return;
  const result=await api("consent",{source_id:row.source_id,yes,expected:row});
  row.allow_until=result.until;
  rights();await find();
});
el("remove").onclick=guard(async()=>{
  if(!confirm("移除「"+current.title+"」的本机文字与索引？无法恢复，但不删除原文件。"))return;
  await api("remove",{source_id:current.source_id,confirm:true,expected:current});
  reader.close();await reload();
});
el("end").onclick=guard(async()=>{
  if(selected.length&&!confirm("仍有未导入资料，确定退出？"))return;
  await api("close");secret="";show("workspace",false);show("end",false);
  el("workspace").replaceChildren();el("stats").replaceChildren();
  set("notice","已收回本轮摘录权限，可关闭此页。");
});
setInterval(()=>{if(reader.open)rights();},5000);
await guard(async()=>{
  const init=await api("start");
  secret=init.key;
  el("course").value=init.prefill.subject||"";
  el("year").value=init.prefill.year||"";
  el("type").value=init.prefill.kind||"auto";
  await reload();
})();
