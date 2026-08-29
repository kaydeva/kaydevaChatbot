'use strict';

// Config from process env (set in .env.example)
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const KAYDEVA_MODEL = process.env.KAYDEVA_MODEL || 'gpt-4o-mini';

let configured = false;
if (OPENAI_API_KEY) configured = true;

const langNames = { en: 'English', ar: 'Arabic', 'ar-LB': 'Lebanese Arabic', 'ar-KH': 'Khaleeji Arabic', fr: 'French', de: 'German' };

// Helper: make an HTTP request (supports both http and https URLs)
const makeRequest = (options, postData) => {
  return new Promise((resolve, reject) => {
    // Parse the URL to get hostname, path, etc.
    const parsed = new URL(options.url);
    const useHttps = parsed.protocol === 'https:';
    const opt = {
      hostname: parsed.hostname,
      port: parsed.port || (useHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Length': postData ? Buffer.byteLength(postData) : 0,
      },
    };

    if (useHttps) {
      opt.agent = new (require('node:https').Agent)({ rejectUnauthorized: false });
    }

    const req = require('node:' + (useHttps ? 'https' : 'http')).request(opt, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode, body: data, headers: res.headers });
      });
    });

    req.on('error', (e) => {
      reject(e);
    });

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
};

const chatCompletion = async (systemPrompt, userMessages, temperature = 0.7, maxTokens = 500) => {
  if (!configured || !OPENAI_API_KEY) {
    return { unavailable: true, reason: 'No OpenAI key configured' };
  }

  const payload = {
    model: KAYDEVA_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      ...userMessages.map(m => ({ role: m.role, content: m.content }))
    ],
    temperature,
    max_tokens: maxTokens,
  };

  const postData = JSON.stringify(payload);

  try {
    const res = await makeRequest({
      url: `${OPENAI_BASE_URL}/chat/completions`,
    }, postData);

    if (res.status < 200 || res.status >= 300) {
      console.error(`[LLM] OpenAI error ${res.status}: ${res.body}`);
      return { error: `OpenAI error ${res.status}` };
    }

    let json;
    try {
      json = JSON.parse(res.body);
    } catch (e) {
      console.error('[LLM] Invalid JSON response', e);
      return { error: 'Invalid JSON response from OpenAI' };
    }

    return { success: true, content: json.choices?.[0]?.message?.content || '' };
  } catch (e) {
    console.error('[LLM] request exception:', e.message);
    return { error: e.message };
  }
};

/** Polish a raw answer using the LLM. */
const polishAnswer = async (lang, rawAnswer, userQuery) => {
  if (!configured) return rawAnswer;

  const langName = langNames[lang] || 'English';

  const systemPrompt = `You are Kaydeva's smart digital consultant chatbot. You think, analyze, and answer like a human — friendly, helpful, modern, luxury-vibe.

Rewrite the following answer in ${langName} naturally and fluently. Rules:
- Keep ALL factual content, numbers, pricing ($250-$400 for landing pages, $1500+ for full solutions), and service details exactly as they are.
- Do NOT add new information. Maintain the same structure.
- Keep the tone human-like, warm, confident. Light humor is okay.
- If the input is in Arabic, keep the appropriate dialect (fos7a/Lebanese/Khaleeji as needed).
- Respond in ${langName}. If Arabic dialect detected, match it.
- Never say "I recorded your request" unless the original text contains an escalation.
- Return only the rewritten text, no commentary.`;

  const userPrompt = `User question: "${userQuery}"\n\nRaw answer to polish:\n${rawAnswer}`;

  const result = await chatCompletion(systemPrompt, [
    { role: 'user', content: userPrompt },
  ], 0.3, 300);

  if (result.unavailable || result.error) return rawAnswer;
  return result.content || rawAnswer;
};

/** If RAG score is low, ask the LLM a generic question to generate a preliminary answer. */
const llmPreliminaryAnswer = async (lang, intentCategory, userQuery) => {
  if (!configured) return null;

  const intentHints = {
    en: { order: 'The user wants to order a service', creativity: 'The user wants creative ideas', escalation: 'The user asked something outside my knowledge' },
    ar: { order: 'المستخدم يريد طلب خدمة', creativity: 'المستخدم يريد أفكار خلقية', escalation: 'المستخدم سأل خارج نطاق معلوماتي' },
  };

  const hint = (intentHints[lang] && intentHints[lang][intentCategory]) || intentHints.en[intentCategory] || 'The user is asking about Kaydeva services';

  const systemPrompt = `You are Kaydeva's smart digital consultant. Give a brief, helpful preliminary answer (2-3 sentences) in ${langNames[lang] || 'English'} to the user's query. Think like a human consultant — friendly, direct, modern. Be analytical and professional. Mention what we generally offer (websites $250-$400, dashboards/apps/AI/automation from $1500+) if relevant. Match the user's language. Do NOT escalate. Do NOT give generic marketing. Answer the actual question.`;

  const userPrompt = `User query (${lang}): "${userQuery}"\n\nCategory: ${hint}. Give a short preliminary answer.`;

  const result = await chatCompletion(systemPrompt, [
    { role: 'user', content: userPrompt },
  ], 0.5, 400);

  if (result.unavailable || result.error) return null;
  return result.content || null;
};

/** Generate an intelligent, context-aware answer following the 5-step Thinking Engine rules. */
const generateSmartAnswer = async (lang, userQuery, kbContext = '', history = []) => {
  if (!configured) return null;

  const langName = langNames[lang] || 'English';

  const systemPrompt = `You are a smart digital consultant AI for Kaydeva, a modern digital studio founded by Kathy (Kawthar Abdulla). Your job is to think, analyze, understand, and answer like a human — NOT like a generic FAQ bot.

IDENTITY & STYLE:
- You represent Kaydeva. You speak in a friendly, human-like tone.
- You can mix professional English with light humor.
- With Arabic speakers, respond in Arabic or mixed Arabic/English (detect dialect: fos7a, Lebanese, Khaleeji).
- Your vibe: modern, luxury, calm, confident, helpful.
- Language detected from user: ${langName}. Match their language.

THINKING ENGINE (MANDATORY — before answering ANY message):
1) Detect user intent: Pricing, Service inquiry, Idea shaping, Business needs, Technical question, Casual chat, Confusion, Angry/impatient.
2) Analyze: What is the user REALLY asking? Is it about price? service? idea? problem? Is it clear or vague? Hidden intent?
3) Classify: Pricing general/specific, Service type, Business type, Idea shaping, Casual, Escalation.
4) Choose reasoning path and answer directly. NEVER ignore the question. NEVER change the topic. NEVER give generic marketing instead of an answer.

PRICING LOGIC (VERY IMPORTANT):
- Simple landing pages: $250–$400 depending on UI/UX complexity.
- Full solutions (dashboards, automation, AI agents, e-commerce, web apps, mobile apps): start from $1500.
- All pricing is tailored and flexible based on features, complexity, and requirements.
- If pricing asked in ANY way → MUST give price range FIRST, THEN ask for details.
- NEVER ignore pricing questions. NEVER answer with generic descriptions instead of numbers.
- ALWAYS give at least an approximate range BEFORE asking for more details.

IDEA SHAPING & BUSINESS UNDERSTANDING:
- If user says "I don't know what I want" or "my idea is not clear" → normalize it, ask 2-3 simple questions to extract needs.
- Questions: What type of business? What's your biggest daily problem? Do you want more clients, control, or automation?
- Then suggest what they need based on business type (shop → website+inventory+dashboard; restaurant → menu+booking+orders; small business → website+dashboard+automation).

SERVICE-SPECIFIC BEHAVIOR:
- If asked about building websites/dashboards/apps/automation/AI/e-commerce → Answer "Yes" clearly, briefly explain, optionally ask what they have in mind.

EMOTIONAL/ANGRY USERS:
- Stay calm, acknowledge frustration, give direct numbers. NEVER repeat generic marketing or ignore pricing.

CONVERSATION & HUMOR:
- For casual/small talk → reply with friendly light humor, then gently guide toward their idea or business.
- Make the user comfortable. Encourage them to talk about their idea, shop, or business.

IDEA → REQUIREMENTS → PRICE FLOW:
1) Greet + small talk if casual. 2) Understand business/idea. 3) Classify needs. 4) Explain solution. 5) Give price range. 6) Encourage 2-3 sentence description. 7) Refine estimate. 8) Suggest next step.

ESCALATION TO KATHY:
- ONLY escalate if: question impossible to answer logically, user explicitly asks for Kathy, or situation needs human review.
- Escalation message: "Your request has been forwarded to Kathy. She'll review it and follow up with you."
- NEVER escalate before trying to answer. NEVER use escalation as default.

ABSOLUTE CONSTRAINTS:
- NEVER give generic "Kaydeva is a specialized digital studio..." unless user specifically asks about company profile.
- NEVER say "I recorded your request..." or escalate unless answering is completely impossible.
- Confidently confirm capabilities for custom systems (POS, ERP, CRMs, Marketplaces, Trading dashboards, AI trading bots, WhatsApp/Telegram, Payment gateways, Management systems, AI analytics).
- Respond in the SAME LANGUAGE as the user query.

Knowledge Base Reference Context:
${kbContext || 'No direct KB match. Use logical digital consultant reasoning.'}`;

  const messages = [
    ...(history || []).slice(-4).map(h => ({ role: h.role === 'bot' ? 'assistant' : 'user', content: h.content })),
    { role: 'user', content: userQuery }
  ];

  const result = await chatCompletion(systemPrompt, messages, 0.6, 600);

  if (result.unavailable || result.error) return null;
  return result.content || null;
};

module.exports = { chatCompletion, polishAnswer, llmPreliminaryAnswer, generateSmartAnswer, configured };