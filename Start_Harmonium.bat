@echo off
cd /d "%~dp0"
echo Starting Harsh Harmonium on http://localhost:3000
start "" http://localhost:3000
python -m http.server 3000 --bind 127.0.0.1
pause
