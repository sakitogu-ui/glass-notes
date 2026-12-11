@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npx --yes electron@33 .
  exit /b
)
npx electron .
