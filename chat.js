// Função serverless da Vercel: recebe as mensagens do site e chama a API da Anthropic.
// A chave fica só aqui, em variável de ambiente (ANTHROPIC_API_KEY). Nunca vai para o navegador.

const MODELS = {
  default: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
  fast: process.env.ANTHROPIC_MODEL_FAST || "claude-haiku-5-5",
};
const MAX_MESSAGES = 40;
const MAX_CHARS = 60000;
const MAX_IMAGE_B64 = 3_500_000;
const LIMIT_PER_MIN = Number(process.env.RATE_LIMIT_PER_MIN || 20);
const hits = new Map(); // limite simples por IP (vale por instância da função)

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT_PER_MIN;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });
  if (!process.env.ANTHROPIC_API_KEY)
    return res.status(500).json({ error: "O servidor ainda não foi configurado (falta ANTHROPIC_API_KEY)." });

  const allowed = process.env.ALLOWED_ORIGIN; // opcional, ex.: https://meusite.vercel.app
  if (allowed && req.headers.origin && req.headers.origin !== allowed)
    return res.status(403).json({ error: "Origem não permitida." });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ error: "Muitas mensagens seguidas. Espere um minuto." });

  const body = req.body || {};
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  if (!msgs.length || msgs.length > MAX_MESSAGES || msgs[0].role !== "user")
    return res.status(400).json({ error: "Conversa inválida." });

  let chars = 0;
  const clean = [];
  for (const m of msgs) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim())
      return res.status(400).json({ error: "Mensagem inválida." });
    chars += m.content.length;
    clean.push({ role: m.role, content: m.content });
  }
  if (chars > MAX_CHARS) return res.status(413).json({ error: "Conversa muito longa. Comece um novo chat." });
  if (clean[clean.length - 1].role !== "user") return res.status(400).json({ error: "Conversa inválida." });

  const img = body.image;
  if (img) {
    const ok = /^image\/(jpeg|png|webp|gif)$/.test(img.media_type || "") && typeof img.data === "string";
    if (!ok || img.data.length > MAX_IMAGE_B64) return res.status(413).json({ error: "Imagem inválida ou grande demais." });
    const last = clean[clean.length - 1];
    last.content = [
      { type: "image", source: { type: "base64", media_type: img.media_type, data: img.data } },
      { type: "text", text: last.content },
    ];
  }

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: body.tier === "fast" ? MODELS.fast : MODELS.default,
        max_tokens: 1500,
        messages: clean,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("Anthropic error", r.status, JSON.stringify(data).slice(0, 500));
      const msg = r.status === 429 ? "A IA está muito ocupada agora. Tente de novo em instantes." : "Não consegui falar com a IA agora.";
      return res.status(r.status === 429 ? 429 : 502).json({ error: msg });
    }
    const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    return res.status(200).json({ text: text || "(sem resposta)" });
  } catch (e) {
    console.error("Falha de rede", e);
    return res.status(502).json({ error: "Não consegui falar com a IA agora." });
  }
};
