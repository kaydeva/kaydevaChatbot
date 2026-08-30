'use strict';

const supabase = require('./supabase');

const nowISO = () => new Date().toISOString();

module.exports = {
  nowISO,

  // ─── SESSIONS (maps to conversations table) ──────────────────────

  getSession: async (sessionId) => {
    const row = await supabase.getConversation(sessionId);
    if (!row) {
      const newId = sessionId || `session_${nowISO()}`;
      await supabase.saveConversation({
        id: newId,
        started_at: nowISO(),
        total_messages: 0,
        language: 'en'
      });
      return { id: newId, channel: 'web', lang: 'auto', created_at: nowISO(), message_count: 0 };
    }
    return {
      id: row.id,
      channel: row.channel || 'web',
      lang: row.language || 'auto',
      created_at: row.created_at || row.started_at,
      message_count: row.total_messages || 0
    };
  },

  updateSession: async (sessionId, patch) => {
    const update = {};
    if (patch.lang) update.language = patch.lang;
    if (patch.channel) update.channel = patch.channel;
    if (patch.message_count !== undefined) update.total_messages = patch.message_count;
    if (Object.keys(update).length > 0) {
      await supabase.patchToSupabase('conversations', update, { 'conversation_id': `eq.${sessionId}` });
    }
    return await module.exports.getSession(sessionId);
  },

  incrementMessages: async (sessionId) => {
    await supabase.incrementConversationMessages(sessionId);
  },

  // ─── MESSAGES ─────────────────────────────────────────────────────

  addMessage: async (sessionId, { role, content, lang, emotion, intent, kb_score, escalated, channel, dialect, arabizi }) => {
    const ts = nowISO();

    await supabase.saveMessage({
      conversation_id: sessionId,
      sender: role === 'user' ? 'user' : 'agent',
      content,
      timestamp: ts,
      lang: lang || 'en',
      emotion: emotion || 'neutral',
      emotion_intensity: 0,
      intent: intent || 'question',
      kb_score: kb_score || 0,
      escalated: escalated || false,
      channel: channel || 'web',
      dialect: dialect || null,
      arabizi: arabizi || false,
    });

    const sessionRow = await supabase.getConversation(sessionId);
    const totalCount = sessionRow ? (sessionRow.total_messages || 0) : 1;

    await supabase.saveConversation({
      id: sessionId,
      total_messages: totalCount,
      language: lang || (sessionRow && sessionRow.language) || 'en',
      main_intent: intent === 'pricing' ? 'pricing' : (intent && intent.includes('order') ? 'order' : 'service'),
      ended_at: ts
    }).catch(e => console.warn('[Supabase Conv Sync Warn]', e.message));

    return null;
  },

  getMessages: async (sessionId, limit) => {
    return await supabase.getMessages(sessionId, limit || 1000);
  },

  // ─── ORDERS ───────────────────────────────────────────────────────

  createOrder: async (sessionId, { service_title, description, budget, deadline, contact, lang, channel }) => {
    const ts = nowISO();

    const result = await supabase.saveOrder({
      conversation_id: sessionId,
      service: service_title || 'Custom Solution',
      description: description || '',
      budget: budget || null,
      deadline: deadline || null,
      contact: contact || null,
      status: 'new',
      created_at: ts
    });

    await supabase.saveConversation({
      id: sessionId,
      main_intent: 'order',
      converted_to_order: true,
      success: true,
      summary: `Order created for ${service_title}. Deadline: ${deadline || 'N/A'}. Contact: ${contact || 'N/A'}. Budget: ${budget || 'N/A'}.`,
      ended_at: ts
    }).catch(e => console.warn('[Supabase Conv Sync Warn]', e.message));

    return {
      id: result.data?.id || null,
      service_title, description, budget, deadline, contact, lang, channel,
      status: 'new', created_at: ts
    };
  },

  getOrders: async (sessionId) => {
    return await supabase.getOrders(sessionId);
  },

  updateOrderStatus: async (orderId, status) => {
    return await supabase.updateOrderStatus(orderId, status);
  },

  // ─── ESCALATIONS ──────────────────────────────────────────────────

  createEscalation: async (sessionId, { question, preliminary_answer, category, lang, channel }) => {
    const ts = nowISO();

    const result = await supabase.saveEscalation({
      conversation_id: sessionId,
      question: question || '',
      reason: category || preliminary_answer || 'Agent could not answer question accurately.',
      resolved: false,
      created_at: ts
    });

    return {
      id: result.data?.id || null,
      question, preliminary_answer, category, lang, channel,
      status: 'open', created_at: ts
    };
  },

  getEscalations: async (sessionId) => {
    return await supabase.getEscalations(sessionId);
  },

  // ─── RATINGS ──────────────────────────────────────────────────────

  saveRating: async (sessionId, { stars, comment, lang }) => {
    const points = stars * 10 + (comment ? 10 : 0);
    let badge = '';
    if (points >= 90) badge = 'Diamond Ally 💎';
    else if (points >= 60) badge = 'Gold Voice 🥇';
    else if (points >= 30) badge = 'Silver Chat 🥈';
    else badge = 'Rising Star 🥉';

    await supabase.saveRating({
      session_id: sessionId,
      stars,
      comment: comment || null,
      points,
      badge,
      lang: lang || 'en'
    });

    await supabase.saveConversation({
      id: sessionId,
      rating: stars,
      summary: comment ? `User rated ${stars}/5 stars with comment: "${comment}"` : `User rated ${stars}/5 stars.`,
      ended_at: nowISO()
    }).catch(e => console.warn('[Supabase Rating Sync Warn]', e.message));

    return { points, badge };
  },

  getRating: async (sessionId) => {
    return await supabase.getRating(sessionId);
  },

  getRatings: async () => {
    return await supabase.getRatings();
  },

  // ─── EMAILS ───────────────────────────────────────────────────────

  logEmail: async (emailData) => {
    return await supabase.logEmail(emailData);
  },

  updateEmailStatus: async (emailId, status, error) => {
    return await supabase.updateEmailStatus(emailId, status, error);
  },

  listEmails: async (limit) => {
    return await supabase.listEmails(limit);
  },

  // ─── ANALYTICS ────────────────────────────────────────────────────

  sessionStats: async () => {
    return await supabase.sessionStats();
  },

  topQuestions: async (limit = 10) => {
    return await supabase.topQuestions(limit);
  },

  getContacts: async () => {
    return await supabase.getContacts();
  }
};
