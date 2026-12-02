function readCookie(header, name) {
  const m = String(header || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : null;
}
function sessionCookie(token, expires) {
  const age = token ? Math.floor((expires - Date.now()) / 1000) : 0;
  return `zy_s=${token || ""}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
}
// limite simples por IP para login (vale por instância)
const hits = new Map();
function tooMany(ip, max = 10, windowMs = 15 * 60e3) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}
module.exports = { readCookie, sessionCookie, tooMany };
