// Banco Postgres (ex.: Neon pelo Marketplace da Vercel). Usa DATABASE_URL.
const SCHEMA = `
create table if not exists users(
  id text primary key, nick text not null, nick_lower text unique not null,
  hash text not null, created timestamptz default now());
create table if not exists sessions(
  token_hash text primary key, user_id text references users(id) on delete cascade,
  expires timestamptz not null);
create table if not exists convs(
  user_id text references users(id) on delete cascade, id text not null,
  data jsonb not null, updated bigint not null, primary key(user_id,id));
create table if not exists prefs(
  user_id text primary key references users(id) on delete cascade, data jsonb not null);
create table if not exists songs(
  user_id text references users(id) on delete cascade, id text not null,
  name text not null, size int not null default 0, t bigint not null, primary key(user_id,id));`;

let pool, ready;
function q(text, params) {
  if (!pool) {
    const { Pool } = require("pg");
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === "false" ? false : { rejectUnauthorized: false },
      max: 3,
    });
  }
  ready ??= pool.query(SCHEMA);
  return ready.then(() => pool.query(text, params));
}

module.exports = {
  async insertUser(u) {
    const r = await q(`insert into users(id,nick,nick_lower,hash) values($1,$2,$3,$4)
      on conflict(nick_lower) do nothing`, [u.id, u.nick, u.nickLower, u.hash]);
    return r.rowCount === 1;
  },
  async findUserByNick(n) {
    const r = await q("select id,nick,hash from users where nick_lower=$1", [n]);
    return r.rows[0] || null;
  },
  async insertSession(s) {
    await q("insert into sessions(token_hash,user_id,expires) values($1,$2,$3)", [s.tokenHash, s.userId, s.expires]);
  },
  async findSession(h) {
    const r = await q(`select s.user_id as "userId", u.nick, s.expires from sessions s
      join users u on u.id=s.user_id where s.token_hash=$1`, [h]);
    return r.rows[0] || null;
  },
  async deleteSession(h) { await q("delete from sessions where token_hash=$1", [h]); },
  async listConvs(uid) {
    const r = await q("select data from convs where user_id=$1 order by updated desc", [uid]);
    return r.rows.map((x) => x.data);
  },
  async putConv(uid, id, data) {
    await q(`insert into convs(user_id,id,data,updated) values($1,$2,$3,$4)
      on conflict(user_id,id) do update set data=excluded.data, updated=excluded.updated`,
      [uid, id, JSON.stringify(data), Date.now()]);
  },
  async deleteConv(uid, id) { await q("delete from convs where user_id=$1 and id=$2", [uid, id]); },
  async getPrefs(uid) {
    const r = await q("select data from prefs where user_id=$1", [uid]);
    return r.rows[0]?.data ?? null;
  },
  async putPrefs(uid, data) {
    await q(`insert into prefs(user_id,data) values($1,$2)
      on conflict(user_id) do update set data=excluded.data`, [uid, JSON.stringify(data)]);
  },
  async listSongs(uid) {
    const r = await q('select id,name,size,t from songs where user_id=$1 order by t', [uid]);
    return r.rows;
  },
  async addSong(uid, s) {
    await q(`insert into songs(user_id,id,name,size,t) values($1,$2,$3,$4,$5)
      on conflict(user_id,id) do update set name=excluded.name, size=excluded.size, t=excluded.t`,
      [uid, s.id, s.name, s.size, s.t]);
  },
  async deleteSong(uid, id) { await q("delete from songs where user_id=$1 and id=$2", [uid, id]); },
};
