// Run against local services after deployment. Set TEST_IPFS=1 for a real upload/retrieval.
const assert=require("node:assert/strict");
const base="http://127.0.0.1:5000/api";
async function request(path,token,method="GET",body,expected=200){
 const r=await fetch(base+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body!==undefined?{"Content-Type":"application/json"}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const data=await r.json();assert.equal(r.status,expected,path+" "+JSON.stringify(data));return data;
}
const login=async role=>(await request("/login",null,"POST",{email:role+"@demo.test",password:"Demo@12345"})).token;
(async()=>{
 const health=await request("/health");assert.equal(health.ai,"ok");assert.equal(health.chain,"ok");console.log("PASS: API, ML and live Hardhat health");
 const borrower=await login("borrower"),lender=await login("lender"),admin=await login("admin"),auditor=await login("auditor");
 assert((await request("/identity",borrower)).verified);assert((await request("/users",admin)).length>=4);await request("/users",borrower,"GET",undefined,403);console.log("PASS: Ed25519 verified identity and role isolation");
 const user2=(await request("/register",null,"POST",{name:"Synthetic Test Borrower",email:"test-"+Date.now()+"@demo.test",password:"Demo@12345"},201)).token;
 const input={productId:"starter",monthly_income:65000,monthly_debt:8000,missed_payments:0,amount:50000,tenure_months:12};
 const low=await request("/loans",borrower,"POST",input,201);
 const high=await request("/loans",borrower,"POST",{...input,monthly_income:18000,monthly_debt:13500,missed_payments:6,amount:90000,tenure_months:6},201);
 assert(low.risk.risk_score<high.risk.risk_score);console.log("PASS: actual ML outputs distinguish synthetic input scenarios",low.risk.risk_score,high.risk.risk_score);
 const id="/loans/"+low.id,otherId="/loans/"+high.id;
 await request(id,user2,"GET",undefined,403);
 await request(id+"/decision",borrower,"POST",{approved:true,reason:"Unauthorized test"},403);
 assert((await request(id+"/invalid",lender,"POST",{})).passed);
 assert((await request(id+"/verify",auditor)).verified);
 assert(!(await request(id+"/verify?tamper=1",auditor)).verified);
 assert((await request(id+"/verify",auditor)).verified);
 console.log("PASS: loan ownership, EVM invalid action and live audit tamper detection");
 await request(otherId+"/decision",lender,"POST",{approved:false,reason:"High synthetic risk"});
 assert((await request(otherId+"/verify",auditor)).verified);
 await request(id+"/decision",lender,"POST",{approved:true,reason:"Low synthetic risk"});
 await request(id+"/disburse",lender,"POST",{},409);
 console.log("PASS: lender approval/rejection and premature disbursement blocked");
 if(process.env.TEST_IPFS==="1"){
  const withDoc=await request(id+"/document",lender,"POST",{});assert(withDoc.document.cid);assert((await request(id+"/document",borrower)).verified);
  await request(id+"/disburse",lender,"POST",{});assert((await request(id+"/invalid",borrower,"POST",{})).passed);
  await request(id+"/repay",borrower,"POST",{amount:50001},409);await request(id+"/repay",borrower,"POST",{amount:15000});
  const repaid=await request(id+"/repay",borrower,"POST",{amount:35000});assert.equal(repaid.status,"Repaid");assert.equal(repaid.paid,50000);assert((await request(id+"/verify",auditor)).verified);
  console.log("PASS: configured IPFS adapter upload/retrieval, disbursement, invalid repayment, partial/full repayment and verified final audit");
 }else console.log("SKIP: live IPFS + API repayment path (configure IPFS and set TEST_IPFS=1). Contract suite tests full lifecycle independently.");
})().catch(e=>{console.error(e);process.exitCode=1});
