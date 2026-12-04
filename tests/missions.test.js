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
function card(id, planet = false, category = "bojova") {
  return element({
    attributes: { onclick: `location.href='game.php?page=jednotky&akce=sgc-team&s=mise_detail&id=${id}'`, "data-kategorie": category },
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
function detail(teams, id = "1", tactics = ["opatrny", "agresivni", "diplomaticky"]) {
  return { querySelector: selector => selector === "#btnOdeslat" || tactics.some(value => selector === `.sg-taktika[data-taktika="${value}"]`) ? {} : null,
    querySelectorAll: selector => selector === "script" ? [{ textContent: `body: \`tym_id=1&mise_id=${id}&taktika=opatrny\`` }] : teams };
}
function teamOverview(ids = ["1", "2"]) {
  return { querySelectorAll: selector => selector === ".sg-tym-radek" ? ids.map(id =>
    element({ children: { ".sg-toggle-btn": element({ attributes: { "data-tym-id": id } }) } })) : [] };
}
function withTeams(getDocument, ids) {
  return url => new URL(url).searchParams.get("s") === "stanka" ? teamOverview(ids) : getDocument(url);
}
function member(id, { heal = false, xp = false } = {}) {
  return {
    querySelectorAll: selector => selector === "script" ? [{ textContent: `const clenId = ${id};` }] : [],
    querySelector: selector => selector.includes("lecitClena") ? (heal ? { disabled: false } : null) :
      selector === ".sg-random-xp-btn" ? element({ disabled: !xp, attributes: { onclick: "trenovatRandom(2, 400, this)" } }) : null
  };
}
function setup(t, getDocument, post, initialStorage = []) {
  const previous = { location: globalThis.location, sessionStorage: globalThis.sessionStorage, document: globalThis.document, DOMParser: globalThis.DOMParser };
  t.after(() => { for (const [k, v] of Object.entries(previous)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } });
  globalThis.location = location;
  const storage = new Map(initialStorage);
  globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, val) => storage.set(key, String(val)), removeItem: key => storage.delete(key) };
  function fakeElement() {
    let text = "";
    return { children: [], listeners: {}, dataset: {}, scrollHeight: 0, scrollTop: 0, clientHeight: 0,
      removeAttribute(name) { delete this[name]; },
      get textContent() { return text + this.children.map(child => child.textContent).join(""); },
      set textContent(value) { text = value; this.children = []; },
      replaceChildren(...children) { text = ""; this.children = children; },
      append(...children) { this.children.push(...children); },
      addEventListener(name, fn) { this.listeners[name] = fn; } };
  }
  globalThis.document = { createElement: fakeElement };
  const elements = new Map();
  const container = { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, Object.assign(fakeElement(), { value: "", hidden: false, disabled: false }));
    return elements.get(selector);
  } };
  const module = M.mount(container, { getDocument, post, canEdit: () => true, delay: async () => {}, random: () => 0 });
  return { module, container, storage, get: selector => container.querySelector(selector) };
}
function dockFixture(entries = [["Loď A", "Transport Ship", "Ukotvena v hangáru"], ["Loď B", "Transport Ship", "Ukotvena v hangáru"]], empty = 0) {
  const hangars = entries.map(([name, type, status]) => ({
    querySelector(selector) {
      if (selector === ".nazev-lodi") return { textContent: name };
      if (selector.includes("Typ lodě")) return { closest: () => ({ nextElementSibling: { textContent: type } }) };
      if (selector.includes("Stav lodi")) return { closest: () => ({ nextElementSibling: { textContent: status } }) };
      return null;
    }
  })).concat(Array.from({ length: empty }, () => ({ querySelector: () => null })));
  return { querySelector: selector => selector === "#upgrady" ? {} : null,
    querySelectorAll: selector => selector.endsWith(".hangar-zaklad") ? hangars.map(() => ({})) : hangars };
}
function shipDocs(initial, detail) {
  return async url => {
    const params = new URL(url).searchParams;
    if (params.get("p") === "doky") return dockFixture();
    if (params.has("mission")) return shipDetailWithOverview(detail(params.get("lod")), initial, params.get("lod"));
    return params.has("lod") ? shipOverview(initial, params.get("lod")) : initial;
  };
}
function shipDetailWithOverview(detail, overview, id, colors = {}) {
  const rows = shipOverview(overview, id, colors);
  return { ...detail, querySelectorAll: selector => selector === "table.table tr[onclick]" ?
    rows.querySelectorAll(selector) : detail.querySelectorAll(selector) };
}
function shipOverview(initial, id, colors = {}) {
  return { querySelectorAll: selector => initial.querySelectorAll(selector).map(row => {
    const original = row.getAttribute("onclick");
    const mission = /mission=(\d+)/.exec(original)[1];
    return { ...row, style: { color: colors[mission] || "green" },
      getAttribute: name => name === "onclick" ? original.replace(/lod=\d+/, `lod=${id}`) : row.getAttribute(name) };
  }) };
}
function selectShipMission(ui, index = 0) {
  const radio = ui.get("#sgo-ships-list-missions").children[index].children[0];
  radio.checked = true; radio.listeners.change();
}
function success(url, message = "Hotovo") {
  return { ok: true, redirected: false, url, json: async () => ({ success: true, message }) };
}

test("mission interface separates preparation, dispatch and session log", t => {
  const ui = setup(t, async () => ({}), async () => ({}));
  assert.match(ui.container.innerHTML, /aria-labelledby="sgo-missions-teams-title"[\s\S]*>Taktické tímy<\/h3>[\s\S]*id="sgo-missions-prepare"[\s\S]*id="sgo-missions-send"[\s\S]*<\/section>/);
  assert.match(ui.container.innerHTML, /aria-labelledby="sgo-ships-title"[\s\S]*>Kozmické lode<\/h3>/);
  assert.match(ui.container.innerHTML, /aria-labelledby="sgo-missions-progress-title"/);
  assert.match(ui.container.innerHTML, /role="log" aria-label="Denník misií"/);
  assert.match(ui.container.innerHTML, /sgo-missions-controls[\s\S]*sgo-ships-title[\s\S]*sgo-missions-teams-title[\s\S]*sgo-missions-progress/);
  assert.match(ui.container.innerHTML, /aria-describedby="sgo-ships-help"[\s\S]*id="sgo-ships-help"[^>]*role="tooltip"[\s\S]*Loď sa môže poškodiť alebo zničiť/);
  assert.match(ui.container.innerHTML, /aria-describedby="sgo-teams-help"[\s\S]*id="sgo-teams-help"[^>]*role="tooltip"[\s\S]*Agresívna taktika zvyšuje riziko zranenia a smrti/);
  assert.equal(ui.get("#sgo-missions-stop").disabled, true);
  assert.equal(ui.get("#sgo-missions-pending").hidden, true);
});

test("focusing mission help scrolls a clipped tooltip into view", t => {
  const ui = setup(t, async () => ({}), async () => ({}));
  const previous = globalThis.requestAnimationFrame;
  t.after(() => { if (previous === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = previous; });
  globalThis.requestAnimationFrame = callback => callback();
  const button = ui.get('[aria-describedby="sgo-teams-help"]');
  const controls = ui.get(".sgo-missions-controls");
  controls.getBoundingClientRect = () => ({ top: 100, bottom: 400 });
  ui.get("#sgo-teams-help").getBoundingClientRect = () => ({ top: 350, bottom: 500 });
  globalThis.document.activeElement = button;
  button.listeners.focus();
  assert.equal(controls.scrollTop, 100);
});

test("mission parsers prioritize planets and require strictly greater than 100 percent", () => {
  assert.deepEqual(M.missionList(list([card("1"), card("2", true)])).map(x => x.id), ["2", "1"]);
  const teams = M.missionTeams(detail([team("1", 100), team("2", 101), team("3", 150, false)]));
  assert.deepEqual(teams.filter(t => t.available && t.score > 100).map(t => t.id), ["2"]);
  assert.throws(() => M.missionList({ querySelector: () => null }), /Všetky/);
  assert.throws(() => M.missionTeams(detail([team("2", "??")])), /skóre/);
  assert.throws(() => M.missionList(list([card("1", false, "neznama")])), /Nerozpoznaný typ/);
});
test("only teams not on missions are eligible", () => {
  const row = (id, onMission) => element({ classes: onMission ? ["na-misi"] : [], children: {
    ".sg-toggle-btn": element({ attributes: { "data-tym-id": id } })
  } });
  assert.deepEqual(M.availableTeamIds({ querySelectorAll: () => [row("1", false), row("2", true)] }), ["1"]);
});
test("no available team avoids scanning missions", async t => {
  let requests = 0;
  const ui = setup(t, async () => { requests++; return { querySelectorAll: () => [
    element({ classes: ["na-misi"] })
  ] }; }, async () => { throw new Error("Unexpected POST"); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(requests, 1);
  assert.match(ui.get("#sgo-missions-progress-count").textContent, /0 \/ 0/);
  assert.match(ui.get("#sgo-missions-log").textContent, /Žiadny tím nie je voľný/);
});

function shipFixture({ price = "100", sendable = true, active = [], resources = null, shipA = "Loď A", missionId = "10", iconSrc = null } = {}) {
  const image = (title, src) => element({ attributes: { title, src } });
  const row = element({ attributes: { onclick: `location.href='game.php?page=jednotky&akce=kosmicke-lode&p=mise&mission=${missionId}&lod=1#mise-top';` },
    cells: [{ textContent: "Misia A" }, { textContent: "1" }, { textContent: "2" }, { textContent: "4% - 8%" },
      { querySelectorAll: () => [image("Můžete nalézt planetu", "./img/stavby/pl.png"), image("Zásoby neutronia", "./img/ne.png")] }] });
  const screen = {
    querySelectorAll: () => [{ value: "0" }, { value: "2", textContent: "Loď B (L: 3)" }],
    querySelector: selector => selector.startsWith("input") ? { value: "1" } : { textContent: shipA }
  };
  const url = `https://stargame-online.cz/www/game.php?page=jednotky&akce=kosmicke-lode&p=mise&mission=${missionId}&lod=1`;
  const iconPaths = { Naqiton: "./img/nq.png", Kredit: "./img/k.png", Neutronium: "./img/ne.png" };
  const costNodes = (resources || [[price, "Naqiton"]]).flatMap(([amount, title]) =>
    [{ nodeType: 3, textContent: amount }, { nodeType: 1, tagName: "IMG",
      getAttribute: key => ({ title, alt: title, src: iconSrc ?? iconPaths[title] ?? "./img/unknown.png", class: "img-posun" })[key] ?? null }]);
  const priceRow = { cells: [{}, { childNodes: costNodes }],
    querySelector: () => ({}) };
  const activeRows = active.map(([name, id, mission]) => ({ cells: [{ textContent: name }, {}, { textContent: `Mise č.${id} ${mission}` }] }));
  return {
    querySelector: selector => selector === ".prvni-screen" ? screen : selector === "table.table tr[onclick]" ? row : null,
    querySelectorAll: selector => selector === "table.table tr[onclick]" ? [row] : selector === "#probihajici-mise tr" ? activeRows : [],
    detail(shipId) {
      const form = { method: "post", getAttribute: () => url.replace("lod=1", `lod=${shipId}`),
        querySelector: selector => ({ value: selector.includes("id-lodi") ? shipId : missionId }) };
      const button = { value: "Odeslat", disabled: false, closest: () => form };
      return { querySelector: selector => selector === 'form button[name="send"]' && sendable ? button : null,
        querySelectorAll: selector => selector === "tr" ? [priceRow] : selector === "#probihajici-mise tr" ? activeRows : [] };
    }
  };
}
test("ship parsers include selected ship, rewards, costs and exact active mission", t => {
  const ui = setup(t, async () => ({}), async () => ({}));
  const doc = shipFixture();
  assert.deepEqual(M.availableShips(doc), [{ id: "2", name: "Loď B" }, { id: "1", name: "Loď A" }]);
  const mission = M.shipMissions(doc)[0];
  assert.deepEqual(mission.rewards, [
    { title: "Můžete nalézt planetu", src: "https://stargame-online.cz/img/stavby/pl.png" },
    { title: "Zásoby neutronia", src: "https://stargame-online.cz/img/ne.png" }
  ]);
  const invalid = shipFixture();
  invalid.querySelectorAll("table.table tr[onclick]")[0].cells[4].querySelectorAll = () => [
    element({ attributes: { title: "Odmena", src: "https://example.com/icon.png" } })
  ];
  assert.throws(() => M.shipMissions(invalid), /adresa ikony/);
  assert.equal(M.shipDetail(doc.detail("1"), "10", "1").price, "100 Naqiton");
  const threeCosts = M.shipDetail(shipFixture({ resources: [["100", "Naqiton"], ["20", "Kredit"], ["3", "Neutronium"]] }).detail("1"), "10", "1");
  assert.equal(threeCosts.price, "100 Naqiton 20 Kredit 3 Neutronium");
  assert.deepEqual(threeCosts.priceParts.filter(part => part.src).map(part => part.title), ["Naqiton", "Kredit", "Neutronium"]);
  assert.throws(() => M.shipDetail(shipFixture({ iconSrc: "https://example.com/icon.png" }).detail("1"), "10", "1"), /adresa ikony/);
  assert.throws(() => M.shipDetail(shipFixture({ iconSrc: "" }).detail("1"), "10", "1"), /ikona ceny/);
  assert.throws(() => M.shipDetail(shipFixture({ resources: [["100", ""]] }).detail("1"), "10", "1"), /mena/);
  assert.equal(M.shipDetail(shipFixture({ sendable: false }).detail("1"), "10", "1").available, false);
  assert.throws(() => M.shipDetail(doc.detail("1"), "10", "2"), /formulár/);
  const running = shipFixture({ active: [["Loď A", "10", "Misia A"]] });
  assert.equal(M.shipSent(running, { name: "Loď A" }, mission), true);
  assert.equal(M.shipSent(running, { name: "Loď B" }, mission), false);
  assert.equal(M.shipSent(running, { name: "Loď A" }, { ...mission, id: "100" }), false);
  assert.equal(ui.get("#sgo-ships-send").disabled, true);
});
test("ship dispatch verifies each response and blocks ambiguous results without retry", async t => {
  let posts = 0;
  const initial = shipFixture();
  const ui = setup(t, shipDocs(initial, id => initial.detail(id)), async url => {
    posts++;
    return { ok: true, url, text: async () => "result" };
  });
  globalThis.DOMParser = class { parseFromString() { return shipFixture(); } };
  await ui.get("#sgo-ships-load").listeners.click();
  selectShipMission(ui);
  const details = ui.get("#sgo-ships-list-missions").children[0].children[1].children;
  assert.equal(details.length, 4);
  assert.equal(details[3].children[0].textContent, "Cena za loď:");
  assert.equal(details[3].children[1].textContent, "100");
  assert.equal(details[3].children[2].src, "https://stargame-online.cz/img/nq.png");
  assert.equal(details[3].children[2].alt, "Naqiton");
  assert.equal(details[2].children[1].src, "https://stargame-online.cz/img/stavby/pl.png");
  assert.equal(details[2].children[1].alt, "Můžete nalézt planetu");
  assert.equal(details[2].children[1].title, "Můžete nalézt planetu");
  assert.equal(details[2].children[2].alt, "Zásoby neutronia");
  await ui.get("#sgo-ships-send").listeners.click();
  assert.equal(posts, 1);
  assert.ok(ui.storage.has("sgo-missions-pending"));
  await ui.get("#sgo-ships-send").listeners.click();
  assert.equal(posts, 1);
  assert.match(ui.get("#sgo-missions-log").textContent, /výsledok nie je istý/);
});
test("changed ship mission costs stop dispatch before posting", async t => {
  let detailReads = 0;
  let posts = 0;
  const initial = shipFixture();
  const ui = setup(t, shipDocs(initial, id => shipFixture({ price: ++detailReads > 2 ? "200" : "100" }).detail(id)),
    async () => { posts++; });
  await ui.get("#sgo-ships-load").listeners.click();
  selectShipMission(ui);
  await ui.get("#sgo-ships-send").listeners.click();
  assert.equal(posts, 0);
  assert.match(ui.get("#sgo-missions-log").textContent, /cena sa zmenila/);
});
test("mission prices show game icons and separate different selected ship costs", async t => {
  const initial = shipFixture();
  let requests = 0;
  const docs = shipDocs(initial, id => shipFixture({ resources: id === "1" ?
    [["52 664 995", "Naqiton"], [", 3", "Neutronium"]] :
    [["400", "Naqiton"], [", 20", "Kredit"]] }).detail(id));
  const ui = setup(t, async url => { requests++; return docs(url); }, async () => { throw new Error("Unexpected POST"); });
  await ui.get("#sgo-ships-load").listeners.click();
  let details = ui.get("#sgo-ships-list-missions").children[0].children[1].children;
  assert.equal(details.length, 5);
  assert.equal(details[3].children[0].textContent, "Loď B:");
  assert.equal(details[3].children[1].textContent, "400");
  assert.equal(details[3].children[2].title, "Naqiton");
  assert.equal(details[3].children[4].src, "https://stargame-online.cz/img/k.png");
  assert.equal(details[4].children[0].textContent, "Loď A:");
  assert.equal(details[4].children[1].textContent, "52 664 995");
  assert.equal(details[4].children[3].textContent, ", 3");
  assert.equal(details[4].children[4].title, "Neutronium");
  const before = requests;
  const checkbox = ui.get("#sgo-ships-list").children[1].children[0];
  checkbox.checked = false; checkbox.listeners.change();
  details = ui.get("#sgo-ships-list-missions").children[0].children[1].children;
  assert.equal(details.length, 4);
  assert.equal(details[3].children[0].textContent, "Cena za loď:");
  assert.equal(requests, before);
});
test("ship dispatch skips unavailable ships and confirms a successful dispatch", async t => {
  const posts = [];
  const initial = shipFixture();
  const ui = setup(t, shipDocs(initial, id => shipFixture({ sendable: id === "1" }).detail(id)), async (url, opts) => {
    posts.push(Object.fromEntries(opts.body));
    return { ok: true, url, text: async () => "result" };
  });
  globalThis.DOMParser = class { parseFromString() { return shipFixture({ active: [["Loď A", "10", "Misia A"]] }); } };
  await ui.get("#sgo-ships-load").listeners.click();
  assert.match(ui.get("#sgo-ships-list-missions").children[0].children[1].children[4].textContent, /1 z 2 vybraných lodí/);
  selectShipMission(ui);
  await ui.get("#sgo-ships-send").listeners.click();
  assert.deepEqual(posts, [{ "id-lodi": "1", mise: "10", send: "Odeslat" }]);
  assert.equal(ui.storage.has("sgo-missions-pending"), false);
  assert.match(ui.get("#sgo-missions-log").textContent, /Loď B: misia nie je dostupná/);
  assert.match(ui.get("#sgo-missions-log").textContent, /Vyslaných lodí: 1/);
});
test("dock overview warns about empty slots and validates every ship", () => {
  const available = [{ id: "1", name: "Starter" }, { id: "2", name: "Loď B" }];
  const dock = dockFixture([["Starter", "Conquest Ship", "Ukotvena v hangáru"],
    ["Loď B", "Transport Ship", "Ukotvena v hangáru"], ["Na misii", "Transport Ship", "Na misi"]], 2);
  const result = M.dockShips(dock, available);
  assert.equal(result.empty, 2);
  assert.deepEqual(result.ships.map(ship => ship.id), ["1", "2", null]);
  assert.throws(() => M.dockShips(dock, available.slice(0, 1)), /Nesúhlasí/);
  assert.throws(() => M.dockShips({ ...dock, querySelectorAll: selector => selector.endsWith(".hangar-zaklad") ? [{}] : [] }, []), /počet hangárov/);
});
test("overview updates available missions with selected ships and leaves Starter unchecked", async t => {
  const first = shipFixture({ shipA: "Starter" });
  const second = shipFixture({ shipA: "Starter", missionId: "20" });
  const base = { ...first, querySelectorAll: selector => selector === "table.table tr[onclick]" ?
    [...first.querySelectorAll(selector), ...second.querySelectorAll(selector)] : first.querySelectorAll(selector) };
  const docks = dockFixture([["Starter", "Conquest Ship", "Ukotvena v hangáru"],
    ["Loď B", "Transport Ship", "Ukotvena v hangáru"], ["Na misii", "Transport Ship", "Na misi"]], 1);
  const posts = [];
  const ui = setup(t, async url => {
    const p = new URL(url).searchParams;
    if (p.get("p") === "doky") return docks;
    if (!p.has("mission")) return p.has("lod") ? shipOverview(base, p.get("lod")) : base;
    return shipDetailWithOverview(shipFixture({ shipA: "Starter", missionId: p.get("mission"),
      sendable: p.get("mission") === "10" ? p.get("lod") === "2" : p.get("lod") === "1" }).detail(p.get("lod")), base, p.get("lod"));
  }, async (url, opts) => { posts.push(Object.fromEntries(opts.body)); return { ok: true, url, text: async () => "" }; });
  globalThis.DOMParser = class { parseFromString() { return shipFixture({ active: [["Loď B", "10", "Misia A"]] }); } };
  await ui.get("#sgo-ships-load").listeners.click();
  const choices = ui.get("#sgo-ships-list").children;
  assert.equal(choices[0].children[0].checked, false);
  assert.equal(choices[1].children[0].checked, true);
  assert.equal(choices[2].children[0].disabled, true);
  assert.match(ui.get("#sgo-ships-docks").textContent, /Voľné miesto v dokoch: 1/);
  let missions = ui.get("#sgo-ships-list-missions").children;
  assert.equal(missions.length, 1);
  assert.equal(missions[0].children[0].value, "10");
  assert.match(missions[0].children[1].children[1].textContent, /Level 1 · 2 h · Poškodenie 4% - 8%/);
  choices[0].children[0].checked = true; choices[0].children[0].listeners.change();
  missions = ui.get("#sgo-ships-list-missions").children;
  assert.deepEqual(missions.map(row => row.children[0].value), ["10", "20"]);
  choices[0].children[0].checked = false; choices[0].children[0].listeners.change();
  choices[1].children[0].checked = false; choices[1].children[0].listeners.change();
  assert.equal(ui.get("#sgo-ships-list-missions").children.length, 0);
  assert.match(ui.get("#sgo-ships-list-missions").textContent, /Vyber aspoň jednu voľnú loď/);
  assert.equal(ui.get("#sgo-ships-send").disabled, true);
  choices[1].children[0].checked = true; choices[1].children[0].listeners.change();
  selectShipMission(ui);
  await ui.get("#sgo-ships-send").listeners.click();
  assert.deepEqual(posts.map(post => post["id-lodi"]), ["2"]);
});
test("overview shows no mission if none of the selected ships can send", async t => {
  const initial = shipFixture();
  const ui = setup(t, shipDocs(initial, id => shipFixture({ sendable: false }).detail(id)), async () => { throw new Error("Unexpected POST"); });
  await ui.get("#sgo-ships-load").listeners.click();
  assert.equal(ui.get("#sgo-ships-list-missions").children.length, 0);
  assert.match(ui.get("#sgo-ships-list-missions").textContent, /nie je dostupná žiadna misia/);
  assert.equal(ui.get("#sgo-ships-send").disabled, true);
});
test("per-ship preloading skips red missions after the initial combined request", async t => {
  const first = shipFixture();
  const second = shipFixture({ missionId: "20" });
  const rows = [...first.querySelectorAll("table.table tr[onclick]"), ...second.querySelectorAll("table.table tr[onclick]")];
  rows[0].style = { color: "green" }; rows[1].style = { color: "red" };
  const base = { ...first, querySelectorAll: selector => selector === "table.table tr[onclick]" ? rows : first.querySelectorAll(selector) };
  const details = [];
  const ui = setup(t, async url => {
    const p = new URL(url).searchParams;
    if (p.get("p") === "doky") return dockFixture();
    if (p.has("mission")) {
      details.push(`${p.get("mission")}:${p.get("lod")}`);
      return shipDetailWithOverview(shipFixture({ missionId: p.get("mission") }).detail(p.get("lod")), base, p.get("lod"),
        p.get("lod") === "1" ? { "20": "red" } : { "10": "red" });
    }
    return p.has("lod") ? shipOverview(base, p.get("lod"), p.get("lod") === "1" ? { "20": "red" } : { "10": "red" }) : base;
  }, async () => { throw new Error("Unexpected POST"); });
  await ui.get("#sgo-ships-load").listeners.click();
  assert.deepEqual(details.sort(), ["10:1", "10:2", "20:2"]);
  assert.equal(ui.get("#sgo-ships-list-missions").children.length, 2);
  assert.match(ui.get("#sgo-missions-progress-count").textContent, /2 \/ 2/);
  assert.throws(() => M.shipMissionCandidates(shipOverview(base, "1"), "2", M.shipMissions(base)), /Nerozpoznaný/);
});
test("preload reuses overview and details and selection requires no requests", async t => {
  const first = shipFixture();
  const second = shipFixture({ missionId: "20" });
  const base = { ...first, querySelectorAll: selector => selector === "table.table tr[onclick]" ?
    [...first.querySelectorAll(selector), ...second.querySelectorAll(selector)] : first.querySelectorAll(selector) };
  const requests = [];
  const ui = setup(t, async url => {
    const p = new URL(url).searchParams;
    requests.push(`${p.get("p")}:${p.get("mission") || ""}:${p.get("lod") || ""}`);
    if (p.get("p") === "doky") return dockFixture();
    if (!p.has("mission")) return base;
    return shipDetailWithOverview(shipFixture({ missionId: p.get("mission") }).detail(p.get("lod")), base, p.get("lod"));
  }, async () => { throw new Error("Unexpected POST"); });
  await ui.get("#sgo-ships-load").listeners.click();
  assert.equal(requests.length, 6);
  assert.deepEqual(requests.filter(request => /^mise:\d+:/.test(request)).sort(),
    ["mise:10:1", "mise:10:2", "mise:20:1", "mise:20:2"]);
  const choice = ui.get("#sgo-ships-list").children[0].children[0];
  choice.checked = false; choice.listeners.change();
  selectShipMission(ui);
  assert.equal(requests.length, 6);
});
test("Starter can be explicitly selected for dispatch", async t => {
  const initial = shipFixture({ shipA: "Starter" });
  const docks = dockFixture([["Starter", "Conquest Ship", "Ukotvena v hangáru"], ["Loď B", "Transport Ship", "Ukotvena v hangáru"]]);
  const posts = [];
  const ui = setup(t, async url => {
    const p = new URL(url).searchParams;
    if (p.get("p") === "doky") return docks;
    return p.has("mission") ? shipDetailWithOverview(initial.detail(p.get("lod")), initial, p.get("lod")) : p.has("lod") ? shipOverview(initial, p.get("lod")) : initial;
  }, async (url, opts) => { posts.push(Object.fromEntries(opts.body)); return { ok: true, url, text: async () => "" }; });
  globalThis.DOMParser = class { parseFromString() { return shipFixture({ active: [["Starter", "10", "Misia A"]] }); } };
  await ui.get("#sgo-ships-load").listeners.click();
  const choices = ui.get("#sgo-ships-list").children;
  choices[0].children[0].checked = true; choices[0].children[0].listeners.change();
  choices[1].children[0].checked = false; choices[1].children[0].listeners.change();
  selectShipMission(ui);
  await ui.get("#sgo-ships-send").listeners.click();
  assert.deepEqual(posts.map(post => post["id-lodi"]), ["1"]);
});

test("tactic uses diplomatic category first and exact 130 percent threshold", () => {
  assert.equal(M.chooseTactic("diplomaticka", 150).value, "diplomaticky");
  assert.equal(M.chooseTactic("diplomaticka", 101).value, "diplomaticky");
  assert.equal(M.chooseTactic("bojova", 129.9).value, "opatrny");
  assert.equal(M.chooseTactic("bojova", 130).value, "agresivni");
  assert.equal(M.chooseTactic("vedecka", 150).value, "agresivni");
  assert.throws(() => M.chooseTactic("neznama", 150), /Nerozpoznaný/);
});

test("dispatch skips low scores, prefers planet missions and does not repeat sent teams", async t => {
  const calls = [];
  const docs = async url => {
    const p = new URL(url).searchParams;
    if (p.get("s") === "mise") return list([card("1"), card("2", true)]);
    return detail([team("1", p.get("id") === "2" ? 100 : 110), team("2", 101)], p.get("id"));
  };
  const ui = setup(t, withTeams(docs), async (url, opts) => { calls.push(Object.fromEntries(opts.body)); return success(url); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(calls.map(x => [x.tym_id, x.mise_id]), [["1", "1"], ["2", "2"]]);
  assert.match(ui.get("#sgo-missions-log").textContent, /Tím 1 má 100 %, nevysielam/);
  assert.match(ui.get("#sgo-missions-log").textContent, /Vyslaných tímov: 2/);
  assert.deepEqual(calls.map(x => x.taktika), ["opatrny", "opatrny"]);
});

test("dispatch chooses each team's first suitable mission and reuses each detail once", async t => {
  const reads = [];
  const posts = [];
  const docs = async url => {
    const p = new URL(url).searchParams;
    reads.push(`${p.get("s")}:${p.get("id") || ""}`);
    if (p.get("s") === "stanka") return teamOverview(["1", "2", "3"]);
    if (p.get("s") === "mise") return list([card("1"), card("2", true), card("3")]);
    return detail(p.get("id") === "2" ?
      [team("1", 130), team("2", 101), team("3", 100)] :
      [team("1", 150), team("2", 150), team("3", 101)], p.get("id"));
  };
  const ui = setup(t, docs, async (url, opts) => { posts.push(Object.fromEntries(opts.body)); return success(url); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(posts.map(post => [post.tym_id, post.mise_id]), [["1", "2"], ["2", "2"], ["3", "1"]]);
  assert.deepEqual(reads, ["stanka:", "mise:", "mise_detail:2", "mise_detail:1"]);
  assert.match(ui.get("#sgo-missions-log").textContent, /Tím 3 má 100 %, nevysielam/);
  assert.match(ui.get("#sgo-missions-progress-count").textContent, /3 \/ 3/);
});

test("an explicitly rejected team continues to its next priority without repeating details", async t => {
  const reads = [];
  const calls = [];
  const ui = setup(t, async url => {
    const p = new URL(url).searchParams;
    reads.push(`${p.get("s")}:${p.get("id") || ""}`);
    if (p.get("s") === "stanka") return teamOverview(["1", "2"]);
    if (p.get("s") === "mise") return list([card("1"), card("2", true)]);
    return detail([team("1", 101), team("2", 101)], p.get("id"));
  }, async (url, options) => {
    const values = Object.fromEntries(options.body); calls.push(values);
    return { ...success(url), json: async () => ({ success: !(values.tym_id === "1" && values.mise_id === "2"), message: "Odpoveď hry" }) };
  });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(calls.map(call => [call.tym_id, call.mise_id]), [["1", "2"], ["1", "1"], ["2", "2"]]);
  assert.deepEqual(reads, ["stanka:", "mise:", "mise_detail:2", "mise_detail:1"]);
  const error = ui.get("#sgo-missions-log").children.find(entry => entry.className === "sgo-missions-log-error");
  assert.match(error.textContent, /CHYBA:.*Odpoveď hry/);
});

test("dispatch sends selected tactics and logs them, without sending unavailable tactics", async t => {
  const calls = [];
  const docs = async url => {
    const p = new URL(url).searchParams;
    if (p.get("s") === "mise") return list([card("1", true, "diplomaticka"), card("2", false, "bojova")]);
    return detail(p.get("id") === "1" ? [team("1", 150)] : [team("2", 130)], p.get("id"));
  };
  const ui = setup(t, withTeams(docs), async (url, opts) => { calls.push(Object.fromEntries(opts.body)); return success(url); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.deepEqual(calls.map(x => x.taktika), ["diplomaticky", "agresivni"]);
  assert.match(ui.get("#sgo-missions-log").textContent, /taktika diplomatická/);
  assert.match(ui.get("#sgo-missions-log").textContent, /taktika agresívna/);
});

test("dispatch stops if chosen tactic is missing from game detail", async t => {
  let posts = 0;
  const ui = setup(t, withTeams(async url => new URL(url).searchParams.get("s") === "mise" ? list([card("1")]) : detail([team("1", 130)], "1", ["opatrny"])),
    async url => { posts++; return success(url); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(posts, 0);
  assert.match(ui.get("#sgo-missions-log").textContent, /taktika agresívna nie je v detaile dostupná/);
});

test("ambiguous response blocks further actions until acknowledged", async t => {
  let posts = 0;
  const ui = setup(t, withTeams(async url => new URL(url).searchParams.get("s") === "mise" ? list([card("1", true)]) : detail([team("1", 120)])),
    async () => { posts++; throw new Error("offline"); });
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(posts, 1);
  assert.ok(ui.storage.has("sgo-missions-pending"));
  assert.equal(ui.get("#sgo-missions-pending").hidden, false);
  assert.match(ui.get("#sgo-missions-log").children.at(-1).textContent, /CHYBA:.*offline/);
  assert.equal(ui.get("#sgo-missions-log").children.at(-1).className, "sgo-missions-log-error");
  await ui.get("#sgo-missions-send").listeners.click();
  assert.equal(posts, 1);
  ui.get("#sgo-missions-ack").listeners.click();
  assert.equal(ui.storage.has("sgo-missions-pending"), false);
});

test("pending actions and highlighted errors survive remounting", t => {
  const entries = ["8:39:34 · Bežná správa", "8:39:35 · CHYBA: Neistá odpoveď hry"];
  const ui = setup(t, async () => ({}), async () => ({}), [
    ["sgo-missions-pending", "{}"], ["sgo-missions-log", JSON.stringify(entries)]
  ]);
  assert.equal(ui.get("#sgo-missions-pending").hidden, false);
  assert.equal(ui.get("#sgo-missions-log").children[0].className, undefined);
  assert.equal(ui.get("#sgo-missions-log").children[1].className, "sgo-missions-log-error");
  assert.equal(ui.get("#sgo-missions-log").children[1].textContent, entries[1]);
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
  assert.equal(ui.get("#sgo-missions-bar").dataset.state, "done");
  assert.equal(ui.get("#sgo-missions-bar-bar").value, 2);
  assert.equal(ui.get("#sgo-missions-bar-bar").max, 2);
  assert.match(ui.get("#sgo-missions-bar-phase").textContent, /2\/2/);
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
  const ui = setup(t, withTeams(docs), async (url, opts) => {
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
  const ui = setup(t, withTeams(async url => new URL(url).searchParams.get("s") === "mise" ? list([card("1")]) : detail([team("1", 120), team("2", 140)])),
    async url => { posts++; await gate; return success(url); });
  const running = ui.get("#sgo-missions-send").listeners.click();
  while (!posts) await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.get("#sgo-missions-bar").dataset.state, "running");
  assert.equal(ui.get("#sgo-missions-bar-bar").value, 0);
  assert.equal(ui.get("#sgo-missions-bar-bar").max, 2);
  assert.ok(ui.storage.has("sgo-missions-pending"));
  assert.equal(ui.get("#sgo-missions-pending").hidden, true, "normal in-flight requests do not show an ambiguous-result warning");
  assert.equal(ui.module.isWorking, true);
  ui.get("#sgo-missions-stop").listeners.click();
  release();
  await running;
  assert.equal(posts, 1);
  assert.equal(ui.module.isWorking, false);
  assert.equal(ui.get("#sgo-missions-bar").dataset.state, "stopped");
  assert.equal(ui.get("#sgo-missions-bar-bar").value, 1);
  assert.match(ui.get("#sgo-missions-log").textContent, /Zastavené používateľom/);
});
