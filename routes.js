const { createAuth } = require("./logic");

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_JSON = 600 * 1024;
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const size = (v) => Buffer.byteLength(JSON.stringify(v));
const bad = (status, error) => ({ status, body: { error } });
const ok = (body) => ({ status: 200, body });

function createRoutes(db) {
  const auth = createAuth(db);

  async function authRoute(method, action, body, token) {
    if (action === "register" && method === "POST") return auth.register(body?.nick, body?.pass);
    if (action === "login" && method === "POST") return auth.login(body?.nick, body?.pass);
    if (action === "logout" && method === "POST") {
      await auth.logout(token);
      return { status: 200, body: { ok: true }, clear: true };
    }
    if (action === "me" && method === "GET") {
      const u = await auth.sessionUser(token);
      return u ? ok({ user: u }) : bad(401, "Não conectado.");
    }
    return bad(404, "Ação inválida.");
  }

  async function dataRoute(method, kind, query, body, token) {
    const u = await auth.sessionUser(token);
    if (!u) return bad(401, "Entre na sua conta para continuar.");
    const id = query?.id;
    if (id !== undefined && !ID.test(String(id))) return bad(400, "Identificador inválido.");

    if (kind === "convs") {
      if (method === "GET") return ok(await db.listConvs(u.id));
      if (method === "PUT" && id) {
        if (!isObj(body) || size(body) > MAX_JSON) return bad(400, "Conversa inválida ou grande demais.");
        await db.putConv(u.id, String(id), body);
        return ok({ ok: true });
      }
      if (method === "DELETE" && id) { await db.deleteConv(u.id, String(id)); return ok({ ok: true }); }
    }
    if (kind === "prefs") {
      if (method === "GET") return ok((await db.getPrefs(u.id)) || {});
      if (method === "PUT") {
        if (!isObj(body) || size(body) > 50 * 1024) return bad(400, "Preferências inválidas.");
        await db.putPrefs(u.id, body);
        return ok({ ok: true });
      }
    }
    if (kind === "songs") {
      if (method === "GET") return ok(await db.listSongs(u.id));
      if (method === "POST") {
        const sid = String(body?.id || "");
        if (!ID.test(sid)) return bad(400, "Identificador inválido.");
        if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 120) return bad(400, "Nome inválido.");
        await db.addSong(u.id, { id: sid, name: body.name.trim(), size: Number(body.size) || 0, t: Date.now() });
        return ok({ ok: true });
      }
      if (method === "DELETE" && id) { await db.deleteSong(u.id, String(id)); return ok({ ok: true }); }
    }
    return bad(404, "Recurso inválido.");
  }

  return { authRoute, dataRoute };
}

module.exports = { createRoutes };
