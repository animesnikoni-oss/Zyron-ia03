const crypto = require("node:crypto");

const NICK = /^[A-Za-z0-9]{3,20}$/;
const PASS = /^[A-Za-z0-9]{10,128}$/;
const SESSION_DAYS = 30;

const validNick = (n) => (typeof n === "string" && NICK.test(n) ? null
  : "Nickname: de 3 a 20 caracteres, só letras (A-Z) e números (0-9), sem espaços ou símbolos.");
const validPass = (p) => (typeof p === "string" && PASS.test(p) ? null
  : "Senha: mínimo de 10 caracteres, só letras (A-Z, a-z) e números (0-9), sem espaços ou símbolos.");

function hashPass(p) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(p, salt, 64);
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}
function checkPass(p, stored) {
  const [alg, s, h] = String(stored).split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const exp = Buffer.from(h, "base64");
  const got = crypto.scryptSync(p, Buffer.from(s, "base64"), exp.length);
  return crypto.timingSafeEqual(got, exp);
}
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");

function createAuth(db) {
  let dummy = null;

  async function startSession(userId, nick, status) {
    const token = crypto.randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
    await db.insertSession({ tokenHash: sha(token), userId, expires });
    return { status, body: { user: { id: userId, nick } }, token, expires };
  }

  async function register(nick, pass) {
    const e = validNick(nick) || validPass(pass);
    if (e) return { status: 400, body: { error: e } };
    const u = { id: crypto.randomUUID(), nick, nickLower: nick.toLowerCase(), hash: hashPass(pass) };
    if (!(await db.insertUser(u))) return { status: 409, body: { error: "Esse nickname já existe. Escolha outro." } };
    return startSession(u.id, nick, 201);
  }

  async function login(nick, pass) {
    const bad = { status: 401, body: { error: "Nickname ou senha incorretos." } };
    if (validNick(nick) || typeof pass !== "string" || !PASS.test(pass)) return bad;
    const u = await db.findUserByNick(nick.toLowerCase());
    dummy ??= hashPass("dummy-pass-1");
    const ok = checkPass(pass, u ? u.hash : dummy);
    if (!u || !ok) return bad;
    return startSession(u.id, u.nick, 200);
  }

  async function sessionUser(token) {
    if (typeof token !== "string" || !token) return null;
    const s = await db.findSession(sha(token));
    if (!s || s.expires <= new Date()) return null;
    return { id: s.userId, nick: s.nick };
  }

  async function logout(token) {
    if (typeof token === "string" && token) await db.deleteSession(sha(token));
  }

  return { register, login, logout, sessionUser };
}

module.exports = { createAuth, validNick, validPass, hashPass, checkPass, SESSION_DAYS };
