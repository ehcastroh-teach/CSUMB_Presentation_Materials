#!/bin/sh
# Double-click on macOS (or run from a terminal on Linux) to open the Prompting Playbook replay.
# No install and no server needed: the app is one self-contained HTML file.
cd "$(dirname "$0")" || exit 1
FILE="app/dist/prompting-playbook.html"
if [ ! -f "$FILE" ]; then
  echo "Could not find $FILE. Make sure you downloaded the whole repository."
  exit 1
fi
if command -v open >/dev/null 2>&1; then
  open "$FILE"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$FILE"
else
  echo "Open this file in your browser: $(pwd)/$FILE"
fi
