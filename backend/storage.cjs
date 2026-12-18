const {createHash}=require("node:crypto");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const provider=()=>process.env.IPFS_PROVIDER||"pinata";
const base=key=>(process.env[key]||"").replace(/\/$/,"");
function fail(message,status=503){return Object.assign(new Error(message),{status})}
function cidCheck(cid){if(typeof cid!=="string"||!/^([a-zA-Z0-9]{30,120})$/.test(cid))throw fail("Invalid CID returned by IPFS");return cid}
async function uploadAgreement(bytes,filename){
 const mode=provider(),form=new FormData();
 form.append("file",new Blob([bytes],{type:"application/json"}),filename);
 let response,cid;
 if(mode==="pinata"){
  if(!process.env.PINATA_JWT)throw fail("Add PINATA_JWT in backend/.env, or configure a local Kubo IPFS node.");
  form.append("network","public");form.append("name",filename);form.append("cid_version","v1");
  response=await fetch("https://uploads.pinata.cloud/v3/files",{method:"POST",headers:{Authorization:"Bearer "+process.env.PINATA_JWT},body:form,signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw fail("Pinata upload failed (HTTP "+response.status+"). Check JWT and permissions.");
  cid=(await response.json()).data?.cid;
 }else if(mode==="kubo"){
  response=await fetch((base("KUBO_RPC")||"http://127.0.0.1:5001")+"/api/v0/add?pin=true&cid-version=1",{method:"POST",body:form,signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw fail("Kubo upload failed (HTTP "+response.status+").");
  cid=JSON.parse((await response.text()).trim().split("\n").pop()).Hash;
 }else throw fail("Unknown IPFS_PROVIDER. Use pinata or kubo.");
 return {cid:cidCheck(cid),sha256:hash(bytes),provider:mode,filename};
}
async function retrieveAgreement(doc){
 const cid=cidCheck(doc.cid);
 const response=doc.provider==="kubo"
   ? await fetch((base("KUBO_RPC")||"http://127.0.0.1:5001")+"/api/v0/cat?arg="+encodeURIComponent(cid),{method:"POST",signal:AbortSignal.timeout(25000)})
   : await fetch((base("PINATA_GATEWAY")||"https://gateway.pinata.cloud")+"/ipfs/"+encodeURIComponent(cid),{signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw fail("IPFS retrieval failed (HTTP "+response.status+"). Try again.");
 const bytes=Buffer.from(await response.arrayBuffer());
 if(hash(bytes)!==doc.sha256)throw fail("IPFS agreement content does not match its recorded SHA-256.",409);
 return bytes;
}
module.exports={uploadAgreement,retrieveAgreement,provider,hash};
