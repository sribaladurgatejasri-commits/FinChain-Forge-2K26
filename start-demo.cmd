@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules (echo Run setup.cmd first.& exit /b 1)
if not exist ai-service\.venv\Scripts\python.exe (echo Run setup.cmd first.& exit /b 1)
if not exist backend\.env copy backend\.env.example backend\.env >nul
set "IPFS_PATH=%~dp0.ipfs"
if exist kubo\ipfs.exe if exist .ipfs\config (
  curl.exe -fsS -X POST http://127.0.0.1:5001/api/v0/version >nul 2>&1 || start "FinChain - IPFS" kubo\ipfs.exe daemon --offline
)
curl.exe -s --max-time 2 http://127.0.0.1:8545 >nul || start "FinChain - Hardhat" cmd /k "npm run chain"
curl.exe -fs --max-time 2 http://127.0.0.1:8000/health >nul || start "FinChain - AI" /D "%~dp0ai-service" cmd /k ".venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
node scripts/wait-chain.cjs
if errorlevel 1 (echo Hardhat not reachable. Review the Hardhat window.& exit /b 1)
if exist blockchain\deployment.json (
  node scripts/check-deployment.cjs
  if errorlevel 1 (
    echo Existing deployment cannot be verified. Stop all demo windows, run reset-demo.cmd, and restart.
    exit /b 1
  )
) else (
  call npm run deploy
  if errorlevel 1 exit /b 1
)
curl.exe -fs --max-time 4 http://127.0.0.1:5000/api/health >nul || start "FinChain - Express" cmd /k "npm run backend"
curl.exe -fs --max-time 2 http://127.0.0.1:5173 >nul || start "FinChain - React" cmd /k "npm run dev"
node scripts/wait-ready.cjs || exit /b 1
start "" http://127.0.0.1:5173

