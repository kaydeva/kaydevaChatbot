const fs = require('fs');
const path = require('path');

const DASHBOARD_URL = process.env.DASHBOARD_URL || '';

// dashboard.js
const dashJs = path.join(__dirname, 'js', 'dashboard.js');
let code = fs.readFileSync(dashJs, 'utf-8');
code = code.replace("window.__SUPABASE_URL__ || 'https://eqizxrhutpkcizopbvrr.supabase.co'", JSON.stringify(process.env.SUPABASE_URL || 'https://eqizxrhutpkcizopbvrr.supabase.co'));
code = code.replace("window.__SUPABASE_KEY__ || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ'", JSON.stringify(process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ'));
fs.writeFileSync(dashJs, code);

// login.html
const loginHtml = path.join(__dirname, 'login.html');
let html = fs.readFileSync(loginHtml, 'utf-8');
html = html.replace("window.__DASHBOARD_URL__ || ''", JSON.stringify(DASHBOARD_URL));
fs.writeFileSync(loginHtml, html);

// index.html
const indexHtml = path.join(__dirname, 'index.html');
let idx = fs.readFileSync(indexHtml, 'utf-8');
idx = idx.replace("window.__DASHBOARD_URL__ || ''", JSON.stringify(DASHBOARD_URL));
fs.writeFileSync(indexHtml, idx);

console.log(`Dashboard build: DASHBOARD_URL=${DASHBOARD_URL || '(empty)'}`);
