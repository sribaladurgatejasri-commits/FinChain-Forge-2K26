# Development verification

Observed in a Linux workspace with Node 24.24.0 and Python 3.12.16. The exact direct Python requirements were installed in a fresh virtual environment, the model was retrained and the API/browser smoke tests were repeated successfully.

| Check | Observed |
|---|---|
| npm install | Passed, dependency lock generated |
| Vite production build | Passed, JS and CSS bundles emitted |
| Solidity compile (bundled solc 0.8.28) | Passed |
| Hardhat lifecycle test suite | 2 tests passed |
| Local Hardhat contract deployment | Passed, receipt and address returned |
| Python pinned environment installation and FastAPI training | Passed, 3,600 synthetic records, 75.89% held-out accuracy, 0.8479 ROC AUC |
| Live Express / FastAPI / Hardhat health | Passed |
| Demo logins, Ed25519 signature, authorization | Passed |
| Low/high ML sample | 5.76% / 99.46% demo risk |
| Role and borrower ownership checks | Passed |
| Contract invalid-action eth_call | Passed, real EVM revert |
| Live blockchain hash verification | Passed |
| Simulated altered record detection | Passed; original verified again |
| Lender approval / rejection | Passed |
| Premature disbursement blocked | Passed |
| Contract document + disbursement + partial/full repayment | Passed in isolated Solidity tests |
| Live Pinata / Kubo upload and retrieval | Not run: no Pinata JWT and no Kubo binary/network access to its download |
| Full API flow: upload/retrieve transport, disbursement, overpayment rejection, partial/full repayment and final audit | Passed against a **development-only Kubo HTTP test double**, with actual Hardhat and ML. This is not evidence of a live decentralized storage service. Use a real provider and run TEST_IPFS=1 for live evidence. |
| Browser interaction | Passed Chromium login, application, risk display, verification, tamper check and sign-out; no page errors. Desktop and 390px mobile login visually reviewed. |
| Windows CMD execution | Not directly tested on Windows; scripts inspected |
