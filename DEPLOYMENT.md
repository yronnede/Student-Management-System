# Netlify Deployment Guide

## Quick Setup Steps:

### **Step 1: Update API URLs (IMPORTANT)**

Your frontend needs to know where to find the backend API. You have two options:

#### Option A: Backend on Vercel/Railway (Recommended)
1. Deploy your backend to **Vercel** (free, easy):
   - Go to vercel.com
   - Click "New Project"
   - Import your GitHub repo
   - Set `server.js` as the entry point
   - Add environment: `NODE_ENV=production`
   - Deploy → you'll get a URL like `https://your-app.vercel.app`

2. Update your frontend API calls with this backend URL:
   - In `src/login.js`, change:
     ```javascript
     const res = await fetch("/api/auth/login", {
     ```
     to:
     ```javascript
     const res = await fetch("https://your-app.vercel.app/api/auth/login", {
     ```

#### Option B: Run Server Locally (for testing)
- Run: `npm install && npm start`
- Access at: `http://localhost:3000`
- Change API URLs to: `http://localhost:3000/api/...`

---

### **Step 2: Deploy Frontend to Netlify**

1. **Via Netlify UI (Easiest):**
   - Go to netlify.com
   - Click "Add new site" → "Import an existing project"
   - Connect your GitHub account
   - Select your repository
   - Build settings:
     - Build command: `npm run build` (or leave blank)
     - Publish directory: `src`
   - Click "Deploy"

2. **Via Netlify CLI:**
   ```bash
   npm install -g netlify-cli
   netlify login
   netlify deploy --prod
   ```

---

### **Step 3: Environment Variables**

If you need backend URL to be dynamic, create a `.env` file:
```
VITE_API_URL=https://your-backend.vercel.app
```

Then update frontend code:
```javascript
const API_URL = window.location.hostname === 'localhost' 
  ? 'http://localhost:3000' 
  : 'https://your-backend.vercel.app';

const res = await fetch(`${API_URL}/api/auth/login`, {...})
```

---

## Recommended Setup:

✅ **Frontend:** Netlify (free tier: 300 mins/month)
✅ **Backend:** Vercel (free tier, keeps files in memory per request)
⚠️ **Data Storage:** Add Firebase Realtime DB or MongoDB Atlas (free tier available)

Because your app currently stores data in JSON files, you'll lose all data on each backend restart. Consider migrating to a database.

---

## Deployment Checklist:

- [ ] Backend deployed to Vercel/Railway/Heroku
- [ ] Frontend API URLs updated with backend URL
- [ ] Code pushed to GitHub
- [ ] Netlify site created and connected to GitHub
- [ ] Test login page works
- [ ] Test API calls succeed
