'use strict';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://eqizxrhutpkcizopbvrr.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ';

let configured = Boolean(SUPABASE_URL && SUPABASE_KEY);

const nowISO = () => new Date().toISOString();

const headers = () => ({
  'apikey': SUPABASE_KEY,
  'Authorization': `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json'
});

/**
 * Generic POST/upsert to Supabase REST API
 */
const postToSupabase = async (table, payload, options = {}) => {
  if (!configured) return { success: false, error: 'Supabase credentials not configured' };
  try {
    const h = {
      ...headers(),
      'Prefer': options.upsert ? 'resolution=merge-duplicates,return=representation' : 'return=representation'
    };

    let url = `${SUPABASE_URL}/rest/v1/${table}`;
    if (options.upsert && options.onConflict) {
      url += `?on_conflict=${options.onConflict}`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: h,
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`[Supabase ${table} warning ${res.status}]:`, errText);
      return { success: false, status: res.status, error: errText };
    }
    const data = await res.json();
    return { success: true, data: Array.isArray(data) ? data[0] : data };
  } catch (e) {
    console.error(`[Supabase ${table} error]:`, e.message);
    return { success: false, error: e.message };
  }
};

/**
 * Generic GET from Supabase REST API
 * @param {string} table - Table name
 * @param {object} options - { select, filters, order, limit }
 */
const getFromSupabase = async (table, options = {}) => {
  if (!configured) return [];
  try {
    const params = new URLSearchParams();
    params.set('select', options.select || '*');
    if (options.filters) {
      for (const [k, v] of Object.entries(options.filters)) {
        params.set(k, v);
      }
    }
    if (options.order) params.set('order', options.order);
    if (options.limit) params.set('limit', options.limit);

    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params.toString()}`, {
      method: 'GET',
      headers: { ...headers(), 'Prefer': 'return=representation' }
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`[Supabase GET ${table} warning ${res.status}]:`, errText);
      return [];
    }
    return await res.json();
  } catch (e) {
    console.error(`[Supabase GET ${table} error]:`, e.message);
    return [];
  }
};

/**
 * Generic PATCH to Supabase REST API
 */
const patchToSupabase = async (table, payload, filters) => {
  if (!configured) return { success: false, error: 'Supabase credentials not configured' };
  try {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) {
      params.set(k, v);
    }

    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params.toString()}`, {
      method: 'PATCH',
      headers: { ...headers(), 'Prefer': 'return=minimal' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`[Supabase PATCH ${table} warning ${res.status}]:`, errText);
      return { success: false, status: res.status, error: errText };
    }
    return { success: true };
  } catch (e) {
    console.error(`[Supabase PATCH ${table} error]:`, e.message);
    return { success: false, error: e.message };
  }
};

// ─── CONVERSATIONS (maps to sessions) ─────────────────────────────

const getConversation = async (id) => {
  const rows = await getFromSupabase('conversations', {
    filters: { 'conversation_id': `eq.${id}` },
    limit: 1
  });
  return rows.length > 0 ? rows[0] : null;
};

const upsertConversation = async (data) => {
  const payload = { ...data };
  if (payload.id) {
    payload.conversation_id = payload.id;
    payload.user_id = payload.id;
    delete payload.id;
  }
  if (payload.started_at) {
    payload.timestamp = payload.started_at;
    delete payload.started_at;
  }
  return await postToSupabase('conversations', payload, {
    upsert: true,
    onConflict: 'conversation_id'
  });
};

const incrementConversationMessages = async (id) => {
  const conv = await getConversation(id);
  const count = conv ? (conv.total_messages || 0) + 1 : 1;
  return await patchToSupabase('conversations', { total_messages: count }, { 'conversation_id': `eq.${id}` });
};

// ─── MESSAGES ─────────────────────────────────────────────────────

const saveMessage = async ({ conversation_id, sender, content, timestamp, lang, emotion, emotion_intensity, intent, kb_score, escalated, channel, dialect, arabizi }) => {
  const payload = {
    conversation_id: conversation_id || 'anonymous_session',
    sender: sender === 'bot' ? 'agent' : (sender === 'user' ? 'user' : 'agent'),
    message: content || '',
    email: sender === 'user' ? 'client@kaydeva.com' : 'bot@kaydeva.com',
    name: sender === 'user' ? 'Client' : 'Kaydeva Bot',
    timestamp: timestamp || nowISO(),
    lang: lang || 'en',
    emotion: emotion || 'neutral',
    emotion_intensity: emotion_intensity || 0,
    intent: intent || 'question',
    kb_score: kb_score || 0,
    escalated: escalated || false,
    channel: channel || 'web',
    dialect: dialect || null,
    arabizi: arabizi || false,
  };
  return await postToSupabase('messages', payload);
};

const getMessages = async (conversationId, limit = 1000) => {
  return await getFromSupabase('messages', {
    filters: { 'conversation_id': `eq.${conversationId}` },
    order: 'timestamp.asc',
    limit: String(limit)
  });
};

// ─── ORDERS ───────────────────────────────────────────────────────

const saveOrder = async ({
  conversation_id, service, description, budget, deadline, contact, status = 'new', created_at
}) => {
  const payload = {
    conversation_id: conversation_id || 'anonymous_session',
    service: service || 'Custom Project',
    description: description || '',
    budget: budget || null,
    deadline: deadline || null,
    contact: contact || null,
    status: status || 'new',
    created_at: created_at || nowISO()
  };
  return await postToSupabase('orders', payload);
};

const getOrders = async (conversationId) => {
  if (conversationId) {
    return await getFromSupabase('orders', {
      filters: { 'conversation_id': `eq.${conversationId}` },
      order: 'created_at.desc'
    });
  }
  return await getFromSupabase('orders', { order: 'created_at.desc' });
};

const updateOrderStatus = async (orderId, status) => {
  return await patchToSupabase('orders', { status }, { 'id': `eq.${orderId}` });
};

// ─── ESCALATIONS ──────────────────────────────────────────────────

const saveEscalation = async ({
  conversation_id, question, reason, resolved = false, created_at
}) => {
  const payload = {
    conversation_id: conversation_id || 'anonymous_session',
    question: question || '',
    reason: reason || 'Agent unable to answer question accurately.',
    resolved: Boolean(resolved),
    created_at: created_at || nowISO()
  };
  return await postToSupabase('escalations', payload);
};

const getEscalations = async (conversationId) => {
  if (conversationId) {
    return await getFromSupabase('escalations', {
      filters: { 'conversation_id': `eq.${conversationId}` },
      order: 'created_at.desc'
    });
  }
  return await getFromSupabase('escalations', { order: 'created_at.desc' });
};

// ─── RATINGS ──────────────────────────────────────────────────────

const saveRating = async ({ session_id, stars, comment, points, badge, lang }) => {
  const payload = {
    session_id,
    stars,
    comment: comment || null,
    points: points || 0,
    badge: badge || '',
    lang: lang || 'en',
    created_at: nowISO()
  };
  return await postToSupabase('ratings', payload, { upsert: true });
};

const getRating = async (sessionId) => {
  const rows = await getFromSupabase('ratings', {
    filters: { 'session_id': `eq.${sessionId}` },
    limit: 1
  });
  return rows.length > 0 ? rows[0] : null;
};

const getRatings = async () => {
  return await getFromSupabase('ratings', { order: 'created_at.desc' });
};

// ─── EMAILS ───────────────────────────────────────────────────────

const logEmail = async (emailData) => {
  const payload = {
    type: emailData.type || 'order',
    subject: emailData.subject || '',
    body: emailData.body || '',
    recipient: emailData.recipient || '',
    status: 'pending',
    created_at: nowISO()
  };
  const result = await postToSupabase('emails', payload);
  return { id: result.data?.id || null, status: 'pending' };
};

const updateEmailStatus = async (emailId, status, error) => {
  const update = { status };
  if (error) update.error = error;
  return await patchToSupabase('emails', update, { 'id': `eq.${emailId}` });
};

const listEmails = async (limit = 50) => {
  return await getFromSupabase('emails', { order: 'created_at.desc', limit: String(limit) });
};

// ─── ANALYTICS ────────────────────────────────────────────────────

const sessionStats = async () => {
  const [chats, messages, orders, escalations, ratings] = await Promise.all([
    getFromSupabase('conversations', { select: 'id', limit: '10000' }),
    getFromSupabase('messages', { select: 'id', limit: '10000' }),
    getFromSupabase('orders', { select: 'id', limit: '10000' }),
    getFromSupabase('escalations', { select: 'id', limit: '10000' }),
    getFromSupabase('ratings', { select: 'stars', limit: '10000' })
  ]);

  const chatCount = chats.length;
  const messageCount = messages.length;
  const orderCount = orders.length;
  const escalationCount = escalations.length;

  const starsArr = ratings.filter(r => r.stars > 0).map(r => r.stars);
  const avgRating = starsArr.length > 0
    ? parseFloat((starsArr.reduce((a, b) => a + b, 0) / starsArr.length).toFixed(1))
    : 0;
  const conversionRate = chatCount > 0 ? ((orderCount / chatCount) * 100).toFixed(1) : '0';

  return {
    chats: chatCount,
    messages: messageCount,
    orders: orderCount,
    escalations: escalationCount,
    avgRating,
    conversionRate
  };
};

const topQuestions = async (limit = 10) => {
  const all = await getFromSupabase('messages', {
    select: 'content,lang,sender',
    filters: { 'sender': 'eq.user' },
    limit: '10000'
  });

  const freq = {};
  for (const m of all) {
    if (!m.content) continue;
    const key = `${m.content}|||${m.lang || 'en'}`;
    freq[key] = (freq[key] || 0) + 1;
  }

  return Object.entries(freq)
    .map(([key, count]) => {
      const [content, lang] = key.split('|||');
      return { content, lang, freq: count };
    })
    .sort((a, b) => b.freq - a.freq)
    .slice(0, limit);
};

const getContacts = async () => {
  const [orders, messages] = await Promise.all([
    getFromSupabase('orders', {
      select: 'conversation_id,contact,service,lang,created_at',
      filters: { 'contact': 'not.is.null' },
      order: 'created_at.desc'
    }),
    getFromSupabase('messages', {
      select: 'conversation_id,content,lang,created_at,sender',
      filters: { 'sender': 'eq.user' },
      order: 'created_at.desc',
      limit: '10000'
    })
  ]);

  const contactMap = new Map();

  for (const o of orders) {
    if (o.contact && !contactMap.has(o.conversation_id)) {
      contactMap.set(o.conversation_id, {
        session_id: o.conversation_id,
        contact: o.contact,
        source: 'order',
        service: o.service || '-',
        lang: o.lang || 'en',
        created_at: o.created_at
      });
    }
  }

  for (const m of messages) {
    if (!contactMap.has(m.conversation_id) && m.content) {
      const raw = m.content.replace(/^Consultation request:\s*/i, '').trim();
      if (raw && raw.toLowerCase() !== 'skip' && raw.includes('@')) {
        contactMap.set(m.conversation_id, {
          session_id: m.conversation_id,
          contact: raw,
          source: 'consultation',
          service: '-',
          lang: m.lang || 'en',
          created_at: m.created_at
        });
      }
    }
  }

  return Array.from(contactMap.values()).sort((a, b) =>
    new Date(b.created_at) - new Date(a.created_at)
  );
};

// ─── STUBS for extra Supabase tables (optional sync) ─────────────

const saveServiceInquiry = async (data) => {
  return await postToSupabase('service_inquiries', data);
};

const saveLead = async (data) => {
  return await postToSupabase('leads', data);
};

const savePricingRequest = async (data) => {
  return await postToSupabase('pricing_requests', data);
};

module.exports = {
  SUPABASE_URL,
  SUPABASE_KEY,
  configured,
  nowISO,
  postToSupabase,
  getFromSupabase,
  patchToSupabase,
  saveConversation: upsertConversation,
  getConversation,
  incrementConversationMessages,
  saveMessage,
  getMessages,
  saveOrder,
  getOrders,
  updateOrderStatus,
  saveEscalation,
  getEscalations,
  saveRating,
  getRating,
  getRatings,
  logEmail,
  updateEmailStatus,
  listEmails,
  sessionStats,
  topQuestions,
  getContacts,
  saveServiceInquiry,
  saveLead,
  savePricingRequest
};
