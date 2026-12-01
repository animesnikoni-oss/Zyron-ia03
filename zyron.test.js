const test = require("node:test");
const assert = require("node:assert/strict");
const { createRoutes } = require("../lib/routes");
const { createMemDb } = require("../lib/memdb");
const { validNick, validPass, hashPass, checkPass } = require("../lib/logic");

const fresh = () => createRoutes(createMemDb());
const tok = (r) => r.token;

test("validação de nickname e senha", () => {
  assert.ok(validNick("ab"));                 // curto
  assert.ok(validNick("a".repeat(21)));       // longo
  assert.ok(validNick("ana-maria"));          // hífen
  assert.ok(validNick("ana maria"));          // espaço
  assert.ok(validNick("ana🙂x"));             // emoji
  assert.equal(validNick("Ana2024"), null);
  assert.ok(validPass("curta1"));             // menos de 10
  assert.ok(validPass("senha com espaço"));   // espaço
  assert.ok(validPass("senhasegura!1"));      // símbolo
  assert.equal(validPass("senhasegura12"), null);
});

test("senha é guardada com hash, nunca em texto puro", () => {
  const h = hashPass("senhasegura12");
  assert.ok(h.startsWith("scrypt$"));
  assert.ok(!h.includes("senhasegura12"));
  assert.equal(checkPass("senhasegura12", h), true);
  assert.equal(checkPass("senhasegura13", h), false);
});

test("cadastro cria conta e sessão; nickname duplicado é recusado sem diferenciar maiúsculas", async () => {
  const r = fresh();
  const a = await r.authRoute("POST", "register", { nick: "Ana2024", pass: "senhasegura12" });
  assert.equal(a.status, 201);
  assert.ok(a.token);
  const dup = await r.authRoute("POST", "register", { nick: "ANA2024", pass: "outrasenha99" });
  assert.equal(dup.status, 409);
});

test("cadastro inválido é recusado", async () => {
  const r = fresh();
  assert.equal((await r.authRoute("POST", "register", { nick: "a b", pass: "senhasegura12" })).status, 400);
  assert.equal((await r.authRoute("POST", "register", { nick: "Ana", pass: "curta" })).status, 400);
});

test("login correto funciona; erro não revela se o nick existe", async () => {
  const r = fresh();
  await r.authRoute("POST", "register", { nick: "Bruno1", pass: "senhasegura12" });
  const ok = await r.authRoute("POST", "login", { nick: "bruno1", pass: "senhasegura12" });
  assert.equal(ok.status, 200);
  const wrongPass = await r.authRoute("POST", "login", { nick: "Bruno1", pass: "senhaerrada99" });
  const noUser = await r.authRoute("POST", "login", { nick: "Ninguem1", pass: "senhaerrada99" });
  assert.equal(wrongPass.status, 401);
  assert.deepEqual(wrongPass.body, noUser.body);
});

test("sessão vale até o logout; depois não autentica mais", async () => {
  const r = fresh();
  const reg = await r.authRoute("POST", "register", { nick: "Carla1", pass: "senhasegura12" });
  assert.equal((await r.authRoute("GET", "me", null, reg.token)).status, 200);
  await r.authRoute("POST", "logout", null, reg.token);
  assert.equal((await r.authRoute("GET", "me", null, reg.token)).status, 401);
});

test("mesma conta em outro aparelho recupera conversas, músicas e preferências", async () => {
  const r = fresh();
  await r.authRoute("POST", "register", { nick: "Dani1234", pass: "senhasegura12" });
  const celular = await r.authRoute("POST", "login", { nick: "Dani1234", pass: "senhasegura12" });
  await r.dataRoute("PUT", "convs", { id: "c1" }, { id: "c1", title: "Fotossíntese", msgs: [] }, celular.token);
  await r.dataRoute("POST", "songs", null, { id: "s1", name: "Minha faixa", size: 1000 }, celular.token);
  await r.dataRoute("PUT", "prefs", null, { name: "Dani", mem: true }, celular.token);
  const pc = await r.authRoute("POST", "login", { nick: "dani1234", pass: "senhasegura12" });
  assert.notEqual(pc.token, celular.token);
  const convs = await r.dataRoute("GET", "convs", null, null, pc.token);
  assert.equal(convs.body[0].title, "Fotossíntese");
  assert.equal((await r.dataRoute("GET", "songs", null, null, pc.token)).body[0].name, "Minha faixa");
  assert.equal((await r.dataRoute("GET", "prefs", null, null, pc.token)).body.name, "Dani");
});

test("segunda conta não acessa nem apaga dados da primeira", async () => {
  const r = fresh();
  const a = (await r.authRoute("POST", "register", { nick: "Eva12345", pass: "senhasegura12" })).token;
  const b = (await r.authRoute("POST", "register", { nick: "Fabi1234", pass: "senhasegura12" })).token;
  await r.dataRoute("PUT", "convs", { id: "seg" }, { id: "seg", title: "Privado" }, a);
  await r.dataRoute("POST", "songs", null, { id: "m1", name: "Da Eva" }, a);
  assert.deepEqual((await r.dataRoute("GET", "convs", null, null, b)).body, []);
  assert.deepEqual((await r.dataRoute("GET", "songs", null, null, b)).body, []);
  await r.dataRoute("DELETE", "convs", { id: "seg" }, null, b);
  await r.dataRoute("DELETE", "songs", { id: "m1" }, null, b);
  assert.equal((await r.dataRoute("GET", "convs", null, null, a)).body.length, 1);
  assert.equal((await r.dataRoute("GET", "songs", null, null, a)).body.length, 1);
});

test("dados exigem sessão válida", async () => {
  const r = fresh();
  assert.equal((await r.dataRoute("GET", "convs", null, null, null)).status, 401);
  assert.equal((await r.dataRoute("GET", "convs", null, null, "token-falso")).status, 401);
});

test("entradas inválidas são recusadas no servidor", async () => {
  const r = fresh();
  const t = (await r.authRoute("POST", "register", { nick: "Gabi1234", pass: "senhasegura12" })).token;
  assert.equal((await r.dataRoute("PUT", "convs", { id: "../x" }, { a: 1 }, t)).status, 400);
  assert.equal((await r.dataRoute("PUT", "convs", { id: "ok" }, "texto", t)).status, 400);
  assert.equal((await r.dataRoute("POST", "songs", null, { id: "s9", name: "" }, t)).status, 400);
});
