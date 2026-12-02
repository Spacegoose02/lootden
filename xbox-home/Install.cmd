@echo off
rem Double-click to install LootDen Home (the Xbox mode home app). Asks for administrator approval once.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-LootDenHome.ps1" %*
pause
