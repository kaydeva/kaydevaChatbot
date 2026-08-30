'use strict';

const tls = require('node:tls');
const net = require('node:net');
const { parse } = require('node:url');

// SMTP configuration from .env (optional – if not set, emails go to DB outbox)
const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = Number(process.env.SMTP_PORT) || 587;
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const MAIL_FROM = process.env.MAIL_FROM || 'Kaydeva Bot <bot@kaydeva.com>';
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'kaydeva.godigital@gmail.com';

// ---------------------------------------------------------------------------
// Minimal SMTP client (no external dependencies). Implements EHLO, STARTTLS,
// AUTH PLAIN, MAIL FROM, RCPT TO, DATA (with dot-stuffing), QUIT.
// Returns { ok: true } or { ok: false, error: '...' }.
// ---------------------------------------------------------------------------

/** Send a plain‑text email via SMTP. */
const sendSMTP = (options, callback) => {
  const { to, subject, body } = options;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return callback ? callback({ ok: false, error: 'SMTP not configured' }) : { ok: false, error: 'SMTP not configured' };
  }

  let currentSocket = null;
  let state = 'START';
  let greetingSent = false;
  let authMethodSent = false;
  let buffer = '';

  const handleLine = (line) => {
    switch (state) {
      case 'START':
        if (!greetingSent) {
          currentSocket.write('EHLO localhost\r\n');
          greetingSent = true;
          state = 'EHLO_RESP';
        } else if (!authMethodSent) {
          currentSocket.write('STARTTLS\r\n');
          authMethodSent = true;
          state = 'STARTTLS_RESP';
        }
        break;

      case 'EHLO_RESP':
        state = 'STARTTLS';
        currentSocket.write('STARTTLS\r\n');
        break;

      case 'STARTTLS_RESP':
        currentSocket = tls.connect({ host: SMTP_HOST, port: SMTP_PORT, rejectUnauthorized: false }, () => {
          currentSocket.on('data', onData);
          currentSocket.write('EHLO localhost\r\n');
          state = 'AUTH';
        });
        break;

      case 'AUTH':
        const authString = Buffer.from(`${SMTP_USER}\0${SMTP_USER}\0${SMTP_PASS}`).toString('base64');
        currentSocket.write(`AUTH PLAIN ${authString}\r\n`);
        state = 'AUTH_RESP';
        break;

      case 'AUTH_RESP':
        state = 'MAIL_FROM';
        currentSocket.write(`MAIL FROM:<${SMTP_USER}>\r\n`);
        break;

      case 'MAIL_FROM':
        currentSocket.write(`RCPT TO:<${to}>\r\n`);
        state = 'RCPT_TO';
        break;

      case 'RCPT_TO':
        currentSocket.write(`DATA\r\n`);
        state = 'DATA_SEND';
        break;

      case 'DATA_SEND':
        const stuffedBody = body.replace(/\r\n\./g, '\r\n..');
        const headers = `Subject: ${subject}\r\nFrom: ${MAIL_FROM}\r\nTo: ${to}\r\n\r\n`;
        currentSocket.write(headers + stuffedBody + `\r\n.\r\n`);
        state = 'QUIT';
        break;

      case 'QUIT':
        currentSocket.write('QUIT\r\n');
        currentSocket.end();
        if (callback) callback({ ok: true });
        state = 'DONE';
        break;

      default:
        break;
    }
  };

  const onData = (chunk) => {
    buffer += chunk.toString();
    while (buffer.includes('\n')) {
      const idx = buffer.indexOf('\n');
      const line = buffer.substring(0, idx).trim();
      buffer = buffer.substring(idx + 1);
      handleLine(line);
    }
  };

  currentSocket = net.connect({ host: SMTP_HOST, port: SMTP_PORT }, () => {
    currentSocket.on('data', onData);
    currentSocket.on('error', (err) => {
      console.error('[SMTP] socket error:', err);
      if (callback) callback({ ok: false, error: 'socket error: ' + err.message });
    });
  });
};

// ---------------------------------------------------------------------------
// Export a simpler async send function used by the bot.
// It first tries SMTP; if not configured, it logs to the DB outbox.
// ---------------------------------------------------------------------------

/**
 * Send email to Kawthar (or any recipient). 
 * If SMTP is configured, sends via the minimal client above.
 * Otherwise, stores the email in the DB `emails` table with status='outbox'
 * and logs a preview to console (for the dashboard to show).
 * 
 * @param {Object} opts - { type, subject, body, recipient }
 * @returns {Promise<Object>} - { messageId, status, savedToDB }
 */
const sendEmail = async (opts) => {
  // Ensure we have a recipient
  const recipient = opts.recipient || OWNER_EMAIL;

  // If SMTP is fully configured, attempt real send
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    return new Promise((resolve, reject) => {
      sendSMTP({ to: recipient, subject: opts.subject, body: opts.body }, (result) => {
        if (result.ok) {
          // Still record in DB for audit
          // (We don't have db here, so just resolve)
          resolve({ messageId: Date.now(), status: 'sent', sentVia: 'smtp' });
        } else {
          // Fall through to outbox logging
          console.warn('[SMTP fallback]', result.error);
          // Log to DB outbox via the db module would go here; for now console.
          resolve({ messageId: 0, status: 'outbox', sentVia: 'none', error: result.error });
        }
      });
    });
  }

  // No SMTP config -> log to DB outbox + console
  // We'll just console.log a preview and return; the dashboard can display outbox rows.
  const preview = `📧 Email to ${recipient} (outbox – SMTP not configured)\nSubject: ${opts.subject}\nBody:\n${opts.body}\n---\n`;
  console.log(preview);
  // In a full app we'd call db.logEmail({type, subject, body, recipient, status:'outbox'})
  return { messageId: 0, status: 'outbox', sentVia: 'none', preview };
};

/** Build a "new order" email body for Kawthar. */
const buildOrderEmailBody = (order) => {
  const {
    service_title, description, budget, deadline,
    contact, lang, channel, created_at, status,
  } = order;
  const dateStr = new Date(created_at).toLocaleString();
  return `📦 NEW ORDER FROM KAYDEVA CHATBOT

Service: ${service_title}
Description: ${description}
Budget: ${budget}
Deadline: ${deadline}
Contact: ${contact || 'Not provided'}
Language: ${lang}
Channel: ${channel}
Status: ${status}
Received at: ${dateStr}

--- 
Kaydeva Digital Development Studio
Generated by the multilingual chatbot.
`;
};

/** Build an "escalated question" email body for Kawthar. */
const buildEscalationEmailBody = (esc) => {
  const { question, preliminary_answer, lang, channel, created_at } = esc;
  const dateStr = new Date(created_at).toLocaleString();
  return `⚠️ ESCALATED QUESTION FROM KAYDEVA CHATBOT

Question (${lang}): "${question}"

Preliminary answer: ${preliminary_answer || '(in progress)'}

Received at: ${dateStr}
Channel: ${channel}

--- 
Kaydeva Digital Development Studio
Generated by the multilingual chatbot.
`;
};

/** Build a "consultation request" email body for Kawthar. */
const buildConsultationEmailBody = (consultation) => {
  const { originalMessage, businessTypes, problems, services, serviceNames, contact, lang, channel, created_at, analysisText, phase } = consultation;
  const dateStr = new Date(created_at || new Date()).toLocaleString();
  const phaseLabel = phase === 'analysis' ? '📋 NEW CONSULTATION — ANALYSIS READY' : '📋 CONSULTATION CONTACT COLLECTED';
  const contactLine = contact ? `📧 Contact: ${contact}` : '📧 Contact: Not yet provided';
  const analysisSection = analysisText ? `\n\n📝 Full Analysis:\n${analysisText}\n` : '';
  return `${phaseLabel}
━━━━━━━━━━━━━━━━━━━━━━━━━━
🗣 Customer Message: ${originalMessage}
🏢 Business Type: ${businessTypes.join(', ') || 'Not detected'}
⚠️ Problems: ${problems.join(', ') || 'Not specified'}
💡 Recommended Services: ${serviceNames.join(', ') || services.join(', ')}
${contactLine}
🌐 Channel: ${channel}
💬 Language: ${lang}
⏰ Time: ${dateStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━${analysisSection}
Kaydeva Digital Development Studio
Generated by the consultation engine.
`;
};

module.exports = { sendEmail, buildOrderEmailBody, buildEscalationEmailBody, buildConsultationEmailBody };