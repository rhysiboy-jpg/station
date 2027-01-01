@echo off
rem Measures how smoothly the game draws on this computer, four ways, and shows what it found.
rem It opens and closes the game's window four times. It uses a place of its own, so saved games aren't touched.
setlocal
set "REPORT=%~dp0speed.txt"
set "PLACE=%TEMP%\station-speed-check"
if exist "%REPORT%" del "%REPORT%"
if exist "%PLACE%" rmdir /s /q "%PLACE%"
echo Measuring. This takes about a minute and a half. Please leave the mouse and keyboard alone.
for %%G in ("%~dp0*.exe") do set "GAME=%%~fG"
start "" /wait "%GAME%" "--check-speed=%REPORT%" "--check-name=As the game starts" "--user-data-dir=%PLACE%\1"
start "" /wait "%GAME%" "--check-speed=%REPORT%" "--check-name=Graphics card left to Windows" "--user-data-dir=%PLACE%\2" --usual-graphics
start "" /wait "%GAME%" "--check-speed=%REPORT%" "--check-name=Without direct composition" "--user-data-dir=%PLACE%\3" --disable-direct-composition
start "" /wait "%GAME%" "--check-speed=%REPORT%" "--check-name=As Steam's overlay needs" "--user-data-dir=%PLACE%\4" --in-process-gpu --disable-direct-composition
rmdir /s /q "%PLACE%"
type "%REPORT%"
if not defined CI notepad "%REPORT%"
