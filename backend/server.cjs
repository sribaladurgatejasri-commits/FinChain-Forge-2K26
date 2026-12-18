const express=require("express"),cors=require("cors"),jwt=require("jsonwebtoken"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path");
const {ethers}=require("ethers");
require("dotenv").config({path:path.join(__dirname,".env")});
const storage=require("./storage.cjs");
const DATA=path.join(__dirname,"data");
fs.mkdirSync(DATA,{recursive:true});
const read=(name)=>JSON.parse(fs.readFileSync(path.join(DATA,name),"utf8"));
function write(name,value){const target=path.join(DATA,name),tmp=target+".tmp";fs.writeFileSync(tmp,JSON.stringify(value,null,2),{mode:0o600});fs.renameSync(tmp,target)}
const exists=name=>fs.existsSync(path.join(DATA,name));
const uid=()=>crypto.randomUUID(), now=()=>new Date().toISOString();
function canonical(x){
 if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
 if(x&&typeof x==="object")return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
 return JSON.stringify(x);
}
const digest=x=>ethers.keccak256(ethers.toUtf8Bytes(canonical(x)));
const idHash=id=>ethers.id(id);
const fail=(status,message)=>Object.assign(new Error(message),{status});
function assert(condition,status,message){if(!condition)throw fail(status,message)}
let keys;
if(exists("keys.json"))keys=read("keys.json");
else{const pair=crypto.generateKeyPairSync("ed25519");keys={jwt:crypto.randomBytes(48).toString("hex"),private:pair.privateKey.export({format:"pem",type:"pkcs8"}),public:pair.publicKey.export({format:"pem",type:"spki"})};write("keys.json",keys)}
const passwordHash=(password,salt)=>crypto.scryptSync(password,salt,64).toString("hex");
function makeUser(name,email,role,password){
 const id=uid(),salt=crypto.randomBytes(16).toString("hex"),claims={subject:id,role,issuer:"FinChain Forge Demo Authority",issuedAt:now(),purpose:"synthetic identity proof"};
 return {id,name,email,role,salt,passwordHash:passwordHash(password,salt),credential:{claims,signature:crypto.sign(null,Buffer.from(canonical(claims)),keys.private).toString("base64")}};
}
const verifyCredential=user=>{try{return user.credential.claims.subject===user.id&&user.credential.claims.role===user.role&&crypto.verify(null,Buffer.from(canonical(user.credential.claims)),keys.public,Buffer.from(user.credential.signature,"base64"))}catch{return false}};
const safe=user=>({id:user.id,name:user.name,email:user.email,role:user.role,verified:verifyCredential(user)});
if(!exists("store.json"))write("store.json",{users:[["Demo Borrower","borrower"],["Demo Lender","lender"],["Demo Admin","admin"],["Demo Auditor","auditor"]].map(([name,role])=>makeUser(name,role+"@demo.test",role,"Demo@12345")),loans:[],products:[{id:"starter",name:"Starter loan",maxAmount:100000,description:"Synthetic personal expense"},{id:"enterprise",name:"Micro-enterprise",maxAmount:600000,description:"Synthetic business expense"}]});
let db=read("store.json");
let queue=Promise.resolve();
const mutate=fn=>{const run=queue.then(fn);queue=run.catch(()=>{});return run};
const save=()=>write("store.json",db);
const app=express();
app.disable("x-powered-by");
app.use(cors({origin:[process.env.FRONTEND_ORIGIN||"http://localhost:5173","http://127.0.0.1:5173"]}));
app.use(express.json({limit:"100kb"}));
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const auth=(req,res,next)=>{try{const token=(req.headers.authorization||"").replace(/^Bearer /,"");const {sub}=jwt.verify(token,keys.jwt,{algorithms:["HS256"],issuer:"finchain-demo"});req.user=db.users.find(u=>u.id===sub);assert(req.user&&verifyCredential(req.user),401,"Invalid demo identity");next()}catch{next(fail(401,"Please sign in with a verified demo account."))}};
const roles=(...allowed)=>(req,res,next)=>allowed.includes(req.user.role)?next():next(fail(403,"Your role cannot perform this action."));
const session=user=>({token:jwt.sign({sub:user.id},keys.jwt,{algorithm:"HS256",issuer:"finchain-demo",expiresIn:"8h"}),user:safe(user)});
const route=(method,url,...handlers)=>app[method]("/api"+url,...handlers);
route("post","/register",asyncRoute(async(req,res)=>{
 const {name,email,password}=req.body||{};
 assert(typeof name==="string"&&name.trim().length>=2&&name.length<=60,400,"Enter a synthetic display name (2–60 chars).");
 assert(typeof email==="string"&&/^[a-z0-9._-]+@demo\.test$/i.test(email)&&email.length<=100,400,"Use a fictional @demo.test email.");
 assert(typeof password==="string"&&password.length>=8&&password.length<=80,400,"Use a demo password of 8–80 characters.");
 const u=await mutate(()=>{assert(!db.users.some(u=>u.email===email.toLowerCase()),409,"Demo email already exists.");const u=makeUser(name.trim(),email.toLowerCase(),"borrower",password);db.users.push(u);save();return u});
 res.status(201).json(session(u));
}));
route("post","/login",asyncRoute(async(req,res)=>{
 const {email,password}=req.body||{};
 assert(typeof email==="string"&&typeof password==="string"&&password.length<=80,400,"Enter demo credentials.");
 const u=db.users.find(u=>u.email===email.toLowerCase());
 assert(u&&crypto.timingSafeEqual(Buffer.from(u.passwordHash,"hex"),Buffer.from(passwordHash(password,u.salt),"hex"))&&verifyCredential(u),401,"Incorrect demo credentials.");
 res.json(session(u));
}));
route("get","/me",auth,(req,res)=>res.json(safe(req.user)));
route("get","/identity",auth,(req,res)=>res.json({verified:verifyCredential(req.user),credential:req.user.credential,publicKey:keys.public,algorithm:"Ed25519"}));
route("get","/users",auth,roles("admin"),(req,res)=>res.json(db.users.map(safe)));
route("get","/products",auth,(req,res)=>res.json(db.products));
route("post","/products",auth,roles("admin"),asyncRoute(async(req,res)=>{
 const {name,maxAmount,description}=req.body||{};
 assert(typeof name==="string"&&name.trim()&&name.length<=50&&Number.isInteger(maxAmount)&&maxAmount>=1000&&maxAmount<=1000000&&typeof description==="string"&&description.length<=120,400,"Invalid demo loan product.");
 const p=await mutate(()=>{const p={id:uid(),name:name.trim(),maxAmount,description};db.products.push(p);save();return p});res.status(201).json(p)
}));
const aiUrl=process.env.AI_URL||"http://127.0.0.1:8000";
async function ai(endpoint,body){let response;try{response=await fetch(aiUrl+endpoint,{...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)})}catch{throw fail(503,"AI service offline. Start FastAPI on port 8000.")}assert(response.ok,502,"AI service returned an error.");return response.json()}
function deployment(){try{return JSON.parse(fs.readFileSync(path.join(__dirname,"../blockchain/deployment.json"),"utf8"))}catch{throw fail(503,"Run deploy.cmd after starting Hardhat.")}}
const rpc=new ethers.JsonRpcProvider(process.env.RPC_URL||"http://127.0.0.1:8545",31337,{staticNetwork:true,cacheTimeout:-1});
async function chain(){
 const d=deployment();
 try{
  assert(BigInt(await rpc.send("eth_chainId",[]))===31337n,503,"Only local Hardhat chain 31337 is allowed.");
  assert((await rpc.getCode(d.address))!=="0x",503,"Contract missing. Deploy on the running Hardhat node.");
  const receipt=await rpc.getTransactionReceipt(d.deploymentTx);assert(receipt&&receipt.status===1,503,"Deployment receipt not found.");
  const fingerprint=receipt.blockHash;
  if(db.chainFingerprint&&db.chainFingerprint!==fingerprint&&db.loans.length)throw fail(409,"Hardhat was reset. Stop services and run reset-demo.cmd, then redeploy.");
  const signer=await rpc.getSigner(0);return {contract:new ethers.Contract(d.address,d.abi,signer),d,fingerprint};
 }catch(e){if(e.status)throw e;throw fail(503,"Hardhat RPC unavailable. Start Hardhat and deploy.")}
}
const kindNames=["APPLICATION","RISK","DECISION","DOCUMENT","DISBURSEMENT","REPAYMENT"];
function ev(kind,payload){return {kind,payload:{...payload,recordedAt:now()}}}
async function record(loan,events,call){
 const {contract,fingerprint}=await chain();
 let receipt;
 try{receipt=await (await call(contract,...events.map(e=>digest(e.payload)))).wait();assert(receipt.status===1,409,"Smart contract transaction reverted.")}
 catch(e){if(e.status)throw e;throw fail(409,"Smart contract rejected the action: "+(e.revert?.name||e.reason||e.shortMessage||"transaction failed"))}
 const logs=receipt.logs.flatMap(log=>{try{const item=contract.interface.parseLog(log);return item?.name==="Audit"?[item]:[]}catch{return []}});
 assert(logs.length===events.length,500,"Unexpected audit event count.");
 events.forEach((e,i)=>{const log=logs[i];assert(log.args.loanId===idHash(loan.id)&&kindNames[Number(log.args.kind)]===e.kind&&log.args.digest===digest(e.payload),500,"Unexpected blockchain event.");loan.events.push({...e,digest:log.args.digest,ordinal:Number(log.args.ordinal),txHash:receipt.hash,blockNumber:receipt.blockNumber})});
 db.chainFingerprint=fingerprint;
}
function getLoan(req){const l=db.loans.find(l=>l.id===req.params.id);assert(l,404,"Loan not found.");assert(req.user.role!=="borrower"||l.borrowerId===req.user.id,403,"This loan belongs to another borrower.");return l}
function numeric(body,key,min,max){const val=body[key];assert(Number.isInteger(val)&&val>=min&&val<=max,400,key+" must be a whole number between "+min+" and "+max);return val}
route("get","/health",asyncRoute(async(req,res)=>{
 const [ml,bc,node]=await Promise.allSettled([ai("/health"),chain(),
   storage.provider()==="kubo" ? fetch((process.env.KUBO_RPC||"http://127.0.0.1:5001").replace(/\/$/,"")+"/api/v0/version",{method:"POST",signal:AbortSignal.timeout(2000)}).then(async r=>r.ok && !!(await r.json()).Version) : null
 ]);
 const status=storage.provider()==="kubo" ? (node.value?"ok":"offline") : (process.env.PINATA_JWT?"configured":"not configured");
 res.json({api:"ok",ai:ml.status==="fulfilled"?"ok":"offline",chain:bc.status==="fulfilled"?"ok":"offline",chainMessage:bc.status==="rejected"?bc.reason.message:null,contract:bc.status==="fulfilled"?bc.value.d.address:null,ipfs:{status,provider:storage.provider(),configured:storage.provider()==="kubo"||!!process.env.PINATA_JWT}});
}));
route("get","/model",auth,asyncRoute(async(req,res)=>res.json(await ai("/metrics"))));
route("get","/loans",auth,(req,res)=>res.json(db.loans.filter(l=>req.user.role!=="borrower"||l.borrowerId===req.user.id).slice().reverse()));
route("post","/loans",auth,roles("borrower"),asyncRoute(async(req,res)=>{
 const b=req.body||{},product=db.products.find(p=>p.id===b.productId);
 assert(product,400,"Select a valid loan product.");
 const input={monthly_income:numeric(b,"monthly_income",1000,1000000),monthly_debt:numeric(b,"monthly_debt",0,1000000),missed_payments:numeric(b,"missed_payments",0,24),amount:numeric(b,"amount",1000,product.maxAmount),tenure_months:numeric(b,"tenure_months",3,60)};
 const risk=await ai("/predict",input);
 const loan=await mutate(async()=>{
  const l={id:uid(),borrowerId:req.user.id,borrowerName:req.user.name,productId:product.id,input,risk,status:"Submitted",paid:0,createdAt:now(),events:[]};
  const events=[ev("APPLICATION",{loanId:l.id,borrowerId:l.borrowerId,productId:l.productId,input}),ev("RISK",{loanId:l.id,risk})];
  await record(l,events,(c,a,r)=>c.submit(idHash(l.id),idHash(l.borrowerId),input.amount,Math.round(risk.probability*10000),a,r));
  db.loans.push(l);save();return l;
 });res.status(201).json(loan);
}));
route("get","/loans/:id",auth,asyncRoute(async(req,res)=>res.json(getLoan(req))));
route("post","/loans/:id/decision",auth,roles("lender","admin"),asyncRoute(async(req,res)=>{
 const {approved,reason}=req.body||{};
 assert(typeof approved==="boolean"&&typeof reason==="string"&&reason.trim().length>=3&&reason.length<=300,400,"Enter an approval/rejection reason (3–300 characters).");
 const loan=await mutate(async()=>{const l=getLoan(req);assert(l.status==="Submitted",409,"Loan already decided.");const decision={approved,reason:reason.trim(),actorId:req.user.id};await record(l,[ev("DECISION",{loanId:l.id,decision})],(c,d)=>c.decide(idHash(l.id),approved,d));l.decision=decision;l.status=approved?"Approved":"Rejected";save();return l});
 res.json(loan);
}));
route("post","/loans/:id/document",auth,roles("lender","admin"),asyncRoute(async(req,res)=>{
 const loan=await mutate(async()=>{
  const l=getLoan(req);assert(l.status==="Approved"&&!l.document,409,"Only approved loans without an agreement can upload.");
  // No user-supplied file or identity information; a generated synthetic agreement only.
  const agreement={title:"FinChain Forge — SIMULATION ONLY",loanReference:l.id,principalDemoINR:l.input.amount,tenureMonths:l.input.tenure_months,interest:0,terms:"No real credit or money. Principal-only simulated repayments.",createdAt:now()};
  const doc=await storage.uploadAgreement(Buffer.from(JSON.stringify(agreement,null,2)),"agreement-"+l.id+".json");
  await record(l,[ev("DOCUMENT",{loanId:l.id,document:doc})],(c,d)=>c.document(idHash(l.id),"0x"+doc.sha256,d));l.document=doc;save();return l;
 });res.json(loan)
}));
route("get","/loans/:id/document",auth,asyncRoute(async(req,res)=>{
 const l=getLoan(req);assert(l.document,404,"No IPFS agreement recorded.");
 const bytes=await storage.retrieveAgreement(l.document);
 res.json({verified:true,cid:l.document.cid,sha256:l.document.sha256,content:bytes.toString("utf8")})
}));
route("post","/loans/:id/disburse",auth,roles("lender","admin"),asyncRoute(async(req,res)=>{
 const loan=await mutate(async()=>{const l=getLoan(req);assert(l.status==="Approved"&&l.document,409,"Approve the request and upload the agreement first.");await record(l,[ev("DISBURSEMENT",{loanId:l.id,amount:l.input.amount,actorId:req.user.id})],(c,d)=>c.disburse(idHash(l.id),d));l.status="Disbursed";save();return l});res.json(loan)
}));
route("post","/loans/:id/repay",auth,roles("borrower"),asyncRoute(async(req,res)=>{
 const amount=numeric(req.body||{},"amount",1,1000000);
 const loan=await mutate(async()=>{const l=getLoan(req);assert(l.status==="Disbursed",409,"A disbursed loan is required.");await record(l,[ev("REPAYMENT",{loanId:l.id,amount,actorId:req.user.id})],(c,d)=>c.repay(idHash(l.id),amount,d));l.paid+=amount;l.status=l.paid===l.input.amount?"Repaid":"Disbursed";save();return l});res.json(loan)
}));
route("post","/loans/:id/invalid",auth,roles("borrower","lender","admin"),asyncRoute(async(req,res)=>{
 const l=getLoan(req),{contract}=await chain();
 // Executes real EVM state checks without broadcasting or modifying any state.
 const condition=l.status==="Disbursed"?"overpayment":"invalid disbursement or zero repayment";
 try{if(l.status==="Disbursed")await contract.repay.staticCall(idHash(l.id),l.input.amount-l.paid+1,digest({test:true}));else await contract.repay.staticCall(idHash(l.id),0,digest({test:true}));}
 catch(e){return res.json({passed:true,condition,revert:e.revert?.name||e.reason||e.shortMessage||"EVM revert",mode:"eth_call (no transaction broadcast)"})}
 res.status(500).json({passed:false,error:"Expected EVM revert did not occur."})
}));
route("get","/loans/:id/verify",auth,asyncRoute(async(req,res)=>{
 const l=getLoan(req),{contract,d}=await chain();
 const history=structuredClone(l.events);
 if(req.query.tamper==="1"&&history.length){history[0].payload.input.amount+=1}
 const logs=await contract.queryFilter(contract.filters.Audit(idHash(l.id)),d.deploymentBlock,"latest");
 const rows=history.map((e,i)=>{const on=logs[i],computed=digest(e.payload);return {ordinal:e.ordinal,kind:e.kind,stored:e.digest,computed,onChain:on?.args.digest||null,valid:!!on&&computed===e.digest&&e.digest===on.args.digest&&e.ordinal===Number(on.args.ordinal)&&e.kind===kindNames[Number(on.args.kind)]&&e.txHash===on.transactionHash&&e.blockNumber===on.blockNumber}});
 const on=await contract.loans(idHash(l.id));
 const status=["None","Submitted","Approved","Rejected","Disbursed","Repaid"][Number(on.status)];
 const payload=(kind)=>l.events.find(e=>e.kind===kind)?.payload;
 const coherent=canonical(payload("APPLICATION")?.input)===canonical(l.input)&&payload("APPLICATION")?.borrowerId===l.borrowerId&&payload("APPLICATION")?.productId===l.productId&&canonical(payload("RISK")?.risk)===canonical(l.risk)&&canonical(payload("DECISION")?.decision)===canonical(l.decision)&&canonical(payload("DOCUMENT")?.document)===canonical(l.document);
 const stateValid=coherent&&status===l.status&&on.principal===BigInt(l.input.amount)&&on.paid===BigInt(l.paid)&&on.borrower===idHash(l.borrowerId)&&on.riskBps===BigInt(Math.round(l.risk.probability*10000))&&on.docHash===(l.document?"0x"+l.document.sha256:ethers.ZeroHash)&&Number(on.events)===history.length;
 res.json({verified:rows.length===logs.length&&rows.every(e=>e.valid)&&stateValid,stateValid,simulatedTamper:req.query.tamper==="1",onChainCount:logs.length,localCount:history.length,rows,contract:d.address,status,paid:Number(on.paid)});
}));
app.use((req,res)=>res.status(404).json({error:"API endpoint not found."}));
app.use((e,req,res,next)=>{if(!e.status)console.error(e.message);res.status(e.status||500).json({error:e.status?e.message:"Service request failed. Check server logs and configuration."})});
app.listen(Number(process.env.PORT||5000),"127.0.0.1",()=>console.log("FinChain API http://127.0.0.1:"+(process.env.PORT||5000)));
