// Banco em memória com a MESMA interface do pgdb. Usado nos testes.
function createMemDb() {
  const users = new Map(), byNick = new Map(), sessions = new Map();
  const convs = new Map(), prefs = new Map(), songs = new Map();
  const key = (u, i) => u + "|" + i;
  return {
    async insertUser(u) {
      if (byNick.has(u.nickLower)) return false;
      users.set(u.id, { ...u }); byNick.set(u.nickLower, u.id); return true;
    },
    async findUserByNick(n) {
      const id = byNick.get(n); if (!id) return null;
      const u = users.get(id); return { id: u.id, nick: u.nick, hash: u.hash };
    },
    async insertSession(s) { sessions.set(s.tokenHash, { userId: s.userId, expires: s.expires }); },
    async findSession(h) {
      const s = sessions.get(h); if (!s) return null;
      return { userId: s.userId, nick: users.get(s.userId).nick, expires: s.expires };
    },
    async deleteSession(h) { sessions.delete(h); },
    async listConvs(uid) {
      return [...convs.values()].filter((c) => c.uid === uid).sort((a, b) => b.updated - a.updated).map((c) => c.data);
    },
    async putConv(uid, id, data) { convs.set(key(uid, id), { uid, data, updated: Date.now() }); },
    async deleteConv(uid, id) { convs.delete(key(uid, id)); },
    async getPrefs(uid) { return prefs.get(uid) ?? null; },
    async putPrefs(uid, data) { prefs.set(uid, data); },
    async listSongs(uid) {
      return [...songs.values()].filter((s) => s.uid === uid).sort((a, b) => a.t - b.t).map(({ uid: _u, ...s }) => s);
    },
    async addSong(uid, s) { songs.set(key(uid, s.id), { uid, ...s }); },
    async deleteSong(uid, id) { songs.delete(key(uid, id)); },
  };
}
module.exports = { createMemDb };
