@echo off
echo ========================================
echo Publishing Collaborative Logic Puzzle App to Devvit
echo ========================================
echo.

echo Step 1: Checking if Devvit CLI is installed...
devvit --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Devvit CLI not found. Installing...
    npm install -g devvit
    if %errorlevel% neq 0 (
        echo Failed to install Devvit CLI. Please install manually: npm install -g devvit
        pause
        exit /b 1
    )
) else (
    echo Devvit CLI is already installed.
)

echo.
echo Step 2: Logging in to Devvit...
echo Please complete the login process in your browser.
devvit login --copy-paste
if %errorlevel% neq 0 (
    echo Login failed. Please try again.
    pause
    exit /b 1
)

echo.
echo Step 3: Building the project...
npm run build
if %errorlevel% neq 0 (
    echo Build failed. Please check the errors above.
    pause
    exit /b 1
)

echo.
echo Step 4: Uploading to Devvit...
devvit upload
if %errorlevel% neq 0 (
    echo Upload failed. Please check the errors above.
    pause
    exit /b 1
)

echo.
echo Step 5: Publishing for review...
devvit publish
if %errorlevel% neq 0 (
    echo Publish failed. Please check the errors above.
    pause
    exit /b 1
)

echo.
echo ========================================
echo SUCCESS! Your app has been published to Devvit!
echo ========================================
echo.
echo Next steps:
echo 1. Reddit will review your app
echo 2. You'll receive an email when approved
echo 3. Moderators can then install your app on their subreddits
echo 4. Users can play your collaborative puzzle game!
echo.
echo To test your app during development, run: npm run dev
echo.
pause