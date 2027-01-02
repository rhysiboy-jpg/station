@echo off
rem Tries the game with Steam on this computer, before it has a place of its own there. Steam takes it for Spacewar, the
rem game Valve gives everyone to test with. Steam has to be running. Saved games aren't touched.
setlocal
set "REPORT=%~dp0steam.txt"
set "PLACE=%TEMP%\station-steam-check"
if exist "%REPORT%" del "%REPORT%"
if exist "%PLACE%" rmdir /s /q "%PLACE%"
for %%G in ("%~dp0*.exe") do set "GAME=%%~fG"
set "SteamAppId=480"
set "SteamGameId=480"
echo 1 of 2: measuring how smoothly it draws with Steam. Please leave the mouse and keyboard alone for half a minute.
start "" /wait "%GAME%" "--check-speed=%REPORT%" "--check-name=With Steam connected" "--steam-report=%REPORT%" "--user-data-dir=%PLACE%\1"
echo.
echo 2 of 2: now the game opens for you to try.
echo   - About 12 seconds in, an achievement should pop up in a corner.
echo   - Press Shift+Tab to open Steam's overlay, and again to close it. Try it paused and while playing.
echo   - Close the game when you've finished.
start "" /wait "%GAME%" "--steam-report=%REPORT%" --steam-try=ACH_WIN_ONE_GAME "--user-data-dir=%PLACE%\2"
rmdir /s /q "%PLACE%"
type "%REPORT%"
if not defined CI notepad "%REPORT%"
