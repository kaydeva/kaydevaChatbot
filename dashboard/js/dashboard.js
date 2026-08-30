'use strict';

const SUPABASE_URL = window.__SUPABASE_URL__ || 'https://eqizxrhutpkcizopbvrr.supabase.co';
const SUPABASE_KEY = window.__SUPABASE_KEY__ || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVxaXp4cmh1dHBrY2l6b3BidnJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NDE2MTAsImV4cCI6MjEwMTMxNzYxMH0.zw1cDJbkccd6IQxveEK_E_VK5N8Cs1Wi09hWDHunkmQ';
const API_BASE = window.__DASHBOARD_URL__ || '';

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

// --- Mini bar chart helper (CSS-only, no canvas) ---
const renderBarChart = (containerId, data, colorVar = '--primary') => {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) { container.innerHTML = '<p style="color:var(--text-muted);text-align:center;font-size:13px;">No data yet</p>'; return; }
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  entries.forEach(([label, value]) => {
    const pct = (value / maxVal) * 100;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;';
    row.innerHTML = `
      <span style="min-width:90px;text-align:right;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
      <div style="flex:1;height:20px;background:rgba(255,255,255,0.05);border-radius:4px;overflow:hidden;">
        <div style="height:100%;width:${pct}%;background:var(${colorVar});border-radius:4px;transition:width 0.5s ease;"></div>
      </div>
      <span style="min-width:30px;font-weight:600;color:var(--text);">${value}</span>
    `;
    container.appendChild(row);
  });
};

// --- Mini donut chart helper (CSS conic-gradient) ---
const renderDonut = (containerId, data, colors) => {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) { container.innerHTML = '<p style="color:var(--text-muted);text-align:center;font-size:13px;">No data yet</p>'; return; }
  const total = entries.reduce((s, e) => s + e[1], 0) || 1;
  let cumPct = 0;
  const gradientParts = [];
  const defaultColors = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899'];
  entries.forEach(([label, value], i) => {
    const pct = (value / total) * 100;
    const color = (colors && colors[i]) || defaultColors[i % defaultColors.length];
    gradientParts.push(`${color} ${cumPct}% ${cumPct + pct}%`);
    cumPct += pct;
  });
  const donutHtml = `
    <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
      <div style="width:100px;height:100px;border-radius:50%;background:conic-gradient(${gradientParts.join(',')});position:relative;">
        <div style="position:absolute;top:20%;left:20%;width:60%;height:60%;background:var(--bg);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;color:var(--text);">${total}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        ${entries.map(([label, value], i) => {
          const color = (colors && colors[i]) || defaultColors[i % defaultColors.length];
          const pct = ((value / total) * 100).toFixed(1);
          return `<div style="display:flex;align-items:center;gap:6px;font-size:12px;"><span style="width:10px;height:10px;border-radius:2px;background:${color};display:inline-block;"></span><span style="color:var(--text-muted);">${escapeHtml(label)}</span><span style="font-weight:600;color:var(--text);">${value} (${pct}%)</span></div>`;
        }).join('')}
      </div>
    </div>
  `;
  container.innerHTML = donutHtml;
};

// --- Line chart helper (CSS sparkline) ---
const renderLineChart = (containerId, data, label, color = '#6366f1') => {
  const container = document.getElementById(containerId);
  if (!container) return;
  const entries = Object.entries(data);
  if (entries.length === 0) { container.innerHTML = '<p style="color:var(--text-muted);text-align:center;font-size:13px;">No data yet</p>'; return; }
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  const barWidth = Math.max(100 / entries.length, 2);
  const bars = entries.map(([date, val]) => {
    const h = (val / maxVal) * 100;
    const day = date.slice(5);
    return `<div title="${date}: ${val}" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:80px;">
      <span style="font-size:9px;color:var(--text-muted);margin-bottom:2px;">${val}</span>
      <div style="width:100%;max-width:16px;height:${Math.max(h, 2)}%;background:${color};border-radius:2px 2px 0 0;transition:height 0.5s ease;"></div>
    </div>`;
  }).join('');
  container.innerHTML = `<div style="display:flex;align-items:flex-end;gap:2px;height:100px;padding-top:10px;">${bars}</div>
    <div style="display:flex;justify-content:space-between;font-size:9px;color:var(--text-muted);margin-top:4px;">
      <span>${entries[0]?.[0]?.slice(5) || ''}</span>
      <span>${entries[entries.length - 1]?.[0]?.slice(5) || ''}</span>
    </div>`;
};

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
  const headerLine = headers.join(',');
  const dataLines = rows.map(row => {
    return headers.map(h => {
      const val = row[h] || '';
      return '"' + String(val).replace(/"/g, '""') + '"';
    }).join(',');
  });
  const csv = [headerLine, ...dataLines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'kaydeva_export.csv');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// --- Fetch & render advanced analytics ---
const fetchAdvancedAnalytics = async () => {
  try {
    const resp = await fetch(`${API_BASE}/api/analytics/advanced`);
    if (!resp.ok) return;
    const data = await resp.json();

    // Performance metrics cards
    const el = (id) => document.getElementById(id);
    if (el('metricBotSuccess')) el('metricBotSuccess').textContent = data.botSuccessRate + '%';
    if (el('metricEscRate')) el('metricEscRate').textContent = data.totalConv > 0 ? ((data.totalEsc / data.totalConv) * 100).toFixed(1) + '%' : '0%';
    if (el('metricAvgMsgs')) el('metricAvgMsgs').textContent = data.avgMsgsPerConv;
    if (el('metricKbScore')) el('metricKbScore').textContent = data.avgKbScore;
    if (el('metricEscResolved')) el('metricEscResolved').textContent = data.escResolutionRate + '%';

    // Charts
    renderDonut('chartLangDist', data.langDist, ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4']);
    renderDonut('chartEmotionDist', data.emotionDist, ['#10b981', '#ef4444', '#f59e0b', '#8b5cf6', '#6366f1', '#06b6d4']);
    renderBarChart('chartServiceDist', data.serviceDist, '--primary');
    renderDonut('chartOrderStatus', data.orderStatusDist, ['#6366f1', '#f59e0b', '#10b981', '#ef4444']);
    renderDonut('chartChannelDist', data.channelDist, ['#6366f1', '#10b981', '#f59e0b']);
    renderDonut('chartIntentDist', data.intentDist, ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6']);
    renderBarChart('chartRatingDist', { '1 ★': data.ratingDist[1] || 0, '2 ★★': data.ratingDist[2] || 0, '3 ★★★': data.ratingDist[3] || 0, '4 ★★★★': data.ratingDist[4] || 0, '5 ★★★★★': data.ratingDist[5] || 0 }, '--accent');
    renderDonut('chartBadgeDist', data.badgeDist, ['#f59e0b', '#c0c0c0', '#cd7f32', '#6366f1']);
    renderBarChart('chartEscLang', data.escLangDist, '--danger');
    renderBarChart('chartMsgIntent', data.msgIntentDist, '--accent');

    // Time series
    renderLineChart('chartChatsOverTime', data.chatsByDay, 'Chats', '#6366f1');
    renderLineChart('chartOrdersOverTime', data.ordersByDay, 'Orders', '#10b981');
    renderLineChart('chartMsgsOverTime', data.msgsByDay, 'Messages', '#f59e0b');
  } catch (e) {
    console.error('Advanced analytics error:', e);
  }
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

    const chatCount = chats.length;
    const messageCount = messages.length;
    const orderCount = orders.length;
    const escalationCount = escalations.filter(e => !e.resolved).length;

    const starRatings = ratings.filter(r => r.stars > 0).map(r => r.stars);
    const avgRating = starRatings.length > 0
      ? parseFloat((starRatings.reduce((a, b) => a + b, 0) / starRatings.length).toFixed(1))
      : 0;

    const conversionRate = chatCount > 0 ? ((orderCount / chatCount) * 100).toFixed(1) : '0';

    const stats = { chats: chatCount, messages: messageCount, orders: orderCount, escalations: escalationCount, avgRating, conversionRate };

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

    // Also fetch advanced analytics
    await fetchAdvancedAnalytics();
  } catch (e) {
    console.error('Dashboard fetch error:', e);
  }
};

const startAutoRefresh = () => {
  refreshInterval = setInterval(fetchData, 30000);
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
          .then(data => exportCSV(data || [], ['id', 'service', 'description', 'budget', 'deadline', 'contact', 'status', 'created_at']));
      }
      if (type === 'escalations') {
        fetch(`${SUPABASE_URL}/rest/v1/escalations?select=*&order=created_at.desc`, { headers })
          .then(r => r.json())
          .then(data => exportCSV(data || [], ['id', 'question', 'reason', 'resolved', 'created_at']));
      }
      if (type === 'ratings') {
        fetch(`${SUPABASE_URL}/rest/v1/ratings?select=*&order=created_at.desc`, { headers })
          .then(r => r.json())
          .then(data => exportCSV(data || [], ['stars', 'comment', 'badge', 'points', 'created_at', 'lang']));
      }
    });
  });
});

const escapeHtml = (text) => {
  if (typeof text !== 'string') return '';
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
};
