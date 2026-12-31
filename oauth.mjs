import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { listen, launch } from "./native.mjs";
import { serialized, readSession, saveSession } from "./vault.mjs";

// This is a single-service plugin, not a generic proxy. No URL, command,
// browser arguments or bearer headers can be chosen by a tool caller.
const origin = "https://campus.840037.xyz";
export const resource = origin + "/mcp";
const path = "/studyos/dsh/callback";
const nonce = () => randomBytes(32).toString("base64url");
const clientName = "StudyOS Campus DSH";

async function post(endpoint,body,json=false) {
  const response=await fetch(origin+endpoint, {
    method:"POST",redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(14000),
    headers:{"content-type":json?"application/json":"application/x-www-form-urlencoded",accept:"application/json"},
    body:json?JSON.stringify(body):new URLSearchParams(body)
  });
  const out=await response.json();
  if(!response.ok) throw new Error(out.error==="invalid_grant"?"revoked":"not available");
  return out;
}

function parseToken(client_id,token) {
  const valid=v=>typeof v==="string" && /^[A-Za-z0-9_-]{43}$/.test(v);
  if(token.token_type!=="Bearer" || !valid(token.access_token) || !Number.isSafeInteger(token.expires_in) ||
    token.expires_in<1 || token.expires_in>86400 || (token.refresh_token && !valid(token.refresh_token)))
    throw new Error("invalid response");
  return {client_id,access_token:token.access_token,expires:Date.now()+token.expires_in*1000,
          refresh_token:token.scope?.split(" ").includes("offline_access") ? token.refresh_token : undefined};
}


// Two fixed, script-free receipts. Never interpolate a redirect, an account,
// a state value, a server message or any other request data into the page.
export function receipt(allowed){
  const css=`
    :root{color-scheme:light;--bg:#f7f7fb;--surface:#fff;--ink:#242338;--ink-soft:#4e4d63;--border:#e5e5ef;--accent-ink:#5b3dc5;--accent-soft:#efebff}
    @media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#151521;--surface:#1f1f30;--ink:#f2f0ff;--ink-soft:#cdcade;--border:#35354b;--accent-ink:#c3b5ff;--accent-soft:#372f55}}
    body{margin:0;min-height:100dvh;background:var(--bg);color:var(--ink);display:grid;place-items:center;font:15px/1.65 "Segoe UI Variable Text","Segoe UI","PingFang SC","Microsoft YaHei UI","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif}
    main{max-width:422px;padding:clamp(22px,5vw,38px);margin:16px;border-radius:18px;background:var(--surface);border:1px solid var(--border);box-shadow:0 2px 4px #27234504,0 1px 2px #27234503}
    header{display:flex;gap:10px;align-items:center;font-size:19px;font-weight:700;letter-spacing:-.035em}
    h1{margin:25px 0 9px;font-size:clamp(23px,4vw,28px);letter-spacing:-.04em;line-height:1.4}
    p{margin:0;color:var(--ink-soft)}
    aside{background:var(--accent-soft);color:var(--accent-ink);font-size:13px;margin-top:22px;padding:12px 14px;border-radius:12px}
    @media(prefers-reduced-motion:no-preference){main{animation:enter .32s cubic-bezier(.21,.73,.24,1)}@keyframes enter{from{opacity:.25;transform:translateY(13px)}}}
  `;
  const digest=createHash("sha256").update(css).digest("base64");
  const policy="default-src 'none'; style-src 'sha256-"+digest+"'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  const title=allowed?"已收到授权回调":"本次没有授权";
  const detail=allowed?"请关闭此页，回到 DSH 核对连接结果与可用工具。收到回调不代表已经连接成功。":
    "可以关闭此页，回到 DSH 继续使用本机资料库。以后需要同步学习进度时，再发起连接。";
  const mark="data:image/svg+xml;base64,"+readFileSync(new URL("./icon.svg",import.meta.url)).toString("base64");
  return {policy,html:`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${title} · StudyOS Campus</title><link rel="icon" href="${mark}"><style>${css}</style>
    </head><body><main><header><img alt="" width="36" height="36" src="${mark}">StudyOS Campus</header>
    <h1>${title}</h1><p>${detail}</p><aside>请勿复制或转发此页的地址。</aside></main></body></html>`};
}

export async function signIn() {
  const accepted=receipt(true),declined=receipt(false);
  const state=nonce(),verifier=nonce();
  const challenge=createHash("sha256").update(verifier,"ascii").digest("base64url");
  const server=await listen();
  let timer;
  try {
    const port=server.address().port;
    const host="127.0.0.1:"+port;
    const redirect_uri="http://"+host+path;
    const client=await post("/oauth/register", {
      client_name:clientName, application_type:"native", token_endpoint_auth_method:"none",
      redirect_uris:[redirect_uri], response_types:["code"], grant_types:["authorization_code","refresh_token"]
    },true);
    const {client_id}=client;
    if(!/^cmp_[A-Za-z0-9_-]{43}$/.test(client_id))throw new Error("invalid registration");
    const authorization=origin+"/oauth/authorize?"+new URLSearchParams({
      response_type:"code",client_id,redirect_uri,state,resource,
      code_challenge_method:"S256",code_challenge:challenge
    });
    const code=await new Promise((resolve,reject)=>{
      let used=false;
      timer=setTimeout(()=>reject(new Error("timeout")),180000);
      server.on("request",(req,res)=>{
        const reply=(status,text)=>{
          const page=status===200?(text===true?accepted:declined):null;
          res.writeHead(status,{"content-type":(page?"text/html":"text/plain")+"; charset=utf-8","cache-control":"no-store",
            "referrer-policy":"no-referrer","content-security-policy":page?.policy||"default-src 'none'",
            "x-frame-options":"DENY","x-content-type-options":"nosniff","connection":"close"});
          res.end(page?.html??text);
        };
        if(used||req.headers.host!==host||req.method!=="GET"||!req.url.startsWith(path+"?")||
           req.socket.remoteAddress!=="127.0.0.1")return reply(404,"Not found");
        const params=new URLSearchParams(req.url.slice(path.length+1));
        if([...params.keys()].some(k=>!["code","error","iss","state"].includes(k)||params.getAll(k).length!==1) ||
          params.get("iss")!==origin||params.get("state")!==state)return reply(400,"Invalid callback");
        if(params.has("error")){
          used=true; reply(200,false);reject(new Error("denied"));return;
        }
        if(!/^[A-Za-z0-9_-]{43}$/.test(params.get("code")||""))return reply(400,"Invalid callback");
        used=true;
        reply(200,true);
        resolve(params.get("code"));
      });
      launch(authorization).catch(()=>reject(new Error("no browser")));
    });
    const token=await post("/oauth/token", {
      client_id,redirect_uri,grant_type:"authorization_code",code,code_verifier:verifier,resource
    });
    const stored=await serialized(()=>saveSession(parseToken(client_id,token)));
    return {stored,scope:token.scope};
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
}

export async function authorization() {
  const read=await readSession();
  if(!read)return null;
  if(Date.now()+45000<read.expires)return read.access_token;
  return serialized(async()=>{
    const latest=await readSession();
    if(!latest)return null;
    if(Date.now()+45000<latest.expires)return latest.access_token;
    if(!latest.refresh_token){
      if(latest.expires>Date.now()+1000)return latest.access_token;
      await saveSession(null);return null;
    }
    // Consume once. A lost rotation response must not replay a spent secret.
    await saveSession(null);
    try {
      const token=await post("/oauth/token",{
        client_id:latest.client_id,grant_type:"refresh_token",refresh_token:latest.refresh_token,resource
      });
      const fresh=parseToken(latest.client_id,token);
      await saveSession(fresh);
      return fresh.access_token;
    } catch(e) {
      if(e.message==="revoked")return null;
      throw e;
    }
  });
}

export async function forgetRejected(previous) {
  return serialized(async()=>{
    const latest=await readSession();
    if(latest?.access_token===previous)await saveSession(null);
  });
}
