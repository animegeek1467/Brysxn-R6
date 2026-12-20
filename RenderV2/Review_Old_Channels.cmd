@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
node -e "if (Number(process.versions.node.split('.')[0]) < 22 || typeof WebSocket !== 'function') process.exit(1)"
if errorlevel 1 (
 echo Install Node.js 24 from https://nodejs.org/ and start again.
 pause
 exit /b 1
)
node local.mjs review
echo.
pause
