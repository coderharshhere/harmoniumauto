@echo off
cd /d "%~dp0"
echo Pushing the currently checked out branch to origin
git push -u origin HEAD
if errorlevel 1 echo Push failed. Check GitHub permissions and the active branch.
pause
