import { extract } from "./reader.mjs";

let secret=location.hash.slice(1);
history.replaceState(null,"",location.pathname);
const el=id=>document.getElementById(id);
const set=(id,text)=>{el(id).classList.remove("success");el(id).textContent=text;};
const show=(id,visible)=>{el(id).hidden=!visible;};
function make(tag,cls="",...content){
  const target=document.createElement(tag);
  if(cls)target.className=cls;
  target.append(...content);return target;
}
const labels={textbook:"教材",paper:"历年卷",slides:"课件",solutions:"答案",syllabus:"考纲",notes:"笔记"};
const unit=row=>row.format==="pdf"?"页":row.format==="pptx"?"张":"段";
const reader=el("reader");

// These outlines and colors are part of the offline package. No external fonts,
// requests to Campus, or access to the site's storage are needed for the panel.
const paths={
  all:"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  textbook:"M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM19 17H6a2 2 0 0 0-2 2M8 7h7",
  paper:"M6 3h9l4 4v14H5V3h1zm8 0v5h5M9 12h6m-6 4h4",
  solutions:"M5 12l2 2 4-4m2 3h5M5 7h14M5 18h14M3 3h18v18H3z",
  slides:"M2 4h20M4 5v12h16V5M8 21l4-4 4 4M9 9l6 2-6 2z",
  syllabus:"M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h5",
  notes:"M12 4H4v16h16v-8M10 14l1-4 8-8 3 3-8 8z",
  lock:"M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  device:"M4 4h16v13H4zM8 21h8m-4-4v4",
  search:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  end:"M9 4H4v16h5m6-12 5 4-5 4m-6-4h11",
  add:"M5 12h14M12 5v14",
  x:"M6 6l12 12M6 18 18 6",
  check:"M5 12l4.5 4.5L19 7",
  layers:"m3 8 9-5 9 5-9 4.5zM3 12l9 5 9-5M3 16l9 5 9-5",
  shield:"M12 3 4 6v6c0 4 3 7 8 10 5-3 8-6 8-10V6zM9 12l2 2 4-4",
  moon:"M21.4 13.1A9.5 9.5 0 1 1 10.9 2.6a7.6 7.6 0 0 0 10.5 10.5Z",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"
};
function icon(key,size=19){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  for(const [k,v] of Object.entries({width:size,height:size,viewBox:"0 0 24 24",fill:"none",
    stroke:"currentColor","stroke-width":1.75,"stroke-linejoin":"round","stroke-linecap":"round","aria-hidden":"true"}))
    svg.setAttribute(k,v);
  const path=document.createElementNS(svg.namespaceURI,"path");
  path.setAttribute("d",paths[key]);svg.append(path);return svg;
}
for(const node of document.querySelectorAll("[data-icon]")){
  const key=node.dataset.icon;
  node.prepend(icon(key,key==="lock"?15:["x","search"].includes(key)?19:16));
}
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const deviceTheme=matchMedia("(prefers-color-scheme: dark)");
let manualTheme=false;
function play(node,key,frames,duration=235){
  if(!node?.isConnected||reduced.matches||document.hidden||typeof node.animate!=="function")return;
  const id="campus-"+key;
  try{
    for(const a of node.getAnimations())if(a.id===id)a.cancel();
    node.animate(frames,{id,duration,easing:"cubic-bezier(.21,.73,.24,1)"});
  }catch{} // Animation support must never block an action.
}
function stopEffects(){
  // Firefox can keep a CSS transition alive when its media rule stops
  // matching. Cancel in-flight effects as well, not just the next press.
  for(const a of document.getAnimations?.()||[])if(reduced.matches||a.id?.startsWith("campus-"))a.cancel();
}
reduced.addEventListener("change",stopEffects);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopEffects();});
document.addEventListener("click",ev=>{
  const node=ev.target.closest("button,summary");
  if(!node || node.disabled)return;
  const wide=node.matches(".step,.nav,summary");
  play(node,"press",[{scale:wide?".982":".93",opacity:.76},{scale:wide?"1.008":"1.035",offset:.56},{scale:"1",opacity:1}]);
},true);
function theme(dark){
  document.documentElement.dataset.theme=dark?"dark":"light";
  document.querySelector('meta[name="theme-color"]').content=dark?"#151521":"#f7f7fb";
  const label=dark?"浅色模式":"深色模式";
  for(const btn of [el("theme"),el("mobile-theme")]){
    btn.title="切换至"+label+" (Alt+D)";
    if(btn.id==="mobile-theme")btn.setAttribute("aria-label",label);
    btn.querySelector("svg")?.remove();
    btn.prepend(icon(dark?"sun":"moon"));
    if(btn.querySelector("span"))btn.querySelector("span").textContent=label;
    if(manualTheme)play(btn.firstChild,"theme",{transform:["rotate(-110deg) scale(.4)","rotate(12deg) scale(1.2)","none"]},455);
  }
}
function toggleTheme(){
  manualTheme=true;
  theme(document.documentElement.dataset.theme!=="dark");
}
theme(deviceTheme.matches);
deviceTheme.addEventListener("change",e=>{if(!manualTheme)theme(e.matches);});
el("theme").onclick=el("mobile-theme").onclick=toggleTheme;
const confirmBox=el("confirm");
function ask(title,body,accept,danger=false){
  if(confirmBox.open)return Promise.resolve(false);
  set("confirm-title",title);set("confirm-body",body);set("accept",accept);
  el("accept").className=danger?"destructive":"accent";
  confirmBox.returnValue="";
  return new Promise(resolve=>{
    confirmBox.onclose=()=>{
      set("confirm-body","");
      resolve(confirmBox.returnValue==="yes");
    };
    confirmBox.showModal();
  });
}
el("accept").onclick=()=>confirmBox.close("yes");
el("cancel").onclick=()=>confirmBox.close("no");
document.addEventListener("keydown",e=>{
  if(document.body.classList.contains("finished")||e.isComposing||e.defaultPrevented||confirmBox.open||reader.open)return;
  if(!e.shiftKey&&!e.altKey&&(e.ctrlKey||e.metaKey)&&e.code==="KeyK"){
    e.preventDefault();el("query").focus();el("query").select();
  }else if(!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&e.altKey&&e.code==="KeyD"){
    e.preventDefault();toggleTheme();
  }
});
function jump(id){
  el(id).focus({preventScroll:true});
  el(id).scrollIntoView({behavior:reduced.matches?"instant":"smooth",block:"center"});
}
el("skip").onclick=()=>jump("list-title");
el("jump").onclick=()=>jump("course");

const message=()=>reader.open?"reader-status":"notice";
function guard(action){
  return async ev=>{
    set(message(),"");
    try { await action(ev); }
    catch (err) {
      if(document.body.classList.contains("finished"))return;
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
let data={},selected=[],current,page=1,more=null,queryTicket=0,pageTicket=0,searchTimer;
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
  if(selected.length)el("picked").scrollIntoView({behavior:reduced.matches?"instant":"smooth",block:"nearest"});
}
function loading(value){
  busy=value;
  for(const node of document.querySelectorAll(".setup :is(button,input,select),#end"))node.disabled=value;
  show("progress",value);
  if(data.sources)overview();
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
    el("import-status").classList.toggle("success",!fail);
    el("kind-filter").value=el("filter").value=el("query").value="";
    await reload();
  } finally {loading(false);drawFiles();}
}
const kindNames={textbook:"教材",paper:"历年试卷",solutions:"参考答案",slides:"课件",syllabus:"考试大纲",notes:"笔记"};
const byType=new Map(),byCourse=new Map();
function nav(label,value,scope,mark){
  const btn=make("button","nav",mark,make("span","",label),make("small"));
  btn.title=label;
  btn.setAttribute("aria-pressed","false");
  btn.onclick=guard(async()=>{
    el(scope).value=value;
    await switchFilter(scope);
    if(el("list-title").getBoundingClientRect().top<0)el("list-title").scrollIntoView({block:"center"});
  });
  return btn;
}
for(const [key,label] of Object.entries({"":"全部资料",...kindNames})){
  if(key)el("kind-filter").add(new Option(label,key));
  const btn=nav(label,key,"kind-filter",icon(key||"all"));
  el("types").append(btn);
  byType.set(key,btn);
}
function subjects(names){
  byCourse.clear();
  el("subjects").replaceChildren();
  if(names.length){
    for(const key of ["",...names]){
      const btn=nav(key||"全部科目",key,"filter",make("i"));
      el("subjects").append(btn);
      byCourse.set(key,btn);
    }
  }
  show("no-subjects",!names.length);
}
function context(){
  const subject=el("filter").value,kind=el("kind-filter").value;
  return {subject,kind,rows:data.sources.filter(r=>(!subject||r.subject===subject)&&(!kind||r.kind===kind))};
}
function navigation(){
  const {subject,kind}=context(),totals=new Map(),groups=new Map();
  for(const r of data.sources){
    if(!subject||r.subject===subject){
      totals.set("",(totals.get("")||0)+1);
      totals.set(r.kind,(totals.get(r.kind)||0)+1);
    }
    if(!kind||r.kind===kind){
      groups.set("",(groups.get("")||0)+1);
      groups.set(r.subject,(groups.get(r.subject)||0)+1);
    }
  }
  for(const [buttons,counts,choice] of [[byType,totals,kind],[byCourse,groups,subject]]){
    for(const [key,button] of buttons){
      button.setAttribute("aria-pressed",String(key===choice));
      button.lastChild.textContent=String(counts.get(key)||0);
    }
  }
  const stats=[["科目",data.subjects.length],["资料",data.total],
    ["历年卷",data.sources.filter(r=>r.kind==="paper").length],["已索引页 / 段",data.sources.reduce((n,r)=>n+r.text_pages,0)]];
  el("stats").replaceChildren(...stats.map(([k,v])=>make("div","count",make("strong","",String(v)),make("span","",k))));
  const populated=!!data.total;
  el("workspace").classList.toggle("populated",populated);
  show("jump",populated);
  overview();
}
async function switchFilter(scope){
  if(!data.sources)return;
  // Clearing a search/filter must not erase a typed or Agent-prefilled course.
  if(scope==="filter"&&el("filter").value&&!busy&&!selected.length)el("course").value=el("filter").value;
  navigation();await find();
}
function overview(){
  const active=el("course").value.trim()||el("filter").value;
  const sources=active?data.sources.filter(r=>r.subject===active):data.sources;
  const papers=sources.filter(r=>r.kind==="paper");
  const years=Array.from(new Set(papers.map(r=>r.year).filter(Boolean))).sort((a,b)=>b-a);
  const unknown=papers.filter(r=>!r.year).length;
  const missing=sources.reduce((n,r)=>n+r.page_count-r.text_pages,0);
  const summary=[years.length?"历年卷："+years.slice(0,9).join("、")+(years.length>9?" 等 "+years.length+" 年":""):"",
    unknown?unknown+" 份试卷未标年份":"",missing?missing+" 页 / 段待核对文字":""].filter(Boolean);
  const next=[["教材与考纲",["textbook","syllabus"],"确认考查范围"],["历年试卷",["paper"],"按年份整理"],["答案与课件",["solutions","slides"],"核对解题依据"]];
  const counts=next.map(([,kinds])=>sources.filter(r=>kinds.includes(r.kind)&&r.text_pages).length);
  set("coverage",active||data.subjects.length<=1?counts.filter(Boolean).length+" / 3 类已添加":"全部科目");
  set("focus-name",active||(sources.length?"按考点找回原文":"从一门课开始"));
  set("gaps",summary.join(" · ")||(sources.length?"检索教材与往年卷，回到所学的那一页。":"先加一份教材，再用历年卷定位考点。"));
  const key=counts.join(",")+"-"+busy;
  if(el("steps").dataset.rows===key)return;
  el("steps").dataset.rows=key;
  el("steps").replaceChildren(...next.map(([label,kinds,tip],i)=>{
    const n=counts[i];
    const go=make("button",n?"step done":"step",make("em","",n?icon("check",17):String(i+1)),
      make("span","",make("b","",label),make("span","",n?"已索引 "+n+" 份":tip)));
    go.title="添加"+label;
    go.firstChild.setAttribute("aria-hidden","true");
    go.prepend(make("span","visually-hidden","添加："));
    go.disabled=busy;
    go.onclick=()=>{
      if(busy)return;
      if(selected.length){
        set("import-status","请先处理已选择的资料，再切换添加类型。");
        jump("save");return;
      }
      const target=el("course").value.trim()||el("filter").value;
      if(!target){jump("course");set("import-status","先填科目，再选择"+label+"。");return;}
      el("course").value=target;
      el("year").value="";
      el("type").value=kinds.length===1?kinds[0]:"auto";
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
  subjects(names);navigation();
  await find();
}
function item(row){
  const meta=make("div","meta",make("span","pill",labels[row.kind]),make("span","",row.subject),
    make("span","",row.year?String(row.year):row.format.toUpperCase()));
  const position=row.page?"第 "+row.page+" "+unit(row)+(row.possible_question?" · 疑似第 "+row.possible_question+" 题":""):
    row.text_pages+" / "+row.page_count+" "+unit(row)+"有文字";
  meta.append(make("span",!row.text_pages?"warn":"",position));
  if(!row.text_pages)meta.append(make("span","warn","待补文字"));
  const expiry=row.allow_until??(row.page?data.sources.find(s=>s.source_id===row.source_id)?.allow_until:0);
  if(expiry>Date.now()){
    const badge=make("span","warn","已开摘录");
    badge.dataset.expires=String(expiry);
    meta.append(badge);
  }
  const phrase=row.page?el("query").value.trim():"";
  const open=make("button","",row.page?"查看原文":"查看");
  open.setAttribute("aria-label",open.textContent+"："+row.title+(row.page?"，"+position:""));
  open.onclick=guard(()=>view(row.source_id,row.page||1,phrase));
  return make("article","item",make("span","file-icon "+row.kind,icon(row.kind)),make("div","",make("h3","",row.title),meta),open);
}
async function find(append=false){
  if(!data.sources||!secret)return;
  const ticket=++queryTicket;
  const {subject,kind,rows}=context();
  const query=el("query").value.trim();
  if(query.length>100)throw new Problem("请用不超过 100 字的关键词。");
  const list=el("items");
  let results=rows,matches=[];
  if(query){
    const found=await api("search",{query,...subject?{subject}:{},...kind?{kind}:{},limit:12,offset:append?more:0});
    if(ticket!==queryTicket)return;
    matches=found.matches;
    more=found.next_offset;
    const visible=new Set(matches.map(x=>x.source_id));
    results=append?[]:rows.filter(r=>!visible.has(r.source_id)&&r.title.toLowerCase().includes(query.toLowerCase()));
  }else more=null;
  if(!append)list.replaceChildren();
  list.append(...matches.map(item),...results.map(item));
  set("list-title",query?"搜索结果":kind?kindNames[kind]:"我的资料");
  set("matches",list.childElementCount+(query?" 条匹配":" 份"));
  show("clear",!!(query||subject||kind));
  if(!list.childElementCount){
    const noFilter=!query&&!kind&&!subject;
    const title=!data.total&&noFilter?"还没有资料":query?"没找到匹配资料":"还没有这类资料";
    const tip=query?"试试更短的关键词，或查看扫描页是否已补文字。":
      noFilter?"导入后，可让 DSH 按考点查年份、题号和页码。":"可以添加资料，也可以清除筛选查看全部。";
    list.append(make("div","blank",make("span","file-icon",icon(query?"search":"textbook",24)),make("h3","",title),make("p","",tip)));
  }
  show("more",more!==null);
  if(!append)play(list,"results",[{opacity:.45,translate:"0 7px"},{opacity:1,translate:"0 0"}],220);
}
function rights(){
  const yes=(current.allow_until||0)>Date.now();
  el("access").classList.toggle("open",yes);
  set("access",yes?"已开启至 "+new Date(current.allow_until).toLocaleTimeString()+"，当前 DSH 模型可分段读取这份资料。":
    "默认只给模型目录与匹配位置。开启后，同一插件进程中的 DSH 会话可在 15 分钟内分段读取整份资料。");
  set("grant",yes?"立即关闭摘录":"允许本轮模型摘录 15 分钟");
}
function editing(yes){
  show("edit-fields",yes);
  show("reading",!yes);
  show("edit",!yes);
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
el("cancel-edit").onclick=()=>{editing(false);set("reader-status","");el("edit").focus();};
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
  el("kind-filter").value=el("filter").value=el("query").value="";
  await reload();
  if(!reader.open||current.source_id!==row.source_id)return;
  await view(row.source_id,pos);
  set("reader-status","已保存，原文件未移动。");
  el("reader-status").classList.add("success");
  el("edit").focus();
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
  if(!reader.open){reader.showModal();reader.scrollTop=0;}
  else play(box,"page",[{opacity:.35,translate:"0 5px"},{opacity:1,translate:"0 0"}],220);
  box.tabIndex=box.scrollHeight>box.clientHeight?0:-1;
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
function searchNow(){
  clearTimeout(searchTimer);
  return find();
}
el("go").onclick=guard(async()=>{
  await searchNow();
  if(el("items").getBoundingClientRect().top>innerHeight-90)jump("list-title");
});
el("more").onclick=guard(()=>find(true));
el("query").onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==="Enter")el("go").click();
  if(e.key==="Escape"&&el("query").value){e.preventDefault();el("query").value="";guard(searchNow)();}
};
el("query").oninput=e=>{
  ++queryTicket;clearTimeout(searchTimer);show("more",false);
  if(!e.isComposing)searchTimer=setTimeout(guard(searchNow),el("query").value?190:0);
};
el("query").oncompositionend=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(guard(searchNow),190);};
for(const id of ["filter","kind-filter"])el(id).onchange=guard(()=>switchFilter(id));
el("clear").onclick=guard(async()=>{
  el("kind-filter").value=el("filter").value=el("query").value="";
  await switchFilter("filter");
  el("list-title").focus({preventScroll:true});
});
el("close").onclick=()=>reader.close();
reader.onclose=()=>{
  ++pageTicket;set("text","");el("supplement").value="";
  if(!document.activeElement||document.activeElement===document.body)el("list-title").focus({preventScroll:true});
};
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
  if(yes&&!await ask("允许模型摘录 15 分钟？","同一插件进程下的 DSH 会话和模型可以分段读取「"+row.title+"」的全部文字。请确认资料可以分享。已提供的文字无法撤回。","允许摘录"))return;
  if(!reader.open||current!==row)return;
  const result=await api("consent",{source_id:row.source_id,yes,expected:row});
  row.allow_until=result.until;
  if(reader.open&&current===row)rights();
  await find();
});
el("remove").onclick=guard(async()=>{
  const row=current;
  if(!await ask("移除本机索引？","将删除「"+row.title+"」的本机文字与索引。此操作无法恢复，不会删除原文件。","移除索引",true))return;
  if(!reader.open||current!==row)return;
  await api("remove",{source_id:row.source_id,confirm:true,expected:row});
  if(reader.open&&current===row)reader.close();
  await reload();
});
el("end").onclick=guard(async()=>{
  if(busy||!secret)return;
  if(selected.length&&!await ask("结束本次使用？","尚有 "+selected.length+" 份资料未导入。结束后清空待导入列表，并收回本轮摘录权限。","结束本次使用"))return;
  await api("close");
  secret="";clearTimeout(searchTimer);clearInterval(expiryCheck);++queryTicket;++pageTicket;
  document.body.classList.add("finished");
  el("query").value="";
  for(const id of ["workspace","navigation","stats","reader"])el(id).replaceChildren();
  byType.clear();byCourse.clear();data={};selected=[];current=null;
  show("workspace",false);show("stopped",true);el("stopped-title").focus();
});
const expiryCheck=setInterval(()=>{
  if(reader.open)rights();
  for(const badge of document.querySelectorAll("[data-expires]"))
    if(Number(badge.dataset.expires)<=Date.now())badge.remove();
},5000);
await guard(async()=>{
  const init=await api("start");
  secret=init.key;
  el("course").value=init.prefill.subject||"";
  el("year").value=init.prefill.year||"";
  el("type").value=init.prefill.kind||"auto";
  await reload();
  for(const id of ["workspace","navigation","search-bar"])el(id).inert=false;
  el("end").disabled=false;
  el("workspace").setAttribute("aria-busy","false");
})();
if(el("workspace").inert){
  for(const id of ["workspace","navigation","search-bar","end","skip"])show(id,false);
}
