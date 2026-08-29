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

// ============ Core modules (built-in) - each required once ============
const http = require('node:http');
const fs_read = require('node:fs');      // renamed to avoid conflict if another fs appears
const pathMod = require('node:path');
const url = require('node:url');

// ============ Application modules ============
const { route: apiRoute } = require('./src/api');   // api module exports { route }
const db = require('./src/db');                     // sqlite operations
const { configured: llmConfigured } = require('./src/llm'); // LLM status

// ============ Configuration ============
const PORT = Number(process.env.PORT) || 9876;
const DASHBOARD_TOKEN = process.env.DASHBOARD_TOKEN || '';

// MIME types for static serving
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
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

// ============ Helper: serve static file from public/ ============
function serveStatic(req, res, filePath, ext) {
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    fs_read.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('File not found', 'utf-8');
      } else {
        res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
        res.end(content, 'utf-8');
      }
    });
  } catch (e) {
    res.writeHead(500);
    res.end('Server error', 'utf-8');
  }
}

// ============ Main HTTP server ============
const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Handle OPTIONS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsed.pathname) || '/';

  // Route: /api/* → apiRoute handler, else → static file
  if (pathname.startsWith('/api/')) {
    apiRoute(req, res);
  } else {
    // Normalize: / → /index.html
    let p = (pathname === '/' ? '/index.html' : pathname);
    // Security: block path traversal
    if (p.includes('..') || p.match(/\|/)) {
      res.writeHead(403);
      res.end('Forbidden', 'utf-8');
      return;
    }
    // Remove trailing slash for files
    if (p !== '/' && p.endsWith('/')) p = p.slice(0, -1);
    const fullPath = pathMod.join(__dirname, 'public', p);
    const ext = pathMod.extname(p) || '.html';
    serveStatic(req, res, fullPath, ext);
  }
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
    console.warn(`⚠️ Port ${currentPort} is in use. Trying port ${currentPort + 1}...`);
    currentPort++;
    startServer(currentPort);
  } else {
    console.error(`❌ Could not start server: ${err.message}`);
    process.exit(1);
  }
});

server.on('listening', () => {
  const boundPort = server.address().port;
  console.log(`▶️ Kaydeva Chatbot server running at http://localhost:${boundPort}`);
  console.log(`🌐 Multilingual supported: EN AR ar-LB ar-KH FR DE`);
  console.log(`🤖 LLM integration: ${llmConfigured ? 'enabled (OpenAI key set)' : 'disabled (RAG only)'}`);
  console.log(`📁 Data directory: ./data/kaydeva.db`);
});

startServer(currentPort);

// Keep reference for potential hot-reload
module.exports = { server, db };