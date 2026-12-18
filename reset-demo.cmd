@echo off
setlocal
cd /d "%~dp0"
echo This removes all demo identities, loans and deployment data, and cannot be undone.
echo Stop all FinChain service windows (including the Hardhat node) before proceeding.
set /p confirm="Type RESET to delete local demo records: "
if /i not "%confirm%"=="RESET" exit /b 1
if exist backend\data\store.json del backend\data\store.json
if exist backend\data\keys.json del backend\data\keys.json
if exist backend\data\store.json.tmp del backend\data\store.json.tmp
if exist backend\data\keys.json.tmp del backend\data\keys.json.tmp
if exist blockchain\deployment.json del blockchain\deployment.json
echo Reset complete. Public IPFS pins are not deleted by this script.
