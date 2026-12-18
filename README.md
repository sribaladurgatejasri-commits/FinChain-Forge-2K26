# FinChain Forge 2K26

A 24-hour hackathon prototype: AI-powered blockchain-based smart lending and financial trust. It implements the five required technologies as a **local synthetic-only simulation**, not a real lending service.

## Quick start (Windows CMD)

Prerequisites: **Node.js 22 LTS**, npm, **Python 3.12** (with the Windows `py` launcher), VS Code (optional), internet for installing packages, and a Pinata public-upload JWT or local Kubo IPFS node. Node 24 also worked in the development environment. Don't use Python 3.14 for this pinned environment.

Extract the ZIP. Open Command Prompt in the extracted **FinChain-Forge** folder:

```cmd
node --version
npm --version
py -3.12 --version
setup.cmd
notepad backend\.env
```

Choose a document provider before starting the application:

### A. Pinata IPFS (recommended)

1. Open https://app.pinata.cloud and create an API key/JWT with public file upload permission.
2. Edit **backend\.env** (created by setup.cmd). Keep the JWT private; do not put it in frontend source or commit it to Git.

```dotenv
IPFS_PROVIDER=pinata
PINATA_JWT=YOUR_OWN_PINATA_JWT
PINATA_GATEWAY=https://gateway.pinata.cloud
```

You can substitute your own publicly accessible Pinata gateway if required. The API uses the documented v3 multipart upload endpoint with `network=public` and retrieves through the configured IPFS gateway. Only a server-generated, fictional agreement is uploaded; no identity documents, passwords or private data. Public IPFS data is public and a pin may persist after a local reset. Gateway propagation may take time; retry retrieval if necessary.

### B. Kubo IPFS (no Pinata credentials)

Install Docker Desktop or a local Kubo CLI. With Docker Desktop running:

```cmd
docker volume create finchain-ipfs-data
docker run -d --name finchain-ipfs -p 127.0.0.1:5001:5001 -v finchain-ipfs-data:/data/ipfs ipfs/kubo:latest
docker logs finchain-ipfs
```

Or using installed Kubo CLI (first-time initialization only):

```cmd
ipfs init
ipfs daemon
```

In backend\.env:

```dotenv
IPFS_PROVIDER=kubo
KUBO_RPC=http://127.0.0.1:5001
```

Never expose the Kubo RPC API to public networks. Do not create a fake CID or use local JSON storage as a substitute for decentralized document storage. If neither provider is configured, risk and blockchain approval work, but document upload and disbursement intentionally stop.

### Start all local services

```cmd
start-demo.cmd
```

Open http://localhost:5173 after the four service windows finish starting. Keep them open while demonstrating. If a command window reports a port already in use, stop the old instance. If Hardhat was reset, follow the reset instructions below rather than reusing stale chain records.

## Manual Windows CMD commands

Use these from the extracted project directory if you would rather start services manually. First, install and configure:

```cmd
npm ci
copy backend\.env.example backend\.env
py -3.12 -m venv ai-service\.venv
ai-service\.venv\Scripts\python.exe -m pip install -r ai-service\requirements.txt
ai-service\.venv\Scripts\python.exe ai-service\train_model.py
notepad backend\.env
```

Open **four separate CMD windows** at the project folder.

**CMD 1 – blockchain** (keep running):
```cmd
npm run chain
```

**CMD 2 – deploy** (wait for Hardhat to be ready; run once per fresh chain), then start Express:
```cmd
npm run deploy
npm run backend
```

**CMD 3 – model API**:
```cmd
cd ai-service
.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**CMD 4 – web frontend**:
```cmd
npm run dev
```

| Service | Address |
|---|---|
| React + Vite | http://localhost:5173 |
| Express | http://127.0.0.1:5000/api/health |
| FastAPI Swagger | http://127.0.0.1:8000/docs |
| Hardhat JSON-RPC | http://127.0.0.1:8545 |
| Kubo RPC (optional) | http://127.0.0.1:5001 |

### Reset local test data

Hardhat is an ephemeral chain. If its process stops, its state is lost. Close **all** four service windows, then:

```cmd
reset-demo.cmd
start-demo.cmd
```

Type RESET when asked. This deletes local loan and identity state and the deployment metadata. It does not delete IPFS pins. Do not run deploy manually again on a chain with existing loans unless intentionally resetting the demo.

## Demo roles

All accounts share the **demo-only** password `Demo@12345`. They are seeded on the first Express start.

| Role | Login | Actions |
|---|---|---|
| Borrower | borrower@demo.test | Register, apply, view own risk results, repay disbursed loans, verify history |
| Lender | lender@demo.test | Review all loans, approve/reject with reason, generate IPFS agreement, disburse |
| Admin | admin@demo.test | Lender actions, view demo accounts and manage loan products |
| Auditor | auditor@demo.test | Read-only loan audit and verification |

One-click demo sign-in buttons are available. Registration creates borrower accounts only, with fictional `@demo.test` addresses. Login generates a short-lived JWT; identity proof is an Ed25519 signature over canonical demo claims. The private signing key and JWT secret are generated locally and kept in ignored JSON files. No real KYC or identity verification is claimed.

## Five-minute judge demonstration

1. Sign in as **Borrower**, open Digital identity and show the signed claims, signature and issuer public key.
2. New application → Low-risk sample → Submit. Show trained AI risk score and signed feature contributions. Submit a second, high-risk sample if time allows.
3. On the results page, choose **Verify on-chain** (all hashes match) and **Simulate tampering** (copy of application amount changes; original is not altered).
4. Sign out, sign in as **Lender**, open the application, enter a decision reason, approve it. Reject the high-risk request separately.
5. Choose **Generate & upload agreement**. Show the returned CID and SHA-256. Choose **Retrieve & verify**; view or download real retrieved agreement.
6. Choose **Simulate disbursement**. Contract moves the loan from Approved to Disbursed. No actual tokens or currency transfer.
7. Sign in as Borrower. Choose **Test invalid contract action** to show a real EVM revert via a non-mutating eth_call (no transaction broadcast), make partial repayment, then repay the remaining balance. Successful actions emit confirmed local blockchain events.
8. Sign in as Auditor and verify the final chain history, amount repaid and Repaid status. Show Model intelligence and held-out metrics if requested.

## Architecture

```text
Borrower / Lender / Admin / Auditor
                 |
      React (Vite + Tailwind)
                 | JSON / JWT
           Express API
         /       |         \
        /        |          \
FastAPI/ML    Hardhat RPC     Pinata / local Kubo IPFS
scikit-learn  SmartLending    Public generated agreement
               Solidity        CID + SHA-256
        \        |          /
        JSON store (off-chain records)
```

Express is the local orchestration service. A verified JWT establishes the role; borrower ownership and role checks happen on the server. The local Hardhat signer is the authorized smart-contract operator; it submits real transactions. Off-chain application/risk/decision/document/action payloads are canonicalized and hashed with Keccak-256. The Solidity contract emits indexed Audit events including the loan reference, ordinal and digest. Verification queries live chain logs, recomputes local digests and checks contract state and metadata. Ethereum records are not merely hard-coded JSON.

## AI / ML

`train_model.py` generates 3,600 fictional scenarios using RNG seed 42 and a noisy synthetic label rule (not real defaults). It derives debt-to-income and installment-to-income features. 75% training / 25% stratified holdout. A StandardScaler + LogisticRegression pipeline is fitted on training data and serialized with joblib. The FastAPI service runs `predict_proba` and explains model output via each standardized feature multiplied by its learned coefficient (signed log-odds contribution, not causality). Risk bands are illustrative: below 35% Low, 35–65% Medium, at least 65% High. The human demo lender makes the simulated decision. No protected characteristics or real data are used.

Sample input (currency as whole fictional INR units):
```json
{"monthly_income":65000,"monthly_debt":8000,"missed_payments":0,"amount":50000,"tenure_months":12}
```

Observed pinned development runtime result: risk score **5.76%**, LOW. High-risk input (18,000 income, 13,500 debt, 6 missed, 90,000 amount, 6 months) scored **99.46%**, HIGH. Generated holdout metrics: accuracy 75.89%, ROC AUC 0.8479. The model is retrained locally; library versions can cause minor variation. These numbers only evaluate the synthetic generation rule, not real-world lending.

## APIs

| Method / path (prefix /api) | Access |
|---|---|
| GET /health | Public local service status |
| POST /register, /login | Synthetic borrower registration, demo login |
| GET /me, /identity, /products, /model | Authenticated |
| GET /loans, /loans/:id | Role and borrower ownership scoped |
| POST /loans | Borrower |
| POST /loans/:id/decision | Lender / admin |
| POST /loans/:id/document | Lender / admin, approved only |
| GET /loans/:id/document | Authorized, retrieves & hashes IPFS bytes |
| POST /loans/:id/disburse | Lender / admin, approved + document |
| POST /loans/:id/repay | Borrower, own disbursed loan |
| POST /loans/:id/invalid | Borrower / lender / admin, real EVM read-only revert |
| GET /loans/:id/verify?tamper=1 | Role/ownership scoped; optional tamper copy |
| GET /users, POST /products | Admin |

FastAPI: GET /health, GET /metrics, POST /predict. The Vite proxy forwards /api locally to Express, so no frontend secrets are needed.

## Testing

From project root:

```cmd
npm run build
npm run test:chain
```

The contract test suite runs against Hardhat's built-in isolated test chain. It verifies role restriction, duplicate submission, rejected disbursement, required document, double disbursement, amount validation, partial and full repayment and final audit count.

With all services running:

```cmd
npm run test:api
```

To run the external storage + repayment path after setting up **a real** IPFS provider:

```cmd
set TEST_IPFS=1
npm run test:api
set TEST_IPFS=
```

Smoke tests create additional synthetic loans/accounts and do not delete existing data. The default runs against real services but skips upload and disbursement when credentials are not set. TEST_IPFS=1 performs upload, CID retrieval, SHA-256 verification, disbursement, overpayment failure, partial/full repayment and final audit verification. Read TEST-RESULTS.md for observed development checks.

## Hackathon limitations

- Real identity, banking, payment, credit bureau, mainnet, currency and privacy-sensitive integrations are explicitly excluded.
- JSON storage is single-process only. Mutation queue serializes writes, which are atomic file replacements; on-chain and off-chain commits are not fully crash-atomic. If a chain transaction succeeds but the process fails before local persistence, verification can detect discrepancies, but automated reconciliation is not implemented.
- Hardhat keys are publicly known, chain is ephemeral and controlled locally. No claims of decentralized mainnet security. Contract has one operator; user roles are enforced by Express, not individual on-chain wallets.
- Ed25519 credential is self-issued for demo, not government KYC or a complete W3C Verifiable Credential implementation.
- No real lending decisions, interest, money, fees, affordability advice, collateral, payment processing or regulatory compliance. Risk bands and synthetic metrics are illustrative.
- IPFS uploads require external Pinata credentials or a running Kubo node. Gateway access depends on network and pin propagation. There is no fake success fallback.
- No remote deployment, multi-user production security, rate limiting, key rotation, recovery system or production monitoring. Run only locally with fictional data. Never reuse demo passwords elsewhere.
- UI animations respect reduced-motion preferences; Framer Motion handles entry and chart transitions.

## Project files

- frontend/: React/Vite/Tailwind, animated role-based dashboards.
- backend/: Express, signed identity, local JSON store, IPFS adapter and Ethereum integration.
- ai-service/: synthetic data generation, ML training, prediction and metrics.
- blockchain/: Solidity contract, local deployment and tests (compiler bundled through npm).
- scripts/: service readiness, deployment verification and integration smoke tests.
- setup.cmd / start-demo.cmd / deploy.cmd / reset-demo.cmd: CMD shortcuts.
- package-lock.json: pinned JS dependency tree.

## API reference used

- Pinata upload: https://docs.pinata.cloud/api-reference/endpoint/upload-a-file
- Kubo RPC: https://docs.ipfs.tech/reference/kubo/rpc/
