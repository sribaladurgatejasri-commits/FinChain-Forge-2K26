@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 LTS and retry.& exit /b 1)
where npm >nul 2>nul || (echo npm was not found.& exit /b 1)
where py >nul 2>nul || (echo Install Python 3.12 with the Windows Python launcher.& exit /b 1)
call npm ci
if errorlevel 1 exit /b 1
if not exist backend\.env copy backend\.env.example backend\.env >nul
if not exist ai-service\.venv\Scripts\python.exe (
  py -3.12 -m venv ai-service\.venv
  if errorlevel 1 exit /b 1
)
call ai-service\.venv\Scripts\python.exe -m pip install -r ai-service\requirements.txt
if errorlevel 1 exit /b 1
call ai-service\.venv\Scripts\python.exe ai-service\train_model.py
if errorlevel 1 exit /b 1
echo Setup complete. Configure backend\.env, then run start-demo.cmd.
