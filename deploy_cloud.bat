@echo off
cd /d "%~dp0"
echo ===================================================
echo   Ybris Cloud Deployment (PC Off Support)
echo ===================================================
echo.
echo This script deploys the Backend (PartyKit) and Frontend (Vercel).
echo The PartyKit URL is already hardcoded in the code.
echo.
pause

echo.
echo --- Step 1: Deploying Backend (PartyKit) ---
echo You may be asked to login.
call npx partykit login
echo.
echo Deploying server...
call npx partykit deploy party/index.ts --name ybris

echo.
echo ===================================================
echo   Discord Configuration
echo   Copy "Application ID" from Discord Developer Portal
echo ===================================================
set /p DISCORD_ID="Paste your Discord Client ID: "

echo.
echo --- Step 2: Deploying Frontend (Vercel) ---
echo Deploying to Vercel...
call npx vercel deploy --prod --env NEXT_PUBLIC_DISCORD_CLIENT_ID=%DISCORD_ID%

echo.
echo ===================================================
echo   DEPLOYMENT COMPLETE!
echo   1. Copy the "Production" URL from Vercel above.
echo   2. Paste it in Discord Developer Portal > URL Mapping.
echo ===================================================
pause
