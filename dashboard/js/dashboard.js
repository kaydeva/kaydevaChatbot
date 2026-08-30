'use strict';

const SUPABASE_URL = window.__SUPABASE_URL__ || 'https://eqizxrhutpkcizopbvrr.supabase.co';
const SUPABASE_KEY = window.__SUPABASE_KEY__ || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ';

const getHeaders = () => ({
  'apikey': SUPABASE_KEY,
  'Authorization': `Bearer ${SUPABASE_KEY}`
});

// --- Elements ---
const statChatsNum = document.getElementById('statChatsNum');
const statMessagesNum = document.getElementById('statMessagesNum');
const statOrdersNum = document.getElementById('statOrdersNum');
const statEscNum = document.getElementById('statEscNum');
const statAvgRatingNum = document.getElementById('statAvgRatingNum');
const statConvNum = document.getElementById('statConvNum');

const questionsList = document.getElementById('questionsList');
const ordersTable = document.getElementById('ordersTable');
const escalationsList = document.getElementById('escalationsList');
const ratingsGrid = document.getElementById('ratingsGrid');

// --- Render stats ---
const renderStats = (data) => {
  if (!data) return;
  statChatsNum.textContent = data.chats || 0;
  statMessagesNum.textContent = data.messages || 0;
  statOrdersNum.textContent = data.orders || 0;
  statEscNum.textContent = data.escalations || 0;
  statAvgRatingNum.textContent = data.avgRating || 0;
  const conv = data.conversionRate !== undefined ? `${data.conversionRate}%` : '0%';
  statConvNum.textContent = conv;
};

// --- Render top questions ---
const renderTopQuestions = (questions) => {
  questionsList.innerHTML = '';
  if (!questions || questions.length === 0) {
    questionsList.innerHTML = '<p class="stat-label" style="grid-column:1/-1;text-align:center;">No data yet</p>';
    return;
  }
  questions.forEach(q => {
    const row = document.createElement('div');
    row.className = 'esc-item';
    row.innerHTML = `<div class="esc-question">${escapeHtml(q.content || q)}</div><div class="esc-answer">${(q.freq || 0)} mentions</div>`;
    questionsList.appendChild(row);
  });
};

// --- Render orders ---
const renderOrders = (orders) => {
  ordersTable.innerHTML = '';
  if (!orders || orders.length === 0) {
    ordersTable.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-muted);">No orders yet</td></tr>';
    return;
  }
  orders.forEach(o => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(o.service_title || o.service || '-')}</td>
      <td title="${escapeHtml(o.description || '-')}">${o.description ? escapeHtml(o.description).slice(0, 30) + (o.description.length > 30 ? '…' : '') : '-'}</td>
      <td>${escapeHtml(o.budget || '-')}</td>
      <td>${escapeHtml(o.deadline || '-')}</td>
      <td>${escapeHtml(o.contact || '-')}</td>
      <td><span class="status-${o.status || 'new'}">${o.status || 'new'}</span></td>
      <td>${new Date(o.created_at).toLocaleString()}</td>
    `;
    ordersTable.appendChild(tr);
  });
};

// --- Render escalations ---
const renderEscalations = (escs) => {
  escalationsList.innerHTML = '';
  if (!escs || escs.length === 0) {
    escalationsList.innerHTML = '<p style="grid-column:1/-1;text-align:center;padding:20px;color:var(--text-muted);">No escalations yet</p>';
    return;
  }
  escs.forEach(e => {
    const div = document.createElement('div');
    div.className = 'esc-item';
    div.innerHTML = `<div class="esc-question">Q: ${escapeHtml(e.question)}</div><div class="esc-answer">Reason: ${escapeHtml(e.reason || e.preliminary_answer || '(pending)')} <span style="color:var(--primary);">(${e.lang || 'en'})</span></div>`;
    escalationsList.appendChild(div);
  });
};

// --- Render ratings ---
const renderRatings = (ratings) => {
  ratingsGrid.innerHTML = '';
  if (!ratings || ratings.length === 0) {
    ratingsGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;padding:20px;color:var(--text-muted);">No ratings yet</p>';
    return;
  }
  ratings.forEach(r => {
    const starHtml = Array.from({ length: r.stars || 0 }, (_, i) => `<span class="stars">★</span>`).join('');
    const div = document.createElement('div');
    div.className = 'rating-item';
    div.innerHTML = `
      ${starHtml}
      <span>${r.stars || 0}/5</span>
      <span style="color:var(--text-muted);">${escapeHtml(r.comment || '—')}</span>
    `;
    ratingsGrid.appendChild(div);
  });
};

// --- CSV Export helpers ---
const exportCSV = (rows, headers) => {
  if (!rows || rows.length === 0) return;
  const headerLine = headers.join(',').replace(/,/g, ',').replace(/"/g, '""');
  const dataLines = rows.map(row => {
    return headers.map(h => {
      const val = row[h] || '';
      // simple CSV escape
      return '"' + String(val).replace(/"/g, '""') + '"';
    }).join(',');
  });
  const csv = [headerLine, ...dataLines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'kaydeva_analytics.csv');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// --- Auto-refresh loop ---
let refreshInterval = null;

const fetchData = async () => {
  try {
    const headers = getHeaders();
    const [chatsResp, messagesResp, ordersResp, escResp, ratingsResp] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/conversations?select=conversation_id,rating,converted_to_order&limit=10000`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/messages?select=id&limit=10000`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc&limit=10000`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/escalations?select=*&order=created_at.desc&limit=10000`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/ratings?select=*&order=created_at.desc&limit=10000`, { headers }),
    ]);

    const chats = await chatsResp.json();
    const messages = await messagesResp.json();
    const orders = await ordersResp.json();
    const escalations = await escResp.json();
    const ratings = await ratingsResp.json();

    // Calculate stats
    const chatCount = chats.length;
    const messageCount = messages.length;
    const orderCount = orders.length;
    const escalationCount = escalations.filter(e => !e.resolved).length;

    const starRatings = ratings.filter(r => r.stars > 0).map(r => r.stars);
    const avgRating = starRatings.length > 0
      ? parseFloat((starRatings.reduce((a, b) => a + b, 0) / starRatings.length).toFixed(1))
      : 0;

    const conversionRate = chatCount > 0 ? ((orderCount / chatCount) * 100).toFixed(1) : '0';

    const stats = {
      chats: chatCount,
      messages: messageCount,
      orders: orderCount,
      escalations: escalationCount,
      avgRating,
      conversionRate
    };

    // Calculate top questions from user messages
    const userMessagesResp = await fetch(`${SUPABASE_URL}/rest/v1/messages?select=message,sender&sender=eq.user&limit=2000`, { headers });
    let topQuestions = [];
    if (userMessagesResp.ok) {
      const userMessages = await userMessagesResp.json();
      const freq = {};
      for (const m of userMessages) {
        if (!m.message) continue;
        const cleanContent = m.message.trim();
        freq[cleanContent] = (freq[cleanContent] || 0) + 1;
      }
      topQuestions = Object.entries(freq)
        .map(([content, count]) => ({ content, freq: count }))
        .sort((a, b) => b.freq - a.freq)
        .slice(0, 10);
    }

    renderStats(stats);
    renderTopQuestions(topQuestions);
    renderOrders(orders);
    renderEscalations(escalations);
    renderRatings(ratings);
  } catch (e) {
    console.error('Dashboard fetch error:', e);
  }
};

const startAutoRefresh = () => {
  refreshInterval = setInterval(fetchData, 10000);
};

// --- Init on page load ---
document.addEventListener('DOMContentLoaded', async () => {
  await fetchData();
  startAutoRefresh();

  // Export buttons
  document.querySelectorAll('.btn-export').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      const headers = getHeaders();
      if (type === 'orders') {
        fetch(`${SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc`, { headers })
          .then(r => r.json())
          .then(data => {
            exportCSV(data || [], ['id', 'service', 'description', 'budget', 'deadline', 'contact', 'status', 'created_at']);
          });
      }
      if (type === 'escalations') {
        fetch(`${SUPABASE_URL}/rest/v1/escalations?select=*&order=created_at.desc`, { headers })
          .then(r => r.json())
          .then(data => {
            exportCSV(data || [], ['id', 'question', 'reason', 'resolved', 'created_at']);
          });
      }
      if (type === 'ratings') {
        fetch(`${SUPABASE_URL}/rest/v1/ratings?select=*&order=created_at.desc`, { headers })
          .then(r => r.json())
          .then(data => {
            exportCSV(data || [], ['stars', 'comment', 'badge', 'points', 'created_at', 'lang']);
          });
      }
    });
  });
});

// Utility: escape HTML
const escapeHtml = (text) => {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};