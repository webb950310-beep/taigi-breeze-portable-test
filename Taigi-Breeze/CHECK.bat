@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_PATH="
if not exist "runtime\node.exe" (
 echo Extract all files first.
 pause
 exit /b 1
)
"runtime\node.exe" server.cjs --check
if errorlevel 1 (
 echo FAIL - See README.txt
 pause
) else (
 echo PASS
 pause
)
popd
endlocal
