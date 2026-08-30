'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const qs = require('node:querystring');

// Import our modules
const db = require('./db');
const { detectLang } = require('./i18n');
const bot = require('./bot');

// Configuration
const DASHBOARD_TOKEN = process.env.DASHBOARD_TOKEN || '';
const PORT = Number(process.env.PORT) || 3000;
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'kaydeva.godigital@gmail.com';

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

// Serve static files from public/
const serveStatic = (res, filePath, ext) => {
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  try {
    fs.readFile(filePath, (err, content) => {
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
};

// Parse body as JSON (for JSON API) or urlencoded (for webhooks)
const parseBody = (req) => {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        const json = JSON.parse(data);
        resolve(json);
      } catch (e) {
        try {
          const parsed = qs.parse(data);
          resolve(parsed);
        } catch (err) {
          resolve({ raw: data });
        }
      }
    });
    req.on('error', reject);
  });
};

// Route handler dispatcher
const route = (req, res) => {
  // CORS headers for widget/cross-origin
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  // Handle OPTIONS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;
  let query = parsedUrl.searchParams;

  // Allow token-protected dashboard routes
  const isDashboardProtected = (p) => DASHBOARD_TOKEN && p.startsWith('/dashboard/') && !p.includes('token=');
  if (DASHBOARD_TOKEN && isDashboardProtected(pathname)) {
    // Check token in query or header
    const token = query.get('token') || (req.headers.authorization || '').replace('Bearer ', '');
    if (token !== DASHBOARD_TOKEN) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid dashboard token' }));
      return;
    }
  }

  // Route based on method + pathname
  // ---- Health ----
  if (pathname === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
    return;
  }

  // ---- Chat endpoint ----
  if (pathname === '/api/chat' && (req.method === 'POST')) {
    parseBody(req).then(body => handleChat(body))
      .then(result => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      })
      .catch(err => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    return;
  }

  // ---- Suggestions endpoint ----
  if (pathname === '/api/suggestions' && req.method === 'GET') {
    const lang = query.get('lang') || 'en';
    // Return multilingual suggestions based on lang
    const suggestions = {
      en: [
        { label: 'What services do you offer?', value: 'what services do you offer' },
        { label: 'I want to order a website', value: 'i want to order a website' },
        { label: 'I want to build an AI agent', value: 'i want to build an ai agent' },
        { label: 'Who is Kaydeva?', value: 'who is kaydeva' },
      ],
      ar: [
        { label: 'ماذا تقدمين من خدمات؟', value: 'ماذا تقدمين من خدمات؟' },
        { label: 'أريد طلب موقع', value: 'أريد طلب موقع' },
        { label: 'أريد بناء شات بوت ذكي', value: 'أريد بناء شات بوت ذكي' },
        { label: 'من هي كيديفا؟', value: 'من هي كيديفا؟' },
      ],
      'ar-LB': [
        { label: 'شو الخدمات اللي بتقدموها؟', value: 'شو الخدمات اللي بتقدموها؟' },
        { label: 'بدي أطلب موقع', value: 'بدي أطلب موقع' },
        { label: 'بدي أبني شات بوت', value: 'بدي أبني شات بوت' },
        { label: 'مين هي Kaydeva؟', value: 'مين هي Kaydeva؟' },
      ],
      'ar-KH': [
        { label: 'شنو الخدمات اللي تقدمونها؟', value: 'شنو الخدمات اللي تقدمونها؟' },
        { label: 'أبي أطلب موقع', value: 'أبي أطلب موقع' },
        { label: 'أبي أبني شات بوت', value: 'أبي أبني شات بوت' },
        { label: 'منو Kaydeva؟', value: 'منو Kaydeva؟' },
      ],
      fr: [
        { label: 'Quels services proposez-vous ?', value: 'Quels services proposez-vous ?' },
        { label: 'Je veux commander un site', value: 'Je veux commander un site' },
        { label: 'Je veux créer un agent IA', value: 'Je veux créer un agent IA' },
        { label: 'Qui est Kaydeva ?', value: 'Qui est Kaydeva ?' },
      ],
      de: [
        { label: 'Welche Dienstleistungen bieten Sie an?', value: 'Welche Dienstleistungen bieten Sie an?' },
        { label: 'Ich möchte eine Website bestellen', value: 'Ich möchte eine Website bestellen' },
        { label: 'Ich möchte einen KI-Assistenten', value: 'Ich möchte einen KI-Assistenten' },
        { label: 'Wer ist Kaydeva?', value: 'Wer ist Kaydeva?' },
      ],
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ suggestions: suggestions[lang] || suggestions.en }));
    return;
  }

  // ---- Analytics endpoint ----
  if (pathname === '/api/analytics' && req.method === 'GET') {
    (async () => {
      const stats = await db.sessionStats();
      const topQuestions = await db.topQuestions(10);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ stats, topQuestions }));
    })();
    return;
  }

  // ---- Orders list (dashboard) ----
  if (pathname === '/api/orders' && req.method === 'GET') {
    (async () => {
      const all = (await db.getOrders()).map(o => ({
        id: o.id,
        service_title: o.service,
        description: o.description,
        budget: o.budget,
        deadline: o.deadline,
        contact: o.contact,
        status: o.status,
        lang: o.lang,
        created_at: o.created_at,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ orders: all }));
    })();
    return;
  }

  // ---- Escalations list ----
  if (pathname === '/api/escalations' && req.method === 'GET') {
    (async () => {
      const all = (await db.getEscalations()).map(e => ({
        id: e.id,
        question: e.question,
        preliminary_answer: e.reason,
        category: e.reason,
        lang: e.lang,
        status: e.resolved ? 'resolved' : 'open',
        created_at: e.created_at,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ escalations: all }));
    })();
    return;
  }

  // ---- Ratings list ----
  if (pathname === '/api/ratings' && req.method === 'GET') {
    (async () => {
      const all = await db.getRatings();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ratings: all }));
    })();
    return;
  }

  // ---- User Contacts list (dashboard) ----
  if (pathname === '/api/contacts' && req.method === 'GET') {
    (async () => {
      const all = await db.getContacts();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ contacts: all }));
    })();
    return;
  }

// ---- Rating submission ----
  if (pathname === '/api/rating' && req.method === 'POST') {
    (async () => {
      let body;
      try {
        body = await parseBody(req);
        const result = await db.saveRating(body.session_id, { stars: body.stars, comment: body.comment, lang: body.lang });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, points: result.points, badge: result.badge }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    })();
    return;
  }

  // ---- Whats webhook stub (Meta/Twilio) ----
  if (pathname === '/api/channels/whatsapp' && req.method === 'POST') {
    (async () => {
      let body;
      try {
        body = await parseBody(req);
        if (!body || (body.Body && body.From)) {
          // Twilio-style: process incoming SMS/WA message
          const response = await bot.handleMessage({ sessionId: body.SessionId || 'wa_' + Date.now(), channel: 'whatsapp', text: body.Body || '' });
          // Respond with JSON
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ type: 'whatsapp', ...response }));
        } else if (body.sender && body.message_text) {
          // Meta Facebook format
          const response = await bot.handleMessage({ sessionId: body.sender || 'fb_' + Date.now(), channel: 'messenger', text: body.message_text });
          // Respond with JSON
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ type: 'messenger', ...response }));
        } else {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Unsupported WhatsApp webhook format' }));
        }
      } catch (err) {
        console.error('[WhatsApp webhook error]', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    })();
    return;
  }

  if (pathname === '/api/channels/messenger' && req.method === 'GET') {
    // Meta verify token
    const hubMode = query.get('hub.mode');
    const hubChallenge = query.get('hub.challenge');
    const hubVerifyToken = query.get('hub.verify_token');
    if (hubMode === 'subscribe' && hubVerifyToken === process.env.MESSENGER_VERIFY_TOKEN) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(hubChallenge);
    } else {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid verify token' }));
    }
    return;
  }

  if (pathname === '/api/channels/messenger' && req.method === 'POST') {
    (async () => {
      let body;
      try {
        body = await parseBody(req);
        if (body.entry) {
          // Process messaging webhook entries
          const entries = body.entry;
          for (const entry of entries) {
            const changes = entry.changes || [];
            for (const change of changes) {
              const value = change.value || {};
              if (value.messages) {
                const message = value.messages[0];
                const sender = message.sender;
                const text = message.text && message.text.body;
                if (sender && text) {
                  const response = await bot.handleMessage({ sessionId: sender, channel: 'messenger', text });
                  // In a real deployment we'd send reply via Graph API
                  // For now just log and return JSON
                  console.log(`[Messenger] From ${sender}: ${text} ->`, response);
                }
              }
            }
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'processed' }));
      } catch (err) {
        console.error('[Messenger webhook error]', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    })();
    return;
  }

  // ---- Default 404 ----
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
};

// ---- Chat handler ----
const handleChat = async (reqBody) => {
  const { sessionId, channel = 'web', text, lang } = reqBody || {};
  if (!text) throw new Error('Missing text in chat request');

  const result = await bot.handleMessage({ sessionId: sessionId || `tmp_${Date.now()}`, channel, text, lang });
  return result;
};

// ---- Start not needed; server is created in server.js ----
module.exports = { route };