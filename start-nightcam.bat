@echo off
taskkill /f /im node.exe 2>nul
taskkill /f /im cloudflared.exe 2>nul
timeout /t 1
cd "C:\Users\victo\OneDrive\Desktop\NightOS Server"
start cmd /k "node server.js"
timeout /t 2
start cmd /k "cloudflared tunnel --url http://localhost:3000"