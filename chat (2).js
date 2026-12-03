// Função serverless da Vercel: recebe as mensagens do site e chama a API do Gemini (com fallback rápido para Groq)
// Chaves necessárias na Vercel: GEMINI_API_KEY e/ou GROQ_API_KEY

const GEMINI_MODELS = {
  default: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  fast: process.env.GEMINI_MODEL_FAST || "gemini-2.5-flash-lite",
};

const GROQ_MODELS = {
  default: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  fast: process.env.GROQ_MODEL_FAST || "llama-3.1-8b-instant",
};

const MAX_MESSAGES = 40;
const MAX_CHARS = 60000;
const MAX_IMAGE_B64 = 3_500_000;
const LIMIT_PER_MIN = Number(process.env.RATE_LIMIT_PER_MIN || 20);
const GEMINI_TIMEOUT_MS = 5000; // Cancela o Gemini em 5s para dar tempo da Groq responder antes do limite de 10s da Vercel
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT_PER_MIN;
}

// Função para chamar o Gemini com limite de 5 segundos
async function callGemini(contents, tier) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY não configurada");

  const model = tier === "fast" ? GEMINI_MODELS.fast : GEMINI_MODELS.default;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents,
        generationConfig: { maxOutputTokens: 4096 },
      }),
      signal: controller.signal,
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Gemini error:", r.status, JSON.stringify(data).slice(0, 500));
      const err = new Error("Gemini API Error");
      err.status = r.status;
      throw err;
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => typeof p.text === "string" && !p.thought)
      .map((p) => p.text)
      .join("\n")
      .trim();

    if (!text) throw new Error("Resposta vazia do Gemini");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// Função para chamar a Groq (fallback ultrarrápido)
async function callGroq(msgs, tier) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY não configurada");

  const model = tier === "fast" ? GROQ_MODELS.fast : GROQ_MODELS.default;
  const groqMessages = msgs.map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));

  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: groqMessages,
      max_tokens: 4096,
    }),
  });

  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Groq error:", r.status, JSON.stringify(data).slice(0, 500));
    const err = new Error("Groq API Error");
    err.status = r.status;
    throw err;
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("Resposta vazia da Groq");
  return text;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido." });
  }

  if (!process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: "O servidor ainda não foi configurado com as chaves de API." });
  }

  const allowed = process.env.ALLOWED_ORIGIN;
  if (allowed && req.headers.origin && req.headers.origin !== allowed) {
    return res.status(403).json({ error: "Origem não permitida." });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0];
  if (limited(ip)) {
    return res.status(429).json({ error: "Muitas mensagens enviadas. Aguarde um minuto." });
  }

  const body = req.body || {};
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  if (!msgs.length || msgs.length > MAX_MESSAGES || msgs[0].role !== "user") {
    return res.status(400).json({ error: "Conversa inválida." });
  }

  let chars = 0;
  const contents = [];
  for (const m of msgs) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") {
      return res.status(400).json({ error: "Mensagem inválida." });
    }
    chars += m.content.length;
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    });
  }

  if (chars > MAX_CHARS) {
    return res.status(413).json({ error: "Conversa muito longa." });
  }

  if (contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ error: "A última mensagem precisa ser do usuário." });
  }

  const img = body.image;
  if (img) {
    const ok = /^image\/(jpeg|png|webp|gif)$/.test(img.media_type || "");
    if (!ok || !img.data || img.data.length > MAX_IMAGE_B64) {
      return res.status(413).json({ error: "Imagem inválida ou muito grande." });
    }
    const last = contents[contents.length - 1];
    last.parts.unshift({
      inlineData: { mimeType: img.media_type, data: img.data },
    });
  }

  const tier = body.tier === "fast" ? "fast" : "default";

  // 1. Tenta responder usando o Gemini primeiro (com limite de 5 segundos)
  if (process.env.GEMINI_API_KEY) {
    try {
      const text = await callGemini(contents, tier);
      return res.status(200).json({ text });
    } catch (e) {
      console.warn("Gemini falhou ou passou de 5s, acionando Groq...", e.message);
      if (!process.env.GROQ_API_KEY || img) {
        const status = e.status === 429 ? 429 : 502;
        const msg = status === 429
          ? "A IA está muito ocupada agora. Tente novamente em alguns segundos."
          : "Não consegui falar com a IA agora. Tente novamente.";
        return res.status(status).json({ error: msg });
      }
    }
  }

  // 2. Fallback automático ultrarrápido para a Groq
  try {
    const text = await callGroq(msgs, tier);
    return res.status(200).json({ text });
  } catch (e) {
    console.error("Falha total (Groq):", e.message);
    const status = e.status === 429 ? 429 : 502;
    const msg = status === 429
      ? "A IA está muito ocupada agora. Tente novamente em alguns segundos."
      : "Não consegui falar com a IA agora. Tente novamente.";
    return res.status(status).json({ error: msg });
  }
};
