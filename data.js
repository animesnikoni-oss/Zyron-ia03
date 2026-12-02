const { createRoutes } = require("../lib/routes");
const { readCookie } = require("../lib/http");
let routes;
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: "Dados indisponíveis: falta configurar DATABASE_URL." });
  if (req.method !== "GET" && !String(req.headers["content-type"] || "").includes("application/json"))
    return res.status(415).json({ error: "Requisição inválida." });
  routes ??= createRoutes(require("../lib/pgdb"));
  const token = readCookie(req.headers.cookie, "zy_s");
  try {
    const r = await routes.dataRoute(req.method, String(req.query?.kind || ""), req.query, req.body, token);
    return res.status(r.status).json(r.body);
  } catch (e) {
    console.error("data error", e);
    return res.status(500).json({ error: "Erro no servidor. Tente de novo." });
  }
};
