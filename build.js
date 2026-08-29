const fs = require('fs');
const path = require('path');
const target = process.env.VERCEL_PROJECT_NAME || process.argv[2] || 'chatbot';

if (target.includes('dashboard')) {
  const DASHBOARD_URL = process.env.DASHBOARD_URL || '';
  const dashJs = path.join(__dirname, 'dashboard', 'js', 'dashboard.js');
  let code = fs.readFileSync(dashJs, 'utf-8');
  code = code.replace("window.__SUPABASE_URL__ || 'https://eqizxrhutpkcizopbvrr.supabase.co'", JSON.stringify(process.env.SUPABASE_URL || 'https://eqizxrhutpkcizopbvrr.supabase.co'));
  code = code.replace("window.__SUPABASE_KEY__ || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ'", JSON.stringify(process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ'));
  fs.writeFileSync(dashJs, code);

  const loginHtml = path.join(__dirname, 'dashboard', 'login.html');
  let html = fs.readFileSync(loginHtml, 'utf-8');
  html = html.replace("window.__DASHBOARD_URL__ || ''", JSON.stringify(DASHBOARD_URL));
  fs.writeFileSync(loginHtml, html);

  const indexHtml = path.join(__dirname, 'dashboard', 'index.html');
  let idx = fs.readFileSync(indexHtml, 'utf-8');
  idx = idx.replace("window.__DASHBOARD_URL__ || ''", JSON.stringify(DASHBOARD_URL));
  fs.writeFileSync(indexHtml, idx);

  console.log(`Dashboard build: DASHBOARD_URL=${DASHBOARD_URL || '(empty)'}`);
} else {
  const BACKEND_URL = process.env.BACKEND_URL || '';
  const appJs = path.join(__dirname, 'public', 'js', 'app.js');
  let code = fs.readFileSync(appJs, 'utf-8');
  code = code.replace("window.__BACKEND_URL__ || ''", JSON.stringify(BACKEND_URL));
  fs.writeFileSync(appJs, code);
  console.log(`Chatbot build: BACKEND_URL=${BACKEND_URL || '(relative)'}`);
}
