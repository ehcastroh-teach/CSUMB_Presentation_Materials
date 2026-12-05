@echo off
rem Double-click on Windows to open the Prompting Playbook.
rem No install and no server needed: the app is one self-contained HTML file.
cd /d "%~dp0"
if not exist "docs\playbook\index.html" (
  echo Could not find docs\playbook\index.html. Make sure you downloaded the whole repository.
  pause
  exit /b 1
)
start "" "docs\playbook\index.html"
