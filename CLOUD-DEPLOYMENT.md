# Render demo deployment preparation

This branch packages the original committed FinChain prototype into a single Docker web service. It does **not** include unpushed local registration, face or OTP changes. Merge/cherry-pick the hosting files into the latest project only after all latest source code has been pushed, and re-test compatibility.

- Render exposes only the gateway (PORT, default 10000). Express, FastAPI and Hardhat RPC remain on loopback.
- The gateway requires a separate demo access password before it serves any frontend pages or API calls.
- Blueprint uses the free plan as a candidate; actual memory/runtime limits must be checked after deployment. Never choose a paid plan without approval.
- Set the generated DEMO_ACCESS_PASSWORD and an authorized PINATA_JWT in the Render environment. Do not save credentials in Git. Public IPFS may persist; upload only generated synthetic agreements.
- A single-instance ephemeral demo loses local JSON data and local chain state on restart or redeploy. Do not attach a persistent data volume without migrating to a durable chain and coordinated storage.
- If registration changes include SMTP, face validation, or uploaded documents, use a private authorized test inbox and fictional face/document fixtures. Do not expose real user data, OTPs, or uploaded documents in Git, IPFS or logs. Verify the new workflows before public use.
- Create the Render Blueprint from the latest compatible branch. Select the free plan. Provide the Pinata JWT through the hosting secret settings if the document flow is needed.
- Check the actual deploy logs and /healthz. Share only the generated hosting URL after validation. The access password should be shared only through a private channel.
