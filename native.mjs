// Open a system browser as data, not a shell command. Callers only pass
// fixed Campus or our own 127.0.0.1 addresses, never model-supplied URLs.
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";

export function launch(url) {
  const win=process.platform==="win32";
  const bin=win?join(process.env.SystemRoot||"C:\\Windows","System32","rundll32.exe"):
    process.platform==="darwin"?"/usr/bin/open":"/usr/bin/xdg-open";
  const child=spawn(bin,win?["url.dll,FileProtocolHandler",url]:[url],{
    shell:false,stdio:"ignore",windowsHide:true,detached:true
  });
  child.unref();
  return once(child,"spawn");
}

export async function listen(options={}) {
  // Some Windows installations hand out ports below the native redirect
  // range for listen(0). Bind a private high port before registering it.
  for (let i=0;i<16;i++) {
    const server=createServer({requestTimeout:8000,headersTimeout:6000,maxHeaderSize:8192,...options});
    server.maxConnections=6;
    try {
      server.listen({host:"127.0.0.1",port:randomInt(49152,65536),exclusive:true});
      await once(server,"listening");
      return server;
    } catch (e) {
      server.close();
      if(!["EADDRINUSE","EACCES"].includes(e.code))throw e;
    }
  }
  throw new Error("loopback unavailable");
}
