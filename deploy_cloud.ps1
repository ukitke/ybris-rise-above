Set-Location $PSScriptRoot
Write-Host "=== Ybris Cloud Deployment (PC Off Support) ==="
Write-Host "To run without your PC, we will deploy to PartyKit (Backend) and Vercel (Frontend)."
Write-Host ""

# 1. Deploy Backend
Write-Host "--- Step 1: Deploying Multiplayer Server (PartyKit) ---"
cmd /c "npx partykit login"
cmd /c "npx partykit deploy party/index.ts --name ybris"

Write-Host ""
Write-Host "IMPORTANT: Copy the URL above (e.g. masterland-web.partykit.dev)!"
$partyUrl = Read-Host "Paste your PartyKit URL here"

# 2. Configure Frontend
Write-Host ""
Write-Host "--- Step 2: Configuring Frontend ---"
# We need to set the env var for the build
$env:NEXT_PUBLIC_PARTYKIT_HOST = $partyUrl

# 3. Deploy Frontend (Vercel)
Write-Host "--- Step 3: Deploying Game (Vercel) ---"
Write-Host "You will be asked to log in to Vercel. Select 'No' to link to existing project if asked, or just hit Enter for defaults."
cmd /c "npx vercel deploy --prod --env NEXT_PUBLIC_PARTYKIT_HOST=$partyUrl"

Write-Host ""
Write-Host "=== Deployment Complete! ==="
Write-Host "1. Take your Vercel URL (e.g. masterland-web.vercel.app)"
Write-Host "2. Go to Discord Developer Portal > Activities > URL Mapping"
Write-Host "3. Paste the Vercel URL there."
Write-Host "Done! The game now runs 24/7."
Pause
