@echo off
rem Swaps a prepared build into the install folder once the app quits, then starts it.
rem Runs hidden and detached from the parent of the install folder, with all names in UTF-16 env vars.
setlocal EnableExtensions EnableDelayedExpansion
set "RESULT=second-helper"
rem Windows drops this handle if the helper dies, so a killed helper never blocks the next one.
2>nul (9>"!SWAP_LOCK!" call :swap)
if "!RESULT!"=="second-helper" exit /b
start "" /d "!CD!" "!SWAP_INSTALL!\!SWAP_EXE!"
exit /b

:swap
set "RESULT=next-missing"
if not exist "!SWAP_NEXT!\!SWAP_EXE!" exit /b
if not exist "!SWAP_NEXT!\resources\app.asar" exit /b
set "RESULT=aside-exists"
if exist "!SWAP_ASIDE!" exit /b
rem A build started from its sibling folder because the install folder is missing moves itself back here.
if not exist "!SWAP_INSTALL!" goto moved
rem Windows refuses this rename until the app exits and drops its handles, so the loop is also the wait.
set "RESULT=busy"
for /l %%n in (1,1,!SWAP_TRIES!) do ren "!SWAP_INSTALL!" "!SWAP_ASIDE!" 2>nul && goto moved
exit /b

:moved
for /l %%n in (1,1,!SWAP_TRIES!) do ren "!SWAP_NEXT!" "!SWAP_INSTALL!" 2>nul && goto swapped
set "RESULT=next-busy"
for /l %%n in (1,1,!SWAP_TRIES!) do ren "!SWAP_ASIDE!" "!SWAP_INSTALL!" 2>nul && exit /b
exit /b

:swapped
set "RESULT=switched"
exit /b
