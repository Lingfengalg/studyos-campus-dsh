// All parsers run in the local tab. Never evaluate embedded actions or HTML,
// resolve Office relationships, load remote resources, or send original files.
const MAX_CHARS=4_000_000;
const MAX_PAGES=3000;
function check(ok,msg){if(!ok)throw new Error(msg);}
const big="资料过大，请分章或分卷导入。";
function decode(bytes){
  if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder("utf-16le").decode(bytes);
  if(bytes[0]===0xfe&&bytes[1]===0xff)return new TextDecoder("utf-16be").decode(bytes);
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{return new TextDecoder("gb18030",{fatal:true}).decode(bytes);}
}
function splitText(text){
  const pages=[];
  for(let part of text.replace(/\r\n?/g,"\n").split("\f")){
    while(part.length>2600) {
      const edge=part.lastIndexOf("\n",2600);
      const index=edge>=800?edge+1:2600;
      pages.push(part.slice(0,index));
      part=part.slice(index);
    }
    if(part.trim())pages.push(part);
  }
  check(pages.length,"没有可读取的文字。");
  return pages;
}

async function pdf(bytes,progress){
  const api=await import("./vendor/pdf.min.mjs");
  api.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdf.worker.min.mjs",import.meta.url).href;
  const task=api.getDocument({data:bytes,disableFontFace:true,isEvalSupported:false,useSystemFonts:false,
    useWasm:false,enableXfa:false,useWorkerFetch:true,verbosity:0,cMapPacked:true,
    cMapUrl:new URL("./vendor/cmaps/",import.meta.url).href});
  try{
    const doc=await task.promise;
    check(doc.numPages>0&&doc.numPages<=MAX_PAGES,big);
    const pages=[];
    let used=0;
    for(let i=1;i<=doc.numPages;i++){
      progress(i,doc.numPages);
      const page=await doc.getPage(i);
      const data=await page.getTextContent();
      const text=data.items.map(t=>typeof t.str==="string"?t.str+(t.hasEOL?"\n":" "):"").join("")
        .replace(/\0/g,"").replace(/[ \t]+\n/g,"\n").trim();
      check((used+=text.length)<=MAX_CHARS&&text.length<=200_000,big);
      pages.push(text);
      page.cleanup();
    }
    return pages;
  }finally{await task.destroy();}
}

async function office(bytes,format){
  const {Unzip,UnzipInflate}=await import("./vendor/fflate.mjs");
  const files=new Map();
  let entries=0,size=0;
  const maximum=24*1024*1024;
  const unzip=new Unzip(file=>{
    check(++entries<=12000,big);
    const match=format==="pptx"?/^ppt\/slides\/slide([1-9]\d{0,3})\.xml$/.exec(file.name):
      /^word\/document\.xml$/.exec(file.name);
    if(!match)return;
    check(!files.has(file.name)&&files.size<MAX_PAGES&&(file.originalSize==null||file.originalSize<=maximum),big);
    const decoder=new TextDecoder("utf-8",{fatal:true});
    let xml="";
    file.ondata=(err,chunk,last)=>{
      if(err)throw err;
      check((size+=chunk.length)<=maximum,big);
      xml+=decoder.decode(chunk,{stream:!last});
      if(!last)return;
      check(!/<!DOCTYPE|<!ENTITY/i.test(xml),"文档含不支持的声明。");
      const doc=new DOMParser().parseFromString(xml,"application/xml");
      check(!doc.querySelector("parsererror"),"文档格式不正确。");
      const paragraphs=[...doc.getElementsByTagNameNS("*","p")];
      const text=paragraphs.map(p=>[...p.getElementsByTagNameNS("*","t")].map(node=>node.textContent).join("")).join("\n");
      files.set(file.name,{n:Number(match[1]||1),text});
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for(let i=0;i<bytes.length;i+=4096)unzip.push(bytes.subarray(i,i+4096),i+4096>=bytes.length);
  const parts=[...files.values()].sort((a,b)=>a.n-b.n);
  check(parts.length,"未找到可读取的文档，请另存为 PDF 或纯文本。");
  return format==="pptx"?parts.map(o=>o.text):splitText(parts[0].text);
}
export async function extract(file,progress){
  check(file.size>0&&file.size<=100*1024*1024,"请选取 100 MB 以内的非空资料。");
  const format=file.name.split(".").at(-1).toLowerCase();
  check(["pdf","txt","md","csv","tsv","pptx","docx"].includes(format),"不支持的文件。请另存为 PDF、纯文本或新版 Office 格式。");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const file_hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))]
    .map(x=>x.toString(16).padStart(2,"0")).join("");
  const pages=format==="pdf"?await pdf(bytes,progress):
    ["pptx","docx"].includes(format)?await office(bytes,format):splitText(decode(bytes));
  check(pages.length<=MAX_PAGES&&pages.every(p=>!p.includes("\0")&&p.length<=200000)&&
        pages.reduce((n,p)=>n+p.length,0)<=MAX_CHARS,big);
  return {file_hash,format,pages};
}
