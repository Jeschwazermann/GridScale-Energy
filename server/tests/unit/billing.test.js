import {expect,it,vi,afterEach} from "vitest";
import {createHmac} from "node:crypto";
import {signatureValid,verifyCharge,paystack,prices} from "../../services/payments.js";
import {reportSnapshot,reportHtml} from "../../services/report.js";
import {mail} from "../../services/fulfilment.js";
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("authenticates original webhook bytes with timestamp and rejects stale events",()=>{
  const raw=Buffer.from('{"event":"charge.success"}');
  const sig=createHmac("sha512","whsec_test").update("123.").update(raw).digest("hex");
  const headers={"paystack-signature":"t=123,v1=whk_id:"+sig};
  const env={PAYSTACK_WEBHOOK_SECRET:"whsec_test"};
  expect(signatureValid(raw,headers,env,123000)).toBe(true);
  expect(signatureValid(raw,headers,env,500000)).toBe(false);
  expect(signatureValid(Buffer.from("x"),headers,env,123000)).toBe(false);
});
it("binds verified recurring charges to plan, currency, amount and customer",()=>{
  const order={reference:"one",amount:prices.solo,product:"solo",email:"a@example.org",customer_code:"CUS_A",plan_code:"PLN_A"};
  const tx={reference:"renew",customer:{email:order.email,customer_code:"CUS_A"},amount:300000,paid_at:"2026-10-01",status:"success",plan_object:{plan_code:"PLN_A"},currency:"NGN"};
  expect(()=>verifyCharge(order,tx,"renew")).not.toThrow();
  for(const change of [{amount:1},{status:"failed"},{currency:"USD"},{plan_object:{}},{customer:{...tx.customer,customer_code:"X"}}])
    expect(()=>verifyCharge(order,{...tx,...change},"renew")).toThrow();
  expect(()=>verifyCharge({...order,product:"report"},tx,"renew")).toThrow();
});
it("uses isolated provider requests for test checkout and email delivery",async()=>{
  vi.stubEnv("PAYSTACK_SECRET_KEY","sk_test_example");
  vi.stubEnv("RESEND_API_KEY","test");
  const send=vi.fn().mockResolvedValue({ok:true,json:async()=>({status:true,data:{authorization_url:"test"}})});
  vi.stubGlobal("fetch",send);
  expect(await paystack("transaction/initialize",{amount:prices.report})).toEqual({authorization_url:"test"});
  await mail("buyer@example.org","Example","Test","unique-key");
  expect(send.mock.calls[1][1].headers["Idempotency-Key"]).toBe("unique-key");
});
it("recalculates the guest snapshot and escapes appliance names",()=>{
  const snap=reportSnapshot({appliances:[{name:"<b>Fan</b>",power:60,units:2,hours:8}],gridHours:24,gridTariff:100,capex:2000000,lifespan:25,result:{energy:{dailyKWh:100}}});
  expect(snap.result.energy.dailyKWh).toBeCloseTo(.96);
  expect(reportHtml(snap)).toContain("&lt;b&gt;Fan");
  expect(reportHtml(snap)).not.toMatch(/undefined|NaN/);
});
