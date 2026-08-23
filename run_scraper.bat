@echo off
setlocal

:: Retrieve the current date in a locale-independent format (YYYYMMDD...)
for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I

:: Extract the two-digit day from the date string (Index 6, Length 2)
set day=%datetime:~6,2%

:: Check if the day is an even number using modulo arithmetic
set /a is_even=day %% 2

:: If the remainder is not 0, it is an odd day. Log it and exit.
if %is_even% neq 0 (
    echo [%date% %time%] Execution skipped: %day% is not an even-numbered day. >> "D:\Documents\Programming\Languages\Python\Automation\socoteco\job_boot.log"
    exit /b 0
)

:: Wait 60 seconds before executing the scrape
timeout /t 60 /nobreak >nul

:: Navigate to the directory and run the Python scraper
cd /d "D:\Documents\Programming\Languages\Python\Automation\socoteco"
".\env\Scripts\python.exe" app.py >> job_boot.log 2>&1