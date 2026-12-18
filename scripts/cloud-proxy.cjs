"use strict";
const express = require("express");
const http = require("node:http");
const path = require("node:path");
const crypto = require("node:crypto");
const app = express();
const password = process.env.DEMO_ACCESS_PASSWORD || "";
if (password.length < 12) throw new Error("DEMO_ACCESS_PASSWORD must be configured (12+ characters)");
const port = Number(process.env.PORT || 10000);
const token = crypto.randomBytes(32).toString("hex");
const cookieName = "finchain_demo_gate";
const secure = process.env.RENDER === "true" || process.env.DEMO_SECURE_COOKIE === "1";
const digest = (s) => crypto.createHash("sha256").update(s).digest();
const equal = (a,b) => crypto.timingSafeEqual(digest(String(a||"")),digest(String(b||"")));
const validCookie = (req) => {
  const cookies = (req.headers.cookie || "").split(";").map(s=>s.trim());
  return cookies.some(s => s.startsWith(cookieName+"=") && equal(s.slice(cookieName.length+1),token));
};
app.disable("x-powered-by");
app.use((req,res,next)=>{res.set("X-Robots-Tag","noindex, nofollow");next()});
app.get("/healthz",async(req,res)=>{
  try {
    const status=await fetch("http://127.0.0.1:5000/api/health",{signal:AbortSignal.timeout(5000)});
    const body=await status.json();
    if (!status.ok||body.api!=="ok"||body.ai!=="ok"||body.chain!=="ok") return res.status(503).json({ready:false});
    res.json({ready:true});
  }catch{res.status(503).json({ready:false})}
});
const accessPage=(error="")=>`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FinChain Forge – Demo access</title><style>body{font-family:system-ui;margin:0;background:#0b1323;color:#e9f1fc;min-height:100vh;display:grid;place-items:center}main{box-sizing:border-box;width:min(92vw,460px);padding:32px;border:1px solid #29415d;border-radius:16px;background:#14243a}h1{color:#48e0ba}input,button{box-sizing:border-box;width:100%;padding:14px;border-radius:8px;margin-top:12px;font:inherit}input{color:#fff;background:#0b1323;border:1px solid #52708d}button{background:#48e0ba;color:#08251c;font-weight:700;border:none}p{line-height:1.5}</style><main><h1>FinChain Forge</h1><p>Private hackathon demonstration. Use synthetic records only.</p><form method="POST" action="/_demo-access"><label>Demo access password<input name="password" type="password" required autocomplete="current-password"></label><button>Open demo</button></form><p role="alert">${error}</p></main></html>`;
let windowStart=0,attempts=0;
app.post("/_demo-access",express.urlencoded({extended:false,limit:"2kb"}),(req,res)=>{
  const now=Date.now();
  if(now-windowStart>60000){windowStart=now;attempts=0}
  if (++attempts>15) return res.status(429).send(accessPage("Too many attempts. Try again in one minute."));
  if (!equal(req.body.password,password)) return res.status(401).send(accessPage("Incorrect demo access password."));
  res.set("Set-Cookie",cookieName+"="+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800"+(secure?"; Secure":""));
  res.redirect(303,"/");
});
app.use((req,res,next)=>{
  if(validCookie(req)) return next();
  res.set("Cache-Control","no-store");
  if(req.path.startsWith("/api")) return res.status(401).json({error:"Demo access password required."});
  res.status(401).send(accessPage());
});
app.use((req,res,next)=>{
  if(!req.url.startsWith("/api/")&&req.url!=="/api") return next();
  const headers={...req.headers,host:"127.0.0.1:5000"};
  delete headers.connection;
  if(headers.cookie) headers.cookie=headers.cookie.split(";").filter(s=>!s.trim().startsWith(cookieName+"=")).join(";");
  const upstream=http.request({hostname:"127.0.0.1",port:5000,method:req.method,path:req.url,headers},(proxyRes)=>{
    res.writeHead(proxyRes.statusCode,proxyRes.headers);
    proxyRes.pipe(res);
  });
  upstream.on("error",()=>{if(!res.headersSent)res.status(503).json({error:"API service is starting or unavailable."});else res.end()});
  req.on("aborted",()=>upstream.destroy());
  req.pipe(upstream);
});
const dist=path.join(__dirname,"../frontend/dist");
app.use(express.static(dist));
app.get("*",(req,res)=>res.sendFile(path.join(dist,"index.html")));
app.listen(port,"0.0.0.0",()=>console.log("Password-gated demo gateway on port",port));
