const { createRoutes } = require("../lib/routes");
const { readCookie, sessionCookie, tooMany } = require("../lib/http");
let routes;
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: "Contas indisponíveis: falta configurar DATABASE_URL." });
  if (req.method !== "GET" && !String(req.headers["content-type"] || "").includes("application/json"))
    return res.status(415).json({ error: "Requisição inválida." });
  const action = String(req.query?.action || "");
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (action === "login" && tooMany(ip)) return res.status(429).json({ error: "Muitas tentativas. Espere 15 minutos." });
  routes ??= createRoutes(require("../lib/pgdb"));
  const token = readCookie(req.headers.cookie, "zy_s");
  try {
    const r = await routes.authRoute(req.method, action, req.body, token);
    if (r.token) res.setHeader("Set-Cookie", sessionCookie(r.token, r.expires));
    if (r.clear) res.setHeader("Set-Cookie", sessionCookie("", null));
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.error("auth error", e);
    return res.status(500).json({ error: "Erro no servidor. Tente de novo." });
  }
};
