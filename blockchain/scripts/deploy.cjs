const hre=require("hardhat");
const fs=require("node:fs");
const path=require("node:path");
async function main(){
 const factory=await hre.ethers.getContractFactory("SmartLending");
 const contract=await factory.deploy(); await contract.waitForDeployment();
 const receipt=await contract.deploymentTransaction().wait();
 const artifact=await hre.artifacts.readArtifact("SmartLending");
 const data={address:await contract.getAddress(),abi:artifact.abi,chainId:Number((await hre.ethers.provider.getNetwork()).chainId),deploymentBlock:receipt.blockNumber,deploymentTx:receipt.hash};
 fs.writeFileSync(path.join(__dirname,"..","deployment.json"),JSON.stringify(data,null,2));
 console.log("SmartLending deployed:",data.address,"transaction:",receipt.hash);
}
main().catch(e=>{console.error(e);process.exitCode=1});
