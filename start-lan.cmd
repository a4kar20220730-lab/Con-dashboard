@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 24 or later is required: https://nodejs.org & pause & exit /b 1)
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" || (echo Node.js 24 or later is required: https://nodejs.org & pause & exit /b 1)
if not exist node_modules\.bin\vite.cmd call npm ci || (pause & exit /b 1)
call npm run build:node || (pause & exit /b 1)
node scripts\setup-lan.mjs || (pause & exit /b 1)
call npm start
pause
