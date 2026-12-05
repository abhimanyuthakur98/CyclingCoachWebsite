@echo off
cd /d "%~dp0"
echo Opening Sherpa Cycling at http://localhost:3100
start "" http://localhost:3100
node server.js
pause
