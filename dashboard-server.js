'use strict';

// ============ Load .env into process.env BEFORE any module loads ============
const fs = require('node:fs');
const path = require('node:path');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf-8')
    .split('\n')
    .forEach(line => {
      const idx = line.indexOf('=');
      if (idx !== -1) {
        const key = line.slice(0, idx).trim();
        const value = line.slice(idx + 1).trim();
        if (key && !process.env[key]) process.env[key] = value;
      }
    });
}

// ============ Core modules ============
const http = require('node:http');
const crypto = require('node:crypto');

// ============ Configuration ============
const PORT = Number(process.env.PORT) || 9877;
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const DASHBOARD_DIR = path.join(__dirname, 'dashboard');

// ============ Session management (in-memory) ============
const sessions = new Set();

function createSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function parseCookies(req) {
  const cookies = {};
  const header = req.headers.cookie || '';
  header.split(';').forEach(c => {
    const [key, val] = c.trim().split('=');
    if (key) cookies[key] = val || '';
  });
  return cookies;
}

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  return cookies.__dash_session && sessions.has(cookies.__dash_session);
}

// ============ MIME types ============
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ============ Body parser ============
function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      try { resolve(JSON.parse(raw)); }
      catch { resolve({ raw }); }
    });
    req.on('error', reject);
  });
}

// ============ Static file serving ============
function serveFile(res, filePath) {
  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>404 Not Found</h1>');
    } else {
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
      res.end(content);
    }
  });
}

// ============ HTTP server ============
const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsed.pathname) || '/';

  // ---- API: Login ----
  if (pathname === '/api/login' && req.method === 'POST') {
    const body = await parseBody(req);
    if (!DASHBOARD_PASSWORD) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'DASHBOARD_PASSWORD not configured' }));
      return;
    }
    if (body.password === DASHBOARD_PASSWORD) {
      const token = createSessionToken();
      sessions.add(token);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': `__dash_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400`,
      });
      res.end(JSON.stringify({ success: true }));
    } else {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Wrong password' }));
    }
    return;
  }

  // ---- API: Logout ----
  if (pathname === '/api/logout' && req.method === 'POST') {
    const cookies = parseCookies(req);
    if (cookies.__dash_session) sessions.delete(cookies.__dash_session);
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Set-Cookie': '__dash_session=; Path=/; HttpOnly; Max-Age=0',
    });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // ---- Auth check for all other routes ----
  if (!isAuthenticated(req)) {
    // Serve login page
    serveFile(res, path.join(DASHBOARD_DIR, 'login.html'));
    return;
  }

  // ---- Static files from dashboard/ directory ----
  let filePath = pathname;
  if (filePath === '/') filePath = '/index.html';

  // Security: block path traversal
  if (filePath.includes('..')) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const fullPath = path.join(DASHBOARD_DIR, filePath);
  serveFile(res, fullPath);
});

// ============ Start listening ============
let currentPort = PORT;
const maxPortAttempts = 10;
let portAttempts = 0;

function startServer(port) {
  server.listen(port, '0.0.0.0');
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && portAttempts < maxPortAttempts) {
    portAttempts++;
    console.warn(`⚠️ Port ${currentPort} in use. Trying ${currentPort + 1}...`);
    currentPort++;
    startServer(currentPort);
  } else {
    console.error(`❌ Could not start server: ${err.message}`);
    process.exit(1);
  }
});

server.on('listening', () => {
  const boundPort = server.address().port;
  console.log(`📊 Kaydeva Dashboard server running at http://localhost:${boundPort}`);
  console.log(`🔐 Password protection: ${DASHBOARD_PASSWORD ? 'ENABLED' : 'DISABLED (set DASHBOARD_PASSWORD)'}`);
  console.log(`🌐 Multilingual dashboard: EN AR FR DE`);
});

if (!DASHBOARD_PASSWORD) {
  console.warn('⚠️ WARNING: DASHBOARD_PASSWORD not set. Dashboard is unprotected!');
}

startServer(currentPort);

module.exports = { server };
