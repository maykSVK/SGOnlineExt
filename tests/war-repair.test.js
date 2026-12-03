const { test } = require("node:test");
const assert = require("node:assert/strict");
const R = require("../war-repair.js");
const W = require("../war.js");
const P = require("../population.js");
const K = require("../parks.js");

function form(fields, action = null) {
  const entries = Object.entries(fields).map(([name, value]) => ({
    name, value: typeof value === "object" ? value.value : String(value),
    type: typeof value === "object" ? value.type || "text" : "text",
    options: typeof value === "object" ? value.options : undefined
  }));
  return {
    method: "post", elements: Object.assign(entries, { namedItem: name => entries.find(e => e.name === name) }),
    getAttribute: name => name === "action" ? action : null,
    querySelector: selector => entries.find(e => selector.includes(`"${e.name}"`)) || null
  };
}

test("payload validates destination, retains hidden fields and submits only the chosen action", () => {
  const url = "https://game.test/game.php?page=obchod";
  const f = form({ token: { value: "secret", type: "hidden" }, naplnitMojeNabidky: { value: "Naplnit", type: "submit" },
    other: { value: "other", type: "submit" } });
  assert.deepEqual(Object.fromEntries(R.formPayload(f, url, "naplnitMojeNabidky").body), { token: "secret", naplnitMojeNabidky: "Naplnit" });
  assert.throws(() => R.formPayload(form({ x: "y" }, "https://other.test/game.php?page=obchod"), url, "x"), /cieľ/);
  assert.throws(() => R.formPayload(f, url, "absent"), /tlačidlo/);
});

test("unknown city limit is accepted only when the game marks the city count green", () => {
  const planet = { id: "1", name: "Alpha", cities: 20, maxCities: null };
  const doc = green => ({ getElementById: () => ({ cells: [null, null, {
    textContent: "20", querySelector: () => green ? {} : null
  }] }) });
  assert.equal(R.cityTarget(doc(true), planet), 20);
  assert.throws(() => R.cityTarget(doc(false), planet), /maximum miest/);
  assert.equal(R.cityTarget(doc(false), { ...planet, maxCities: 30 }), 30);
  assert.throws(() => R.cityTarget(doc(false), { ...planet, maxCities: 19 }), /neplatné/);
});

test("building payload targets the verified planet and refuses dirty or mismatched forms", () => {
  const url = "https://game.test/game.php?page=planety";
  const f = form({ planeta: { value: "2", options: [{ value: "1", textContent: "Alpha" }] },
    verze: { value: "0", options: [{ value: "0" }] }, mest: "", vyroben: "", sdi: "", bs: "",
    parku: "", laboratori: "", kasaren: "", postavit: { value: "Postavit", type: "submit" } });
  const doc = { forms: [f] };
  const result = R.buildingPayload(doc, url, { id: "1", name: "Alpha" }, { mest: 4 });
  assert.equal(result.body.get("planeta"), "1");
  assert.equal(result.body.get("mest"), "4");
  assert.equal(f.elements.namedItem("planeta").value, "2", "does not alter the original form");
  assert.throws(() => R.buildingPayload(doc, url, { id: "1", name: "Wrong" }, { mest: 4 }), /vlastníctvo/);
  f.elements.namedItem("bs").value = "5";
  assert.throws(() => R.buildingPayload(doc, url, { id: "1", name: "Alpha" }, { mest: 4 }), /rozpracované/);
});

test("own offer totals are parsed from the native table, including offers without individual transfer buttons", () => {
  const table = { querySelectorAll: () => [
    { querySelector: () => ({}), cells: [{}, { textContent: "1 000" }] },
    { querySelector: () => ({}), cells: [{}, { textContent: "250" }] },
    { querySelector: () => null }
  ] };
  assert.equal(R.ownOffers({ querySelector: () => table }), 1250);
  assert.throws(() => R.ownOffers({ querySelector: () => null }), /tabuľka/);
});

function fixture(t, options = {}) {
  const originals = {
    readOwner: W.readOwner, readPlanets: W.readPlanets, renameForm: W.renameForm,
    renamePayload: W.renamePayload, randomPlanetName: W.randomPlanetName,
    loadTradePages: P.loadTradePages, readTrade: P.readTrade, readParks: K.readPlanets
  };
  t.after(() => {
    W.readOwner = originals.readOwner; W.readPlanets = originals.readPlanets; W.renameForm = originals.renameForm;
    W.renamePayload = originals.renamePayload; W.randomPlanetName = originals.randomPlanetName;
    P.loadTradePages = originals.loadTradePages; P.readTrade = originals.readTrade; K.readPlanets = originals.readParks;
  });
  const state = { name: "Old", cities: 10, maxCities: 20, sdi: 0, bs: 1, factories: 8, parks: 0, freeSlots: 0, offers: 100, room: 100 };
  const saved = new Map(), posts = [], events = [], delays = [];
  const option = () => ({ value: "1", textContent: state.name });
  function docFor(path) {
    if (path === "rename") {
      const f = form({ planeta: { value: "1", options: [option()] }, novy: "", prejmenovat: { value: "Premenovat", type: "submit" } });
      return { form: f, forms: [f] };
    }
    if (path === "build") {
      const f = form({ planeta: { value: "1", options: [option()] }, verze: { value: "0", options: [{ value: "0" }] },
        mest: "", vyroben: "", sdi: "", bs: "", parku: "", laboratori: "", kasaren: "", postavit: { value: "Postavit", type: "submit" } });
      return { forms: [f], planet: { id: "1", ...state } };
    }
    const f = form({ naplnitMojeNabidky: { value: "Naplnit", type: "submit" } });
    const row = { cells: [{}, { textContent: String(state.offers) }], querySelector: () => ({}) };
    return { forms: [f], room: state.room, querySelector: () => ({ querySelectorAll: () => [row] }) };
  }
  W.readOwner = () => "Owner";
  W.readPlanets = (doc, url, targets) => [{ ...doc.planet, cityDeficit: doc.planet.maxCities - doc.planet.cities,
    sdiDeficit: Math.max(0, targets.sdi - doc.planet.sdi), bsDeficit: Math.max(0, targets.bs - doc.planet.bs) }];
  W.renameForm = doc => doc.form;
  W.renamePayload = (doc, planet, name) => new URLSearchParams({ planeta: planet.id, novy: name, prejmenovat: "Premenovat" });
  W.randomPlanetName = () => "AAAA-1234-56";
  P.loadTradePages = async () => [docFor("trade")];
  P.readTrade = doc => ({ 1: { room: doc.room } });
  K.readPlanets = doc => [{ ...doc.planet }];
  const storage = { get: async key => structuredClone(saved.get(key)), set: async (key, value) => saved.set(key, structuredClone(value)) };
  const deps = {
    owner: "Owner", baseUrl: "https://game.test/game.php?page=vesmir", storage,
    lock: async fn => fn(), check: () => {}, pause: async () => delays.push(1), log: x => events.push(x),
    attackIds: () => ["attack"], renamed: async (id, name) => events.push(`${id}:${name}`),
    getDocument: async url => new URL(url).searchParams.get("page") === "prehled" ? {} :
      docFor(new URL(url).searchParams.get("s") === "sp" ? "rename" : "build"),
    postDocument: async (url, body) => {
      posts.push(Object.fromEntries(body));
      if (options.failAt === posts.length) throw new Error("Offline");
      if (body.has("prejmenovat")) state.name = body.get("novy");
      if (body.has("mest")) {
        state.cities += Number(body.get("mest") || 0);
        state.sdi += Number(body.get("sdi") || 0); state.bs += Number(body.get("bs") || 0);
        state.factories += Number(body.get("vyroben") || 0);
      }
      if (body.has("naplnitMojeNabidky")) { state.offers = 0; state.room = 0; }
    }
  };
  return { state, saved, posts, events, delays, deps };
}

test("repair renames, builds cities, fills global offers, then builds configured defense and verifies every step", async t => {
  const f = fixture(t);
  const updates = [];
  f.deps.progress = update => updates.push(update);
  await R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps);
  assert.equal(f.posts.length, 4);
  assert.equal(f.posts[0].novy, "AAAA-1234-56");
  assert.equal(f.posts[1].mest, "10");
  assert.equal(f.posts[2].naplnitMojeNabidky, "Naplnit");
  assert.equal(f.posts[3].vyroben, "-4");
  assert.equal(f.posts[3].sdi, "2"); assert.equal(f.posts[3].bs, "2");
  assert.equal(f.saved.get(R.PENDING), null);
  assert.equal(f.saved.get(W.RENAMES_KEY)[0].state, "done");
  assert.equal(f.delays.length, 3);
  assert.ok(updates.some(p => p.phase === "Premenovanie" && p.completed === 1 && p.repaired === 0));
  assert.ok(updates.some(p => p.phase === "Mestá" && p.completed === 1 && p.repaired === 0));
  assert.ok(updates.some(p => p.phase === "Obyvatelia" && p.detail.startsWith("Odosielam:")));
  assert.ok(updates.some(p => p.phase === "Obrana" && p.detail.startsWith("Overujem:") && p.repaired === 0));
  assert.deepEqual(updates.at(-1), { phase: "Obrana", completed: 1, total: 1, repaired: 1, detail: "AAAA-1234-56: obrana overená." });
});

test("uncertain POST stops the sequence and blocks retry until explicit manual review", async t => {
  const f = fixture(t, { failAt: 3 });
  await assert.rejects(R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps), /Offline/);
  assert.equal(f.saved.get(R.PENDING).kind, "population");
  assert.equal(f.posts.length, 3);
  await assert.rejects(R.run([{ id: "1", name: f.state.name }], { sdi: 2, bs: 3 }, f.deps), /neistá/);
  assert.equal(f.posts.length, 3);
});

test("no workers or capacity skips the bulk transfer and still completes defense", async t => {
  const f = fixture(t);
  f.state.offers = 0;
  await R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps);
  assert.equal(f.posts.length, 3);
  assert.ok(!f.posts.some(p => p.naplnitMojeNabidky));
});

test("unconfirmed population transfer remains pending and does not proceed to defense", async t => {
  const f = fixture(t);
  const updates = [];
  f.deps.progress = update => updates.push(update);
  const originalPost = f.deps.postDocument;
  f.deps.postDocument = async (url, body) => {
    if (body.has("naplnitMojeNabidky")) { f.posts.push(Object.fromEntries(body)); return; }
    return originalPost(url, body);
  };
  await assert.rejects(R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps), /jednoznačne overiť/);
  assert.equal(f.saved.get(R.PENDING).kind, "population");
  assert.equal(f.posts.length, 3);
  assert.equal(updates.at(-1).phase, "Obyvatelia");
  assert.equal(updates.at(-1).repaired, 0);
});

test("stop during cooldown does not submit the next action", async t => {
  const f = fixture(t);
  let stopped = false;
  f.deps.pause = async () => { stopped = true; };
  f.deps.check = () => { if (stopped) throw new Error("Zastavené"); };
  await assert.rejects(R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps), /Zastavené/);
  assert.equal(f.posts.length, 1);
  assert.equal(f.saved.get(R.PENDING), null);
});

test("a stale hole that is already repaired is never renamed", async t => {
  const f = fixture(t);
  f.state.cities = 20; f.state.sdi = 2; f.state.bs = 3;
  await assert.rejects(R.run([{ id: "1", name: "Old" }], { sdi: 2, bs: 3 }, f.deps), /už nemajú zistenú dieru/);
  assert.equal(f.posts.length, 0);
});

test("bulk repair renames every selected planet before building and transfers workers once", async t => {
  const f = fixture(t);
  const second = { ...f.state, name: "Second" };
  const originalGet = f.deps.getDocument, originalPost = f.deps.postDocument;
  const originalRead = W.readPlanets, originalParks = K.readPlanets;
  let names = 0;
  W.randomPlanetName = () => ++names === 1 ? "AAAA-1234-56" : "BBBB-1234-56";
  W.readPlanets = (doc, url, targets) => [...originalRead(doc, url, targets), {
    id: "2", ...second, cityDeficit: second.maxCities - second.cities,
    sdiDeficit: Math.max(0, targets.sdi - second.sdi), bsDeficit: Math.max(0, targets.bs - second.bs)
  }];
  K.readPlanets = doc => [...originalParks(doc), { id: "2", ...second }];
  f.deps.getDocument = async url => {
    const doc = await originalGet(url);
    const planetField = doc.forms?.[0]?.elements.namedItem("planeta");
    if (planetField) planetField.options.push({ value: "2", textContent: second.name });
    return doc;
  };
  f.deps.postDocument = async (url, body) => {
    if (body.get("planeta") !== "2") return originalPost(url, body);
    f.posts.push(Object.fromEntries(body));
    if (body.has("prejmenovat")) second.name = body.get("novy");
    else {
      second.cities += Number(body.get("mest") || 0);
      second.sdi += Number(body.get("sdi") || 0); second.bs += Number(body.get("bs") || 0);
      second.factories += Number(body.get("vyroben") || 0);
    }
  };
  await R.run([{ id: "1", name: "Old" }, { id: "2", name: "Second" }], { sdi: 2, bs: 3 }, f.deps);
  assert.equal(f.posts.length, 7);
  assert.ok(f.posts[0].prejmenovat && f.posts[1].prejmenovat);
  assert.deepEqual(f.posts.slice(2, 4).map(p => p.planeta), ["1", "2"]);
  assert.ok(f.posts[4].naplnitMojeNabidky);
  assert.deepEqual(f.posts.slice(5).map(p => p.planeta), ["1", "2"]);
});
