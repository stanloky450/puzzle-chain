# Collaborative Logic Puzzle App - Deployment Guide

## 🚀 Ready to Publish!

Your collaborative logic puzzle app is fully built and ready for publication to Devvit. All components are working:

✅ **Client Build Complete** - Phaser.js game interface built to `dist/client/`
✅ **Server Build Complete** - Express.js API built to `dist/server/`
✅ **Configuration Ready** - `devvit.json` properly configured
✅ **All Features Implemented** - Move submission, validation, tree visualization, real-time collaboration

## 📋 Publishing Steps

### Option 1: Automated Script (Recommended)

Simply double-click `publish-app.bat` or run:

```cmd
publish-app.bat
```

This script will:

1. Install Devvit CLI if needed
2. Handle login process
3. Build the project
4. Upload to Devvit
5. Publish for review

### Option 2: Manual Commands

If you prefer to run commands manually:

```bash
# 1. Install Devvit CLI (if not installed)
npm install -g devvit

# 2. Login to Devvit
devvit login --copy-paste

# 3. Build the project
npm run build

# 4. Upload to Devvit
devvit upload

# 5. Publish for review
devvit publish
```

### Option 3: Using Package Scripts

Use the pre-configured npm scripts:

```bash
# Login (one-time setup)
npm run login

# Deploy (build + upload)
npm run deploy

# Launch (build + upload + publish)
npm run launch
```

## 🧪 Testing Before Publishing

To test your app locally:

```bash
# Start development server
npm run dev
```

Or double-click `test-app.bat`

This will:

- Start live development server
- Create test subreddit (e.g., `r/puzzle-chain_dev`)
- Provide playtest URL like: `https://www.reddit.com/r/puzzle-chain_dev?playtest=puzzle-chain`

## 📱 What Your App Includes

### 🎮 Game Features

- **Interactive Phaser.js Interface**: Full-screen puzzle game with responsive design
- **Logic Tree Visualization**: Pan, zoom, and navigate complex reasoning chains
- **Real-time Collaboration**: Live move submission and community voting
- **Move Validation**: Client and server-side validation with immediate feedback
- **Challenge System**: Dispute resolution for contradictory moves
- **Solution Detection**: Automated puzzle completion recognition
- **Sample Mystery**: Pre-loaded detective puzzle with 5 interconnected moves

### 🔧 Technical Features

- **Express.js API**: Comprehensive backend with full endpoint coverage
- **Redis Integration**: State persistence and real-time data management
- **Error Handling**: Robust error recovery and user feedback systems
- **Performance Optimization**: Caching, monitoring, and automatic optimization
- **Mobile Responsive**: Works seamlessly on desktop and mobile Reddit

### 🎯 Reddit Integration

- **Native Devvit App**: Runs directly within Reddit posts
- **Moderator Tools**: Configuration interface and puzzle management
- **Community Features**: Leverages Reddit's voting and social dynamics
- **Post Creation**: Automatic puzzle post generation on app installation

## 📋 After Publishing

### Review Process

1. **Submission**: Your app is submitted to Reddit for review
2. **Review Time**: Typically takes a few days for apps targeting large subreddits
3. **Notification**: You'll receive an email when approved
4. **Installation**: Moderators can install your app on their subreddits

### App Installation

Once approved, subreddit moderators can:

1. Go to their subreddit's mod tools
2. Find your app in the Devvit app directory
3. Install it on their subreddit
4. Configure puzzle settings using the built-in interface

### User Experience

Community members will:

1. See puzzle posts in their subreddit feed
2. Click "Play" to open the full-screen game interface
3. Collaborate to solve puzzles through structured logical moves
4. Vote on moves and participate in challenge resolution
5. Celebrate puzzle completion with the community

## 🔍 App Configuration

Your app is configured in `devvit.json`:

```json
{
  "name": "puzzle-chain",
  "post": {
    "dir": "dist/client",
    "entrypoints": {
      "default": {
        "entry": "index.html"
      }
    }
  },
  "server": {
    "dir": "dist/server",
    "entry": "index.cjs"
  },
  "menu": {
    "items": [
      {
        "label": "Create a new post",
        "description": "puzzle-chain",
        "location": "subreddit",
        "forUserType": "moderator",
        "endpoint": "/internal/menu/post-create"
      }
    ]
  },
  "triggers": {
    "onAppInstall": "/internal/on-app-install"
  }
}
```

## 🛠️ Troubleshooting

### Common Issues

**Build Errors:**

- Ensure Node.js 22+ is installed
- Run `npm install` to install dependencies
- Check for TypeScript errors in the console

**PowerShell Execution Policy:**

- Run PowerShell as Administrator
- Execute: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

**Devvit CLI Issues:**

- Ensure you're logged in: `devvit login --copy-paste`
- Check your internet connection
- Verify your Reddit developer account is set up

**Upload Failures:**

- Ensure build completed successfully
- Check that `dist/client/` and `dist/server/` directories exist
- Verify `devvit.json` configuration is correct

### Getting Help

If you encounter issues:

1. Check the console output for specific error messages
2. Ensure all build steps completed successfully
3. Verify your Reddit developer account has proper permissions
4. Check Devvit documentation at https://developers.reddit.com/

## 🎉 Success!

Once published, your Collaborative Logic Puzzle App will be available for Reddit communities to install and enjoy. This sophisticated game transforms collaborative problem-solving into an engaging, visual experience that leverages Reddit's social dynamics for truly unique gameplay.

The app represents a new category of Reddit-native gaming that combines:

- Real-time collaboration
- Visual puzzle interfaces
- Democratic validation systems
- Community-driven problem solving

Congratulations on creating an innovative Reddit gaming experience!
