const { test } = require("node:test");
const assert = require("node:assert/strict");
const M = require("../missions");

const location = new URL("https://stargame-online.cz/game.php?page=jednotky");
const element = props => ({
  ...props,
  classList: { contains: name => (props.classes || []).includes(name) },
  getAttribute: name => props.attributes?.[name] ?? null,
  querySelector: selector => props.children?.[selector] || null
});
function card(id, planet = false) {
  return element({
    attributes: { onclick: `location.href='game.php?page=jednotky&akce=sgc-team&s=mise_detail&id=${id}'` },
    textContent: planet ? "Planeta - šance na získání" : "Odměna",
    children: { ".sg-mise-overlay-nazev": { textContent: `Misia ${id}` }, button: { disabled: false } }
  });
}
function list(cards) {
  return {
    querySelector: selector => selector === ".sg-kategorie-btn.active" ? element({ attributes: { href: "?setfilter=vse" } }) : null,
    querySelectorAll: () => cards
  };
}
function team(id, score, available = true) {
  return element({
    classes: available ? [] : ["disabled"], attributes: { "data-tym-id": id, onclick: available ? "vyberTym(this)" : "" },
    children: { ".sg-tym-name": { textContent: `Tím ${id}` }, ".sg-tym-percent": { textContent: `${score}%` } }
  });
}
function detail(teams, id = "1") {
  return { querySelector: selector => selector === "#btnOdeslat" ? {} : null,
    querySelectorAll: selector => selector === "script" ? [{ textContent: `body: \`tym_id=1&mise_id=${id}&taktika=opatrny\`` }] : teams };
}
function member(id, { heal = false, xp = false } = {}) {
  return {
    querySelectorAll: selector => selector === "script" ? [{ textContent: `const clenId = ${id};` }] : [],
    querySelector: selector => selector.includes("lecitClena") ? (heal ? { disabled: false } : null) :
      selector === ".sg-random-xp-btn" ? element({ disabled: !xp, attributes: { onclick: "trenovatRandom(2, 400, this)" } }) : null
  };
}
function setup(t, getDocument, post) {
  const previous = { location: globalThis.location, sessionStorage: globalThis.sessionStorage };
  t.after(() => { for (const [k, v] of Object.entries(previous)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } });
  globalThis.location = location;
  const storage = new Map();
  globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, val) => storage.set(key, String(val)), removeItem: key => storage.delete(key) };
  const elements = new Map();
  const container = { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, { textContent: "", hidden: false, disabled: false, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
    return elements.get(selector);
  } };
  const module = M.mount(container, { getDocument, post, canEdit: () => true, delay: async () => {}, random: () => 0 });
  return { module, container, storage, get: selector => container.querySelector(selector) };
}
function success(url, message = "Hotovo") {
  return { ok: true, redirected: false, url, json: async () => ({ success: true, message }) };
}

test("mission parsers prioritize planets and require strictly greater than 100 percent", () => {
  assert.deepEqual(M.missionList(list([card("1"), card("2", true)])).map(x => x.id), ["2", "1"]);
  const teams = M.missionTeams(detail([team("1", 100), team("2", 101), team("3", 150, false)]));
  assert.deepEqual(teams.filter(t => t.available && t.score > 100).map(t => t.id), ["2"]);
  assert.throws(() => M.missionList({ querySelector: () => null }), /Všetky/);
  assert.throws(() => M.missionTeams(detail([team("2", "??")])), /skóre/);
});

test("dispatch skips low scores, prefers planet missions and does not repeat sent teams", async t => {
  const calls = [];
  const docs = async url => {
    const p = new URL(url).searchParams;
    if (p.get("s") === "mise") return list([card("1"), card("2", true)]);
    return detail([team("1", p.get("id") === "2" ? 100 : 110), team("2", 101)], p.get("id"));
  };
  const ui = setup(t, docs, async (url, opts) => { calls.push(Object.fromEntries(opts.body)); return success(url); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(calls.map(x => [x.tym_id, x.mise_id]), [["2", "2"], ["1", "1"]]);
  assert.match(ui.get("#sgo-missions-log").textContent, /Tím 1 má 100 %, nevysielam/);
  assert.match(ui.get("#sgo-missions-log").textContent, /Vyslaných tímov: 2/);
});

test("ambiguous response blocks further actions until acknowledged", async t => {
  let posts = 0;
  const ui = setup(t, async url => new URL(url).searchParams.get("s") === "mise" ? list([card("1", true)]) : detail([team("1", 120)]),
    async () => { posts++; throw new Error("offline"); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(posts, 1);
  assert.ok(ui.storage.has("sgo-missions-pending"));
  assert.equal(ui.get("#sgo-missions-pending").hidden, false);
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(posts, 1);
  ui.get("#sgo-missions-ack").listeners.click();
  assert.equal(ui.storage.has("sgo-missions-pending"), false);
});

test("preparation uses timed healing and random XP only for verified eligible members", async t => {
  const memberLink = id => element({ attributes: { href: `game.php?page=jednotky&akce=sgc-team&s=clen-detail&clen_id=${id}` } });
  const docs = async url => {
    const p = new URL(url).searchParams;
    if (p.get("s") === "stanka") return { querySelector: () => ({}), querySelectorAll: () => [memberLink("1"), memberLink("2")] };
    return member(p.get("clen_id"), p.get("clen_id") === "1" ? { heal: true } : { xp: true });
  };
  const posts = [];
  const ui = setup(t, docs, async (url, options) => { posts.push({ path: new URL(url).pathname, body: Object.fromEntries(options.body) }); return success(url); });
  await ui.get("#sgo-missions-prepare").listeners.click();
  assert.deepEqual(posts.map(x => x.body), [{ clen_id: "1", typ: "casove" }, { clen_id: "2", random: "1" }]);
  assert.match(posts[0].path, /lecit_clena\.php$/);
  assert.match(posts[1].path, /trenovat_za_xp\.php$/);
  assert.throws(() => M.memberActions(member("3", { xp: true }), "2"), /overiť/);
});

test("rejected mission continues to another mission without retrying it", async t => {
  const calls = [];
  const docs = async url => {
    const p = new URL(url).searchParams;
    return p.get("s") === "mise" ? list([card("1"), card("2", true)]) : detail([team("1", 130)], p.get("id"));
  };
  const ui = setup(t, docs, async (url, opts) => {
    calls.push(Object.fromEntries(opts.body));
    return { ...success(url), json: async () => ({ success: calls.length > 1, message: calls.length > 1 ? "Odoslané" : "Nedostatok surovín" }) };
  });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(calls.map(x => x.mise_id), ["2", "1"]);
  assert.match(ui.get("#sgo-missions-log").textContent, /Nedostatok surovín/);
});

test("stop during an in-flight request prevents the next action", async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let posts = 0;
  const ui = setup(t, async url => new URL(url).searchParams.get("s") === "mise" ? list([card("1")]) : detail([team("1", 120), team("2", 140)]),
    async url => { posts++; await gate; return success(url); });
  const running = ui.get("#sgo-missions-send").listeners.click();
  while (!posts) await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.module.isWorking, true);
  ui.get("#sgo-missions-stop").listeners.click();
  release();
  await running;
  assert.equal(posts, 1);
  assert.equal(ui.module.isWorking, false);
  assert.match(ui.get("#sgo-missions-log").textContent, /Zastavené používateľom/);
});
