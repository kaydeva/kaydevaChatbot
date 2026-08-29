'use strict';

// Client-side: Kaydeva Chatbot UI logic
import { capitalizeFirst } from './utils.js';

// --- State ---
let currentLang = 'auto'; // 'en'|'ar'|'ar-LB'|'ar-KH'|'fr'|'de'
let lastDetectedLang = 'en';
let sessionId = `web_${Date.now()}`;
let userEmotion = 'neutral';
let selectedStars = 5;

// --- Helper: Client language detection (lightweight hint for server) ---
const detectLangUI = (text) => {
  if (!text) return { lang: 'en' };
  if (/[\u0600-\u06FF]/.test(text)) return { lang: 'ar' };
  if (/\b(bonjour|salut|merci|combien|prix|service|je|vous|creer|site)\b/i.test(text)) return { lang: 'fr' };
  if (/\b(hallo|danke|gut|preis|kosten|hilfe|ich|möchte|bitte)\b/i.test(text)) return { lang: 'de' };
  return { lang: 'en' };
};

// --- Multilingual suggestion chips ---
const SUGGESTIONS = {
  en: ['What services do you offer?', 'I want to order a website', 'I want to build an AI agent', 'Who is Kaydeva?'],
  ar: ['ماذا تقدمين من خدمات؟', 'أريد طلب موقع', 'أريد بناء شات بوت ذكي', 'من هي كيديفا؟'],
  'ar-LB': ['شو الخدمات اللي بتقدموها؟', 'بدي أطلب موقع', 'بدي أبني شات بوت', 'مين هي Kaydeva؟'],
  'ar-KH': ['شنو الخدمات اللي تقدمونها؟', 'أبي أطلب موقع', 'أبي أبني شات بوت', 'منو Kaydeva؟'],
  fr: ['Quels services proposez-vous ?', 'Je veux commander un site web', 'Je veux créer un agent IA', 'Qui est Kaydeva ?'],
  de: ['Welche Dienstleistungen bieten Sie an?', 'Ich möchte eine Website bestellen', 'Ich möchte einen KI-Assistenten', 'Wer ist Kaydeva?'],
};
const getSuggestionsForLang = (lang) => SUGGESTIONS[lang] || SUGGESTIONS.en;

// --- DOM Elements ---
let chatCard, messages, userInput, sendBtn, suggestions, endChatBtn;
let ratingModal, starSpans, ratingComment, cancelRating, submitRating;

document.addEventListener('DOMContentLoaded', () => {
  chatCard = document.getElementById('chatCard');
  messages = document.getElementById('messages');
  userInput = document.getElementById('userInput');
  sendBtn = document.getElementById('sendBtn');
  suggestions = document.getElementById('suggestions');
  endChatBtn = document.getElementById('endChatBtn');
  ratingModal = document.getElementById('ratingModal');
  starSpans = document.querySelectorAll('#starRating span');
  ratingComment = document.getElementById('ratingComment');
  cancelRating = document.getElementById('cancelRating');
  submitRating = document.getElementById('submitRating');

  // Initial suggestions (English by default, updated after first response)
  renderSuggestions(getSuggestionsForLang('en'));

  // Setup send listener
  if (sendBtn) sendBtn.addEventListener('click', sendMessage);
  if (userInput) {
    userInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
  }

  // Setup rating modal listeners
  setupRatingStars();
  if (cancelRating) cancelRating.addEventListener('click', hideRatingModal);
  if (submitRating) submitRating.addEventListener('click', handleRatingSubmit);
  if (endChatBtn) endChatBtn.addEventListener('click', showRatingModal);

  // Background effects
  initCanvasBackground();
});

// --- Auto language mode setter ---
const setLang = (lang) => {
  currentLang = lang;
  if (lang === 'ar' || (typeof lang === 'string' && lang.startsWith('ar-'))) {
    document.documentElement.classList.add('ar-mode');
  } else {
    document.documentElement.classList.remove('ar-mode');
  }
};

// --- Render suggestion chips ---
const renderSuggestions = (questions) => {
  if (!suggestions) return;
  suggestions.innerHTML = '';
  if (!questions || questions.length === 0) {
    suggestions.hidden = true;
    return;
  }
  suggestions.hidden = false;
  questions.forEach((q) => {
    const chipText = typeof q === 'string' ? q : (q.label || q.value);
    const chip = document.createElement('div');
    chip.className = 'suggestion-chip';
    chip.textContent = chipText;
    chip.addEventListener('click', () => {
      if (userInput) {
        userInput.value = chipText;
        sendMessage();
      }
    });
    suggestions.appendChild(chip);
  });
};

// --- Send message ---
const sendMessage = async () => {
  if (!userInput) return;
  const text = userInput.value.trim();
  if (!text) return;

  addMessageToUI(text, 'user', currentLang);
  userInput.value = '';
  userInput.focus();

  const langDetect = detectLangUI(text);
  const activeLang = currentLang === 'auto' ? langDetect.lang : currentLang;

  try {
    showTypingIndicator(true);
    const API_BASE = window.__BACKEND_URL__ || '';
    const resp = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, channel: 'web', text, lang: activeLang })
    });
    const data = await resp.json();
    showTypingIndicator(false);

    // Update lastDetectedLang from server response
    if (data.lang) {
      lastDetectedLang = data.lang;
    }

    repliesToData(data.replies);

    // Update suggestions in detected language
    if (data.replies) {
      const hasSuggestions = data.replies.some(r => r.type === 'suggestions');
      if (!hasSuggestions) {
        renderSuggestions(getSuggestionsForLang(lastDetectedLang));
      }
    }

    if (endChatBtn) endChatBtn.hidden = false;
  } catch (e) {
    showTypingIndicator(false);
    console.error('Send error:', e);
    addMessageToUI("Sorry, I'm having trouble reaching the server. Please try again.", 'bot', activeLang);
  }
};

// --- Add message to UI ---
const addMessageToUI = (content, role, lang) => {
  if (!messages) return;
  const placeholder = document.getElementById('chatPlaceholder');
  if (placeholder) {
    placeholder.style.display = 'none';
  }
  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${role}`;
  if (role === 'bot' && userEmotion && userEmotion !== 'neutral') {
    msgDiv.classList.add(userEmotion);
  }
  if (lang && (lang === 'ar' || lang.startsWith('ar-'))) {
    msgDiv.setAttribute('dir', 'rtl');
  } else {
    msgDiv.setAttribute('dir', 'ltr');
  }
  msgDiv.textContent = content;
  messages.appendChild(msgDiv);
  messages.scrollTop = messages.scrollHeight;
};

// --- Process API replies ---
const repliesToData = (replies) => {
  if (!replies || !Array.isArray(replies)) return;

  replies.forEach((reply, index) => {
    setTimeout(() => {
      if (reply.type === 'text') {
        addMessageToUI(reply.text, 'bot', lastDetectedLang);
        applyEmotionClass(reply.text);
      } else if (reply.type === 'suggestions') {
        renderSuggestions(reply.suggestions || []);
      } else if (reply.type === 'stars_request') {
        showRatingModal();
      }
    }, 400 * index);
  });
};

// --- Apply emotion-based styling ---
const applyEmotionClass = (text) => {
  if (!messages) return;
  const lower = text.toLowerCase();
  const botMsgs = messages.querySelectorAll('.message.bot');
  const lastBotMsg = botMsgs[botMsgs.length - 1];
  if (!lastBotMsg) return;

  if (lower.includes('recorded') || lower.includes('kathy will follow up') || lower.includes('سجلنا')) {
    lastBotMsg.classList.add('escalated');
  } else if (lower.includes('sorry') || lower.includes('آسف') || lower.includes('désolé')) {
    lastBotMsg.classList.add('urgent');
  } else if (lower.includes('🎉') || lower.includes('super') || lower.includes('رائع')) {
    lastBotMsg.classList.add('happy');
  }
};

// --- Typing indicator ---
const showTypingIndicator = (show) => {
  const typingIndicator = document.getElementById('typing');
  if (typingIndicator) typingIndicator.hidden = !show;
};

// --- Rating Modal Setup ---
const setupRatingStars = () => {
  if (!starSpans) return;
  starSpans.forEach((span, idx) => {
    span.addEventListener('click', () => {
      selectedStars = idx + 1;
      updateStarHighlight(selectedStars);
    });
    span.addEventListener('mouseenter', () => updateStarHighlight(idx + 1));
  });
  const starRatingEl = document.getElementById('starRating');
  if (starRatingEl) {
    starRatingEl.addEventListener('mouseleave', () => updateStarHighlight(selectedStars));
  }
  updateStarHighlight(selectedStars);
};

const updateStarHighlight = (starCount) => {
  if (!starSpans) return;
  starSpans.forEach((s, idx) => {
    if (idx < starCount) {
      s.style.color = '#f59e0b';
      s.style.transform = 'scale(1.2)';
    } else {
      s.style.color = '#4b5563';
      s.style.transform = 'scale(1.0)';
    }
  });
};

const showRatingModal = () => {
  if (ratingModal) ratingModal.hidden = false;
  if (ratingComment) ratingComment.focus();
};

const hideRatingModal = () => {
  if (ratingModal) ratingModal.hidden = true;
};

const handleRatingSubmit = async () => {
  const comment = ratingComment ? ratingComment.value.trim() : '';
  try {
    const API_BASE = window.__BACKEND_URL__ || '';
    const res = await fetch(`${API_BASE}/api/rating`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, stars: selectedStars, comment, lang: currentLang })
    });
    const data = await res.json();
    alert(`Thank you for your rating! ⭐ You earned ${data.points || (selectedStars * 10)} points! ${data.badge ? `Badge: ${data.badge}` : ''}`);
    hideRatingModal();
  } catch (e) {
    console.error('Rating submit error:', e);
    alert('Thank you for rating!');
    hideRatingModal();
  }
};

// --- Background Effects (Particle + Aurora Glow) ---
const initCanvasBackground = () => {
  const particleCanvas = document.getElementById('particleCanvas');
  if (!particleCanvas) return;
  const particleCtx = particleCanvas.getContext('2d');
  let particles = [];

  const resizeParticles = () => {
    particleCanvas.width = window.innerWidth;
    particleCanvas.height = window.innerHeight;
    particles = [];
    const total = Math.min(50, Math.floor(window.innerWidth / 25));
    for (let i = 0; i < total; i++) {
      particles.push({
        x: Math.random() * particleCanvas.width,
        y: Math.random() * particleCanvas.height,
        r: Math.random() * 2 + 0.5,
        dx: (Math.random() - 0.5) * 0.8,
        dy: (Math.random() - 0.5) * 0.8,
        opacity: Math.random() * 0.7 + 0.3
      });
    }
  };

  const animateParticles = () => {
    particleCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
    particles.forEach(p => {
      p.x += p.dx;
      p.y += p.dy;
      if (p.x < 0 || p.x > particleCanvas.width) p.dx *= -1;
      if (p.y < 0 || p.y > particleCanvas.height) p.dy *= -1;

      particleCtx.beginPath();
      particleCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      particleCtx.fillStyle = `rgba(99, 102, 241, ${p.opacity})`;
      particleCtx.fill();
    });
    requestAnimationFrame(animateParticles);
  };

  window.addEventListener('resize', resizeParticles);
  resizeParticles();
  animateParticles();
};

const utils = { capitalizeFirst };
export { utils, currentLang, setLang, sessionId, addMessageToUI, repliesToData, showTypingIndicator, showRatingModal, hideRatingModal };