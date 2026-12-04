@echo off
rem Double-click on Windows to open the Prompting Playbook replay.
rem No install and no server needed: the app is one self-contained HTML file.
cd /d "%~dp0"
if not exist "app\dist\prompting-playbook.html" (
  echo Could not find app\dist\prompting-playbook.html. Make sure you downloaded the whole repository.
  pause
  exit /b 1
)
start "" "app\dist\prompting-playbook.html"
