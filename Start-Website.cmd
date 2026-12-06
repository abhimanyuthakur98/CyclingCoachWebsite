@echo off
cd /d "%~dp0"
if not exist node_modules call npm ci
if errorlevel 1 goto error
call npm run build
if errorlevel 1 goto error
echo Opening Sherpa Cycling at http://localhost:3100
start "" http://localhost:3100
call npm start
:error
pause
