const assert=require("node:assert/strict");
const {ethers}=require("hardhat");
describe("SmartLending",()=>{
 let c,owner,other; const h=s=>ethers.id(s),id=h("loan"),b=h("borrower");
 beforeEach(async()=>{[owner,other]=await ethers.getSigners(); c=await ethers.deployContract("SmartLending");await c.waitForDeployment()});
 const submit=()=>c.submit(id,b,10000,3200,h("apply"),h("risk"));
 it("records application and risk, enforces lifecycle and closes after exact repayment",async()=>{
  let receipt=await (await submit()).wait(); assert.equal(receipt.logs.length,2);
  await assert.rejects(c.disburse(id,h("early")),/InvalidState/);
  await (await c.decide(id,true,h("approved"))).wait();
  await assert.rejects(c.disburse(id,h("missing")),/MissingDocument/);
  await (await c.document(id,h("agreement"),h("document"))).wait();
  await (await c.disburse(id,h("disburse"))).wait();
  await assert.rejects(c.disburse(id,h("double")),/InvalidState/);
  await assert.rejects(c.repay(id,10001,h("overpay")),/InvalidAmount/);
  await assert.rejects(c.repay(id,0,h("zero")),/InvalidAmount/);
  await (await c.repay(id,4000,h("first"))).wait();
  await (await c.repay(id,6000,h("last"))).wait();
  const l=await c.loans(id); assert.equal(l.paid,10000n); assert.equal(l.status,5n);assert.equal(l.events,7n);
  const logs=await c.queryFilter(c.filters.Audit(id));assert.equal(logs.length,7);assert.equal(logs[6].args.digest,h("last"));
 });
 it("rejects unauthorized actors, duplicate requests, and rejected loan disbursement",async()=>{
  await assert.rejects(c.connect(other).submit(id,b,10000,2000,h("a"),h("r")),/Unauthorized/);
  await submit(); await assert.rejects(submit(),/InvalidState/);
  await c.decide(id,false,h("reject"));await assert.rejects(c.disburse(id,h("d")),/InvalidState/);
 });
});
