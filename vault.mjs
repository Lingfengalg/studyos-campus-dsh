// Persist *only* an explicitly renewable grant and only through an OS vault.
// Different DSH profiles get independent slots; no credentials in YAML, arguments or logs.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, rmdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const slot = createHash("sha256").update("studyos-campus-v1:"+ (process.env.STUDYOS_DSH_PROFILE || "standalone"))
  .digest("hex").slice(0,32);
export const folder = join(homedir(), ".studyos-campus", slot);
const file = join(folder, "session.protected");
const lock = join(folder, "refresh.lock");
const persist = process.platform === "win32";
let session, sealedCopy, decrypted;
const action = {
  seal: "$v=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd());[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($v,$null,'CurrentUser')))",
  open: "$v=[Convert]::FromBase64String([Console]::In.ReadToEnd());[Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($v,$null,'CurrentUser')))"
};
function protect(mode, input) {
  const exe = join(process.env.SystemRoot || "C:\\Windows","System32","WindowsPowerShell","v1.0","powershell.exe");
  const r = spawnSync(exe,["-NoProfile","-NonInteractive","-Command",
    "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+action[mode]],{
    input, encoding:"utf8", windowsHide:true, timeout:6000, maxBuffer:32768,
    stdio:["pipe","pipe","ignore"]
  });
  if(r.status !== 0 || !r.stdout) throw new Error("vault unavailable");
  return r.stdout;
}

export async function readSession() {
  if(!persist || session && !session.refresh_token)return session;
  try {
    const v=await stat(file);
    if(!v.isFile() || v.size>32768)throw new Error("invalid credential format");
    const ciphertext=await readFile(file,"utf8");
    // Check disk on every call to notice rotation/revocation, but avoid
    // launching PowerShell for a second read of identical sealed bytes.
    if(ciphertext===sealedCopy && decrypted)return decrypted;
    const raw=JSON.parse(protect("open",ciphertext));
    if(raw.slot!==slot || !/^cmp_[A-Za-z0-9_-]{43}$/.test(raw.client_id) ||
       ![raw.refresh_token, raw.access_token].every(t=>/^[A-Za-z0-9_-]{43}$/.test(t)) ||
       !Number.isSafeInteger(raw.expires))throw new Error("wrong slot");
    sealedCopy=ciphertext;
    decrypted=raw;
    return raw;
  } catch(e) {
    sealedCopy=decrypted=undefined;
    if(e.code==="ENOENT")return undefined;
    throw new Error("vault unavailable");
  }
}

export async function saveSession(value) {
  session=sealedCopy=decrypted=undefined;
  if(persist && value?.refresh_token) {
    const tmp=join(folder,randomUUID()+".new");
    const sealed=protect("seal",JSON.stringify({...value,slot}));
    try {
      await writeFile(tmp,sealed,{flag:"wx",mode:0o600});
      await rename(tmp,file);
    } finally {await rm(tmp,{force:true});}
    return true;
  }
  if(persist)await rm(file,{force:true});
  session=value;
  return false;
}

export async function serialized(work) {
  if(!persist)return work();
  await mkdir(folder,{recursive:true,mode:0o700});
  // Rotating the same refresh token twice would revoke the grant. Serialize
  // the short read/refresh/store section across parallel DSH processes.
  for(let i=0; ;i++) {
    try {await mkdir(lock); break;}
    catch(e) {
      if(e.code!=="EEXIST" || i>=140)throw new Error("busy");
      const previous=await stat(lock).catch(()=>null);
      if(previous && Date.now()-previous.mtimeMs>90000) {
        const stale=join(folder,"expired-"+randomUUID());
        try {await rename(lock,stale);await rmdir(stale);} catch { /* another owner won */ }
      }
      await delay(180);
    }
  }
  try {return await work();}
  finally {await rmdir(lock);}
}
