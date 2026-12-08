const { test } = require("node:test");
const assert = require("node:assert/strict");
const I = require("../war-intel.js");

function spyDoc({ target = "Jared", count = "24", available = "10 000", action = "game.php?page=jednotky&utok=7&cil=Jared", options = ["Planet"] } = {}) {
  const field = { name: "pocet_druzic", closest: () => ({ textContent: `Sonda ${available} ks`, querySelector: () => ({ textContent: "Sonda" }) }) };
  const submit = { name: "zautocit", value: "Zaútočit", type: "submit" };
  const fields = [field, { name: "cas", type: "hidden", value: "fresh-token" }, submit];
  fields.namedItem = name => fields.find(item => item.name === name);
  const form = {
    method: "post", elements: fields, getAttribute: () => action,
    querySelector: () => submit,
    querySelectorAll: selector => selector.startsWith("input") ? [field] : options.map(value => ({ value, textContent: value }))
  };
  const link = { getAttribute: () => action, querySelector: () => ({ textContent: count }),
    childNodes: [{ nodeType: 3, textContent: "Špionážní 24" }] };
  return {
    URL: "https://game.test/game.php",
    body: { cloneNode: () => ({ querySelectorAll: () => [], textContent: "" }) },
    querySelectorAll: selector => selector === "a.lowopacity" ? [link] : [],
    querySelector: selector => selector === "#formular" ? form : selector === "#nepritele" ? { textContent: target } : null
  };
}
function resultDoc({ victory = true, planet = "Planet", target = "Jared", sent = 1400, losses = 140, label = "Univerzál", value = "0", green = null, imageClass = "" } = {}) {
  const unit = { textContent: "Sonda", querySelector: s => ({ textContent: s === ".g" ? String(sent) : String(losses) }) };
  const row = {
    querySelector: s => s === "strong" ? { textContent: label } : s === ".w" && !green ? { textContent: value } :
      s === "img" && imageClass ? { getAttribute: () => imageClass } : null,
    querySelectorAll: s => s === ".g" ? (green || []).map(textContent => ({ textContent })) : []
  };
  const box = { textContent: planet, querySelector: () => ({ textContent: victory ? "Vítězství!" : "Porážka!" }) };
  return { querySelector: selector => ({
    "#datapl h2": { textContent: victory ? "Vítězství!" : "Porážka!" },
    "#datapl": box, "#obranj > .n": { textContent: target }, "#obranj tr": row
  })[selector] || null, querySelectorAll: selector => selector === "#nasej tr" ? [unit] : [] };
}
const request = { owner: "mayk", target: "Jared", planet: "Planet", field: "uni", time: 1000 };
const address = "https://game.test/game.php?page=jednotky&utok=7&cil=Jared";

test("spy choices use the user's exact discovery counts", () => {
  assert.deepEqual(I.FIELDS.map(field => field[2]), [100, 300, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800]);
});

test("spy form validates target, planet, inventory, limit and destination before posting", () => {
  const payload = I.spyForm(spyDoc(), address, "Jared", "Planet", "uni");
  assert.equal(payload.body.get("pocet_druzic"), "1400");
  assert.equal(payload.body.get("planeta2"), "Planet");
  assert.equal(payload.body.get("cas"), "fresh-token");
  assert.equal(payload.body.get("zautocit"), "Zaútočit");
  assert.throws(() => I.spyForm(spyDoc({ available: "500" }), address, "Jared", "Planet", "uni"), /Chýbajú sondy/);
  assert.throws(() => I.spyForm(spyDoc({ count: "0" }), address, "Jared", "Planet", "uni"), /limit/);
  assert.throws(() => I.spyForm(spyDoc(), address, "Jared", "Other", "uni"), /Planéta/);
  assert.throws(() => I.spyForm(spyDoc({ target: "Other" }), address, "Jared", "Planet", "uni"), /dostupná/);
  assert.throws(() => I.spyForm(spyDoc({ action: "https://other.test/game.php?page=jednotky&utok=7&cil=Jared" }), address, "Jared", "Planet", "uni"), /adresa/);
  assert.throws(() => I.spyForm(spyDoc(), address, "Jared", "Planet", "unknown"), /informáciu/);
});

test("spy results distinguish zero from failure and check target, planet and losses", () => {
  assert.deepEqual(I.readResult(resultDoc(), request), { ...request, outcome: "success", label: "Univerzál", value: "0", losses: 140 });
  assert.equal(I.readResult(resultDoc({ victory: false }), request).outcome, "failure");
  assert.throws(() => I.readResult(resultDoc({ planet: "Other" }), request), /hráča a planétu/);
  assert.throws(() => I.readResult(resultDoc({ target: "Other" }), request), /hráča a planétu/);
  assert.throws(() => I.readResult(resultDoc({ sent: 1300 }), request), /sond/);
  assert.throws(() => I.readResult(resultDoc({ losses: 1401 }), request), /sond/);
  assert.throws(() => I.readResult(resultDoc({ value: "???" }), request), /hodnotu/);
});

test("spy result accepts a differently capitalized target but not a different name", () => {
  assert.equal(I.readResult(resultDoc({ target: "jared" }), request).outcome, "success");
  assert.throws(() => I.readResult(resultDoc({ target: "Jareď" }), request), /hráča a planétu/);
});

test("successful text findings use the value after the verified green discovery marker", () => {
  const type = { ...request, field: "type" };
  const doc = resultDoc({ sent: 500, losses: 150, label: "Typ planety", green: ["Zjištěno", "Vrak lodi"] });
  assert.deepEqual(I.readResult(doc, type), { ...type, outcome: "success", label: "Typ planety", value: "Vrak lodi", losses: 150 });
  for (const green of [["Vrak lodi"], ["Iné", "Vrak lodi"], ["Zjištěno", "???"], ["Zjištěno", ""]]) {
    assert.throws(() => I.readResult(resultDoc({ sent: 500, green }), type), /hodnotu/);
  }
});

test("journal rejects malformed and unknown data rather than enabling a retry", () => {
  assert.deepEqual(I.readState(null), { pending: null, reports: [] });
  assert.throws(() => I.readState({ pending: {}, reports: [] }), /neplatné/);
  assert.throws(() => I.readState({ pending: { ...request, field: "bad" }, reports: [] }), /neplatné/);
  assert.throws(() => I.readState({ pending: null, reports: [{ ...request, outcome: "success" }] }), /neplatné/);
});

function archivedSpy({ owner = "mayk", target = "Jared", sent = 1400, outcome = "Zjistili jsme informace", label = "Univerzál", value = "0", imageClass = "", planet = "Planet", id = "123" } = {}) {
  const cells = values => ({ querySelectorAll: () => values.map(textContent => ({ textContent })) });
  const image = { getAttribute: () => imageClass };
  const first = { querySelectorAll: () => [{}, {}, { querySelector: () => imageClass ? image : null }] };
  const rows = [first, cells(["Družice", label]), cells([]), cells([String(sent), "Zjištěno"]), cells(["140", value])];
  const link = { getAttribute: name => name === "data-utocnik" ? owner : `?page=vesmir&hledat=${target}` };
  const summary = { textContent: `Špionažní útok ${outcome} na planetě „${planet}“` };
  return {
    querySelector: selector => selector === ".recon-report-target a[href]" ? link : selector === ".summary" ? summary :
      selector === ".recon-report-meta" ? { textContent: `#${id} » 16:00:01, 26.11.2026` } : null,
    querySelectorAll: () => rows
  };
}
test("imports only verified outgoing spy findings from the report page", () => {
  const entries = [
    archivedSpy(), archivedSpy({ outcome: "Nepřítel odrazil náš útok" }),
    archivedSpy({ owner: "other" }), archivedSpy({ target: "Other" }),
    archivedSpy({ value: "???" }), archivedSpy({ sent: 9999 })
  ];
  const reports = I.readSpyReports({ querySelectorAll: () => entries }, "mayk", "Jared");
  assert.equal(reports.length, 1);
  assert.equal(reports[0].field, "uni");
  assert.equal(reports[0].planet, "Planet");
  assert.equal(reports[0].value, "0");
  assert.equal(reports[0].reportId, "123");
  const planet = I.readSpyReports({ querySelectorAll: () => [archivedSpy({ sent: 500, label: "Typ planety", value: "Vrak lodi" })] }, "mayk", "Jared");
  assert.equal(planet[0].field, "type");
  assert.equal(planet[0].value, "Vrak lodi");
});

test("recon matches target capitalization without conflating different accented names", () => {
  const entries = [archivedSpy({ target: "jared" }), archivedSpy({ target: "Jareď", id: "124" })];
  const doc = { querySelectorAll: () => entries };
  assert.equal(I.readSpyReports(doc, "mayk", "Jared").length, 1);
  assert.equal(I.readRecent(doc, "Jared").length, 1);
});

test("planet sprites come only from the verified type result or report", () => {
  const type = { ...request, field: "type" };
  const options = { sent: 500, green: ["Zjištěno", "Vrak lodi"], imageClass: "pln pln-80 pln-80-16" };
  const report = I.readResult(resultDoc(options), type);
  assert.equal(report.planetSprite, 16);
  const imported = I.readSpyReports({ querySelectorAll: () => [archivedSpy({
    sent: 500, label: "Typ planety", value: "Vrak lodi", imageClass: options.imageClass
  })] }, "mayk", "Jared")[0];
  assert.equal(imported.planetSprite, 16);
  for (const imageClass of ["pln-80-0", "pln-80-41", "pln-80-16 pln-80-17", "other"]) {
    assert.equal(I.readResult(resultDoc({ ...options, imageClass }), type).planetSprite, undefined);
  }
  assert.equal(I.readResult(resultDoc({ ...options, victory: false }), type).planetSprite, undefined);
  assert.equal(I.readResult(resultDoc({ imageClass: options.imageClass }), request).planetSprite, undefined);
  assert.throws(() => I.readState({ pending: null, reports: [{ ...report, planetSprite: 999 }] }), /neplatné/);
});

test("a matching archived report enriches an old finding without duplicating it", () => {
  const old = { ...request, field: "type", outcome: "success", label: "Typ planety", value: "Vrak lodi", losses: 150 };
  const incoming = { ...old, time: old.time + 1000, reportId: "123", planetSprite: 16 };
  const merged = I.mergeReports([old], [incoming]);
  assert.equal(merged.changed, true);
  assert.equal(merged.reports.length, 1);
  assert.equal(merged.reports[0].planetSprite, 16);
  assert.equal(old.planetSprite, undefined);
  assert.equal(I.mergeReports(merged.reports, [incoming]).changed, false);
  assert.equal(I.mergeReports([{ ...old, value: "Iný typ", reportId: "123" }], [incoming]).reports[0].planetSprite, undefined);
  const caseVariant = { ...incoming, target: "jared" };
  assert.equal(I.mergeReports([old], [caseVariant]).reports.length, 1);
  assert.equal(I.mergeReports([old], [caseVariant]).reports[0].planetSprite, 16);
});
test("recon imports preserve more than 300 findings and isolate report IDs by owner", () => {
  const reports = Array.from({ length: 301 }, (_, i) => ({
    ...request, planet: `Planet-${i}`, time: 1000 + i, reportId: String(i),
    outcome: "success", label: "Univerzál", value: "1", losses: 0
  }));
  const imported = { ...reports[0], owner: "another", value: "2" };
  const merged = I.mergeReports(reports, [imported]);
  assert.equal(merged.reports.length, 302);
  assert.equal(I.readState({ pending: null, reports: merged.reports }).reports.length, 302);
});

class Element {
  constructor(doc) { this.ownerDocument = doc; this.children = []; this.listeners = {}; this.value = ""; this.classList = { toggle() {} }; this.style = {}; this.attributes = {}; this.dataset = {}; }
  append(...children) { this.children.push(...children); if (!this.value && children[0]?.value) this.value = children[0].value; }
  replaceChildren(...children) { this.children = []; this.value = ""; this.append(...children); }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; delete this[name]; }
  scrollIntoView() { this.scrolled = true; }
}
function fixture(t, saved = new Map(), owner = "mayk") {
  const old = globalThis.location;
  const oldSession = globalThis.sessionStorage;
  const session = new Map();
  globalThis.sessionStorage = { setItem: (key, value) => session.set(key, value), getItem: key => session.get(key) || null, removeItem: key => session.delete(key) };
  globalThis.location = { href: "https://game.test/game.php" };
  t.after(() => {
    if (old === undefined) delete globalThis.location; else globalThis.location = old;
    if (oldSession === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = oldSession;
  });
  const doc = { createElement: () => new Element(doc) };
  const container = new Element(doc);
  const elements = new Map();
  container.querySelector = selector => {
    if (!elements.has(selector)) elements.set(selector, new Element(doc));
    return elements.get(selector);
  };
  const state = { saved, posts: 0, mode: "success", owner };
  const unit = {
    textContent: "Stíhač - univerzál · Máme: 50 ks",
    querySelector: selector => selector === ".n" ? { textContent: "Stíhač - univerzál" } : null
  };
  const api = I.mount(container, {
    storage: { get: async key => state.saved.get(key), set: async (key, value) => {
      if (state.failJournal && key === I.KEY) throw new Error("Cannot save journal");
      if (state.failPending && value.pending) throw new Error("Cannot save pending");
      if (state.failDone && key === I.KEY && !value.pending && value.reports.length) throw new Error("Cannot save result");
      state.saved.set(key, structuredClone(value));
    } },
    getDocument: async url => {
      const params = new URL(url).searchParams;
      if (params.get("page") === "prehled") {
        if (state.failOwner) throw new Error("Offline");
        return { querySelector: () => ({ getAttribute: () => `?page=vesmir&hledat=${state.owner}` }) };
      }
      if (params.get("akce") === "rozvedka") {
        const page = Number(params.get("strana") || 1);
        state.reconCalls = (state.reconCalls || 0) + 1;
        if (state.reconFail === page) throw new Error("Recon offline");
        const entries = state.pages?.[page] || state.archived || [];
        const next = state.pages && page < state.pageCount
          ? [{ querySelector: () => ({ value: "Další útoky »" }), getAttribute: () => `game.php?page=jednotky&akce=rozvedka&strana=${page + 1}` }] : [];
        return { querySelector: selector => selector === ".contentStranky h1" ? { textContent: state.badRecon ? "Chyba" : "Rozvědka" } : null,
          querySelectorAll: selector => selector === "a[href]" ? next : entries };
      }
      if (params.get("akce") === "jednotky") return { querySelectorAll: () => [unit] };
      if (state.unavailable) return {
        body: { cloneNode: () => ({ querySelectorAll: () => [], textContent: "" }) },
        querySelectorAll: () => [], querySelector: () => null
      };
      return spyDoc({ target: params.get("cil") || "Jared", options: state.options || ["Planet"] });
    },
    postDocument: async (url, body) => {
      state.posts++;
      assert.equal(state.saved.get(I.KEY).pending.field, state.field || "uni");
      assert.equal(body.get("pocet_druzic"), state.probes || "1400");
      if (state.mode === "lost") throw new Error("Offline");
      const doc = resultDoc(state.result);
      doc.URL = "https://game.test/game.php";
      doc.body = { cloneNode: () => ({ querySelectorAll: () => [], textContent: "" }) };
      return doc;
    },
    log() {}, canEdit: () => true, navigate: async url => { state.destination = url; }, revealGame() {}, reconDelay: async () => {}
  });
  const get = name => container.querySelector(`#sgo-intel-${name}`);
  get("attack-type").value = "1";
  return { api, state, get, session };
}

test("successful spy saves journal and displays a verified zero", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  get("target").value = "Jared";
  await api.load();
  get("field").value = "uni";
  await api.send();
  assert.equal(state.posts, 1);
  assert.equal(state.saved.get(I.KEY).pending, null);
  assert.equal(state.saved.get(I.KEY).reports[0].value, "0");
  assert.match(get("status").textContent, /Univerzál: 0/);
  assert.equal(get("result").dataset.outcome, "success");
  assert.match(get("result").textContent, /Špionáž uspela.*Univerzál: 0.*140 sond/);
});

test("failed espionage is prominently marked without claiming a finding", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  get("field").value = "uni";
  state.result = { victory: false, losses: 475 };
  await api.send();
  assert.equal(state.posts, 1);
  assert.equal(get("result").hidden, false);
  assert.equal(get("result").dataset.outcome, "failure");
  assert.equal(get("result").textContent, "Špionáž neuspela · straty 475 sond.");
  assert.doesNotMatch(get("status").textContent, /Údaj platí/);
  get("planet").value = "Other"; get("planet").listeners.change();
  assert.equal(get("result").hidden, true);
});

test("a successful planet-type spy saves and displays its text without leaving the journal pending", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  get("target").value = "Jared";
  await api.load();
  get("field").value = "type";
  state.field = "type"; state.probes = "500";
  state.result = { sent: 500, losses: 150, label: "Typ planety", green: ["Zjištěno", "Vrak lodi"], imageClass: "pln pln-80 pln-80-16" };
  await api.send();
  assert.equal(state.posts, 1);
  assert.equal(state.saved.get(I.KEY).pending, null);
  assert.equal(state.saved.get(I.KEY).reports[0].value, "Vrak lodi");
  assert.match(get("status").textContent, /Typ planety: Vrak lodi/);
  const overview = get("planet-overview").children[0];
  assert.equal(state.saved.get(I.KEY).reports[0].planetSprite, 16);
  assert.equal(overview.children[0].style.backgroundPosition, "0 -1200px");
  assert.equal(overview.children[0].attributes["aria-label"], "Typ planéty: Vrak lodi");
  assert.equal(overview.children[1].children[1].textContent, "Planet");
  assert.equal(overview.children[1].children[2].textContent, "Hráč: Jared");
  assert.equal(overview.children[1].children[3].textContent, "Typ: Vrak lodi");
  const next = fixture(t, state.saved);
  await next.api.initialized;
  assert.equal(next.get("planet-overview").children[0].children[0].style.backgroundPosition, "0 -1200px");
});

test("loading an existing report adds its image to a previously saved finding", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  const archived = archivedSpy({ sent: 500, label: "Typ planety", value: "Vrak lodi", imageClass: "pln pln-80 pln-80-16" });
  const imported = I.readSpyReports({ querySelectorAll: () => [archived] }, "mayk", "Jared")[0];
  const { planetSprite, ...old } = imported;
  state.saved.set(I.KEY, { pending: null, reports: [old] });
  state.archived = [archived];
  get("target").value = "Jared";
  await api.load();
  assert.equal(state.saved.get(I.KEY).reports.length, 1);
  assert.equal(state.saved.get(I.KEY).reports[0].planetSprite, 16);
  assert.equal(get("planet-overview").children[0].children[0].style.backgroundPosition, "0 -1200px");
  assert.equal(state.posts, 0);
});

test("loading searches recon pages and displays all verified fields including unknown planet types", async t => {
  const { api, state, get } = fixture(t);
  state.options = ["Planet", "Other"];
  state.pageCount = 2;
  state.pages = {
    1: [archivedSpy({ planet: "Planet", id: "1", sent: 1000, label: "BS", value: "500" })],
    2: [archivedSpy({ planet: "Other", id: "2", sent: 900, label: "SDI", value: "200" }),
      archivedSpy({ planet: "Other", id: "3", sent: 500, label: "Typ planety", value: "Asteroid", imageClass: "pln pln-80 pln-80-1" }),
      archivedSpy({ planet: "Other", id: "4", owner: "different" })]
  };
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  assert.equal(state.reconCalls, 2);
  assert.equal(state.saved.get(I.KEY).reports.length, 3);
  const rows = get("types").children;
  assert.equal(rows.length, 2);
  const planet = rows.find(row => row.children[1].children[0].textContent === "Planet");
  assert.equal(planet.children[1].children[1].textContent, "Typ neznámy");
  assert.match(planet.children[1].children[3].textContent, /BS: 500/);
  const other = rows.find(row => row.children[1].children[0].textContent === "Other");
  assert.equal(other.children[1].children[1].textContent, "Asteroid");
  assert.match(other.children[1].children[3].textContent, /SDI: 200/);
  assert.match(get("scan-status").textContent, /Dostupný archív bol prejdený/);
  assert.equal(state.posts, 0);
});

test("mixed-case target loads and displays existing and archived findings and accepts its spy result", async t => {
  const stored = { ...request, target: "jared", field: "sdi", outcome: "success", label: "SDI", value: "77", losses: 0 };
  const stale = { ...stored, planet: "Lost" };
  const other = { ...stored, target: "Jareď", planet: "Lost" };
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports: [stored, stale, other] }]]));
  state.archived = [archivedSpy({ target: "jared", sent: 500, label: "Typ planety", value: "Les" })];
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  assert.equal(state.saved.get(I.KEY).reports.length, 3);
  assert.ok(state.saved.get(I.KEY).reports.some(report => report.target === "Jareď" && report.planet === "Lost"));
  assert.ok(!state.saved.get(I.KEY).reports.some(report => report.target === "jared" && report.planet === "Lost"));
  assert.equal(get("reports").children.length, 1);
  assert.match(get("types").children[0].children[1].children[3].textContent, /SDI: 77/);
  state.result = { target: "jared", sent: 500, label: "Typ planety", green: ["Zjištěno", "Les"] };
  state.field = "type"; state.probes = "500"; get("field").value = "type";
  await api.send();
  assert.equal(state.posts, 1);
  assert.equal(state.saved.get(I.KEY).pending, null);
  assert.match(get("status").textContent, /Typ planety: Les/);
});

test("recon city counts show the latest successful finding next to the planet type and survive reopening", async t => {
  const saved = (field, value, time, extra = {}) => ({ ...request, field, value, time, outcome: "success",
    label: field === "cities" ? "Města" : "Typ planety", losses: 0, ...extra });
  const reports = [saved("type", "Les", 100), saved("cities", "42", 200), saved("cities", "0", 300),
    saved("cities", "", 400, { outcome: "failure" }), saved("cities", "99", 500, { owner: "other" }),
    saved("cities", "88", 600, { target: "Someone" }), saved("cities", "77", 700, { planet: "Other" })];
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports }]]));
  state.options = ["Planet", "Other"];
  state.archived = [archivedSpy({ planet: "Planet", id: "987", sent: 400, label: "Města", value: "25" })];
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  const planet = get("types").children.find(row => row.children[1].children[0].textContent === "Planet");
  assert.equal(planet.children[1].children[1].textContent, "Les");
  const cities = planet.children[1].children.filter(item => item.className === "sgo-intel-type-cities");
  assert.equal(cities.length, 1);
  assert.match(cities[0].textContent, /^Mestá: 25 · zistené /);
  assert.ok(state.saved.get(I.KEY).reports.some(report => report.field === "cities" && report.reportId === "987"));
  const selected = get("planet-overview").children[0].children[1];
  assert.match(selected.children.find(item => item.className === "sgo-intel-planet-cities").textContent, /^Mestá: 25 · zistené /);
  const next = fixture(t, state.saved); await next.api.initialized;
  const restored = next.get("types").children.find(row => row.children[1].children[0].textContent === "Planet");
  assert.match(restored.children[1].children.find(item => item.className === "sgo-intel-type-cities").textContent, /^Mestá: 25/);
});

test("city findings distinguish zero and unknown, independently of planet type", async t => {
  const city = { ...request, field: "cities", outcome: "success", label: "Města", value: "0", losses: 0 };
  const type = { ...request, planet: "Other", field: "type", outcome: "success", label: "Typ", value: "Les", losses: 0 };
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports: [city, type] }]]));
  state.options = ["Planet", "Other"];
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  const planet = get("types").children.find(row => row.children[1].children[0].textContent === "Planet");
  assert.equal(planet.children[1].children[1].textContent, "Typ neznámy");
  assert.match(planet.children[1].children.find(item => item.className === "sgo-intel-type-cities").textContent, /^Mestá: 0 ·/);
  const other = get("types").children.find(row => row.children[1].children[0].textContent === "Other");
  assert.ok(!other.children[1].children.some(item => item.className === "sgo-intel-type-cities"));
  assert.equal(I.readSpyReports({ querySelectorAll: () => [archivedSpy({ sent: 300, label: "Města", value: "12" })] }, "mayk", "Jared")[0].field, "cities");
});

test("recon batches are bounded, resumable and keep findings when next batch fails", async t => {
  const { api, state, get } = fixture(t);
  state.options = ["Planet", "Other"];
  state.pages = { 1: [archivedSpy({ id: "1", planet: "Planet" })], 21: [archivedSpy({ id: "21", planet: "Other" })] };
  state.pageCount = 21;
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  assert.equal(state.reconCalls, 20);
  assert.equal(get("progress").dataset.state, "done");
  assert.equal(get("progress-bar").value, 20);
  assert.equal(get("progress-bar").max, 20);
  assert.equal(get("scan-more").hidden, false);
  assert.match(get("scan-status").textContent, /Ďalšie stránky zatiaľ nie sú načítané/);
  state.reconFail = 21;
  await get("scan-more").listeners.click();
  assert.match(get("status").textContent, /Recon offline/);
  assert.equal(get("progress").dataset.state, "error");
  assert.equal(state.saved.get(I.KEY).reports.length, 1);
  state.reconFail = null;
  state.badRecon = true;
  await get("scan-more").listeners.click();
  assert.match(get("status").textContent, /nevrátila rozpoznanú stránku/i);
  assert.equal(state.saved.get(I.KEY).reports.length, 1);
  state.badRecon = false;
  await get("scan-more").listeners.click();
  assert.equal(state.saved.get(I.KEY).reports.length, 2);
  assert.equal(get("scan-more").hidden, true);
  assert.equal(get("types").children.length, 2);
  assert.equal(state.posts, 0);
});

test("recon pagination validates origin and repeated or conflicting links", () => {
  const base = "https://game.test/game.php?page=jednotky&akce=rozvedka";
  const link = href => ({ querySelector: () => ({ value: "Další útoky »" }), getAttribute: () => href });
  const doc = (...links) => ({ querySelectorAll: () => links });
  const next = "game.php?page=jednotky&akce=rozvedka&strana=2";
  assert.equal(I.nextReconPage(doc(link(next), link(next)), base), `${base}&strana=2`);
  assert.throws(() => I.nextReconPage(doc(link("https://other.test/game.php?page=jednotky&akce=rozvedka&strana=2")), base), /Nerozpoznaný/);
  assert.throws(() => I.nextReconPage(doc(link(next), link("game.php?page=jednotky&akce=rozvedka&strana=3")), base), /Nejednoznačné/);
});

test("planet overview follows selected planet and player without mixing saved findings", async t => {
  const reports = [
    { ...request, field: "type", outcome: "success", label: "Typ planety", value: "Vrak lodi", losses: 150, planetSprite: 16 },
    { ...request, planet: "Other", field: "type", outcome: "success", label: "Typ planety", value: "Púšť", losses: 150, planetSprite: 2 },
    { ...request, owner: "other", field: "type", outcome: "success", label: "Typ planety", value: "Cudzí", losses: 150, planetSprite: 3 },
    { ...request, target: "OtherPlayer", field: "type", outcome: "success", label: "Typ planety", value: "Les", losses: 150, planetSprite: 4 }
  ];
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports }]]));
  state.options = ["Planet", "Other", "Unknown"];
  await api.initialized;
  assert.equal(get("planet-overview").children.length, 0);
  get("target").value = "Jared"; await api.load();
  const overview = () => get("planet-overview").children[0];
  assert.equal(overview().children[1].children[3].textContent, "Typ: Vrak lodi");
  get("planet").value = "Other"; get("planet").listeners.change();
  assert.equal(overview().children[1].children[1].textContent, "Other");
  assert.equal(overview().children[1].children[3].textContent, "Typ: Púšť");
  assert.equal(overview().children[0].style.backgroundPosition, "0 -80px");
  get("planet").value = "Unknown"; get("planet").listeners.change();
  assert.equal(overview().children[0].textContent, "?");
  assert.equal(overview().children[1].children[3].textContent, "Typ planéty zatiaľ neznámy");
  get("target").value = "OtherPlayer"; get("target").listeners.input();
  assert.equal(get("planet-overview").children.length, 0);
  await api.load();
  assert.equal(overview().children[1].children[2].textContent, "Hráč: OtherPlayer");
  assert.equal(overview().children[1].children[3].textContent, "Typ: Les");
  assert.equal(overview().children[0].style.backgroundPosition, "0 -240px");
  assert.equal(state.posts, 0);
});

test("known type overview shows latest verified findings for the selected player and permits safe selection", async t => {
  const entry = (planet, time, value, extra = {}) => ({ ...request, planet, time, field: "type", outcome: "success", label: "Typ planety", value, losses: 150, ...extra });
  const reports = [entry("Planet", 100, "Starý", { planetSprite: 2 }), entry("Planet", 200, "Vrak lodi", { planetSprite: 16 }),
    entry("Other", 100, "Púšť"), entry("Lost", 300, "Les"), entry("Planet", 400, "", { outcome: "failure" }),
    entry("Other", 500, "Cudzí", { owner: "other" }), entry("Other", 600, "Iný hráč", { target: "Someone" })];
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports }]]));
  state.options = ["Planet", "Other"];
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  const rows = get("types").children;
  assert.equal(rows.length, 2);
  assert.ok(!rows.some(row => row.children[1].children[0].textContent === "Lost"));
  const planet = rows.find(row => row.children[1].children[0].textContent === "Planet");
  assert.equal(planet.children[1].children[1].textContent, "Vrak lodi");
  assert.equal(planet.children[0].style.backgroundPosition, "0 -600px");
  assert.match(planet.children[1].children[2].textContent, /Zistené:/);
  const other = rows.find(row => row.children[1].children[0].textContent === "Other");
  assert.equal(other.children[1].children[1].textContent, "Púšť");
  other.children[2].listeners.click();
  assert.equal(get("planet").value, "Other");
  await api.flush();
  assert.equal(state.saved.get(I.SNAPSHOT_KEY).planet, "Other");
  assert.equal(get("planet-overview").scrolled, true);
  assert.equal(state.posts, 0);
  const next = fixture(t, state.saved); await next.api.initialized;
  assert.equal(next.get("types").children.length, 2);
});

test("refresh prunes only the current owner's obsolete findings and never reimports them from later recon pages", async t => {
  const entry = (planet, extra = {}) => ({ ...request, planet, outcome: "success", label: "Univerzál", value: "1", losses: 0, ...extra });
  const pending = { ...request };
  const reports = [entry("Planet"), entry("Lost"), entry("Lost", { outcome: "failure" }),
    entry("Lost", { owner: "other" }), entry("Lost", { target: "Someone" })];
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending, reports }]]));
  state.pageCount = 21;
  state.pages = { 1: [archivedSpy({ planet: "Lost", id: "1" })],
    21: [archivedSpy({ planet: "Lost", id: "21" }), archivedSpy({ planet: "Planet", id: "22" })] };
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  const initial = state.saved.get(I.KEY);
  assert.deepEqual(initial.pending, pending);
  assert.deepEqual(initial.reports.map(r => [r.owner, r.target, r.planet]),
    [["mayk", "Jared", "Planet"], ["other", "Jared", "Lost"], ["mayk", "Someone", "Lost"]]);
  await get("scan-more").listeners.click();
  const after = state.saved.get(I.KEY);
  assert.ok(after.reports.some(r => r.reportId === "22"));
  assert.ok(!after.reports.some(r => r.reportId === "21"));
  assert.deepEqual(after.pending, pending);
});

test("unavailable or failed refresh never deletes findings based on missing or stale planet lists", async t => {
  const report = { ...request, planet: "Lost", outcome: "success", label: "Univerzál", value: "1", losses: 0 };
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports: [report] }]]));
  await api.initialized;
  get("target").value = "Jared";
  state.unavailable = true;
  await api.load();
  assert.deepEqual(state.saved.get(I.KEY).reports, [report]);
  assert.match(get("status").textContent, /zistenia sa nečistili/);
  state.unavailable = false;
  state.options = [];
  await api.load();
  assert.deepEqual(state.saved.get(I.KEY).reports, [report]);
  assert.match(get("status").textContent, /zistenia sa nečistili/);
  state.options = ["Planet"];
  state.reconFail = 1;
  await api.load();
  assert.deepEqual(state.saved.get(I.KEY).reports, [report]);
});

test("stale snapshots hide planets outside the loaded list without deleting their reports", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared"; await first.api.load();
  const report = (planet, time = 1000) => ({ ...request, planet, time, field: "type",
    outcome: "success", label: "Typ", value: "Les", losses: 0 });
  const saved = { pending: null, reports: [report("Planet"), report("Lost")] };
  first.state.saved.set(I.KEY, saved);
  const next = fixture(t, first.state.saved);
  await next.api.initialized;
  assert.deepEqual(next.get("types").children.map(row => row.children[1].children[0].textContent), ["Planet"]);
  next.state.unavailable = true;
  next.state.pages = { 1: [archivedSpy({ planet: "Lost", id: "1" })], 21: [archivedSpy({ planet: "Lost", id: "21" })] };
  next.state.pageCount = 21;
  await next.api.load();
  assert.deepEqual(next.get("types").children.map(row => row.children[1].children[0].textContent), ["Planet"]);
  assert.ok(next.state.saved.get(I.KEY).reports.some(item => item.planet === "Lost"));
  await next.get("scan-more").listeners.click();
  assert.deepEqual(next.get("types").children.map(row => row.children[1].children[0].textContent), ["Planet"]);
  assert.match(next.get("status").textContent, /zistenia sa nečistili/);
  next.state.unavailable = false;
  await next.api.load();
  assert.ok(!next.state.saved.get(I.KEY).reports.some(item => item.planet === "Lost"));
  assert.deepEqual(next.get("types").children.map(row => row.children[1].children[0].textContent), ["Planet"]);
});

test("an invalid new planet list does not replace a previously verified snapshot", async t => {
  const f = fixture(t);
  await f.api.initialized;
  f.get("target").value = "Jared"; await f.api.load();
  const old = f.state.saved.get(I.SNAPSHOT_KEY);
  f.state.options = ["", "Other"];
  await f.api.load();
  const current = f.state.saved.get(I.SNAPSHOT_KEY);
  assert.deepEqual(current.planets, old.planets);
  assert.equal(current.planetsTime, old.planetsTime);
  assert.match(f.get("status").textContent, /staršieho načítania/);
  assert.match(f.get("status").textContent, /zistenia sa nečistili/);
});

test("a failed journal write reports the error and does not delete findings", async t => {
  const report = { ...request, planet: "Lost", outcome: "success", label: "Univerzál", value: "1", losses: 0 };
  const { api, state, get } = fixture(t, new Map([[I.KEY, { pending: null, reports: [report] }]]));
  await api.initialized;
  state.failJournal = true;
  get("target").value = "Jared"; await api.load();
  assert.deepEqual(state.saved.get(I.KEY).reports, [report]);
  assert.match(get("status").textContent, /Načítanie zlyhalo: Cannot save journal/);
});

test("old type findings with no saved image show the value and recovery guidance", async t => {
  const old = { ...request, field: "type", outcome: "success", label: "Typ planety", value: "Vrak lodi", losses: 150 };
  const { api, get } = fixture(t, new Map([[I.KEY, { pending: null, reports: [old] }]]));
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  const overview = get("planet-overview").children[0];
  assert.equal(overview.children[0].textContent, "?");
  assert.equal(overview.children[1].children[3].textContent, "Typ: Vrak lodi");
  assert.match(overview.children[1].children[5].textContent, /Obrázok nie je uložený/);
});

test("lost response persists a pending journal and prevents another POST", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  get("target").value = "Jared";
  await api.load();
  get("field").value = "uni";
  state.mode = "lost";
  await api.send();
  assert.equal(state.saved.get(I.KEY).pending.target, "Jared");
  assert.match(get("status").textContent, /neistý/);
  assert.match(state.saved.get(I.KEY).pending.error, /offline/i);
  const reopened = fixture(t, state.saved);
  await reopened.api.initialized;
  assert.match(reopened.get("pending-message").textContent, /Príčina:.*offline/i);
  await api.send();
  assert.equal(state.posts, 1);
});

test("journal must persist before POST and failed result writes remain pending", async t => {
  const { api, state, get } = fixture(t);
  await api.initialized;
  get("target").value = "Jared";
  await api.load();
  get("field").value = "uni";
  state.failPending = true;
  await api.send();
  assert.equal(state.posts, 0);
  assert.match(get("status").textContent, /Cannot save pending/);
  state.failPending = false;
  state.failDone = true;
  await api.send();
  assert.equal(state.posts, 1);
  assert.equal(state.saved.get(I.KEY).pending.field, "uni");
  assert.match(get("status").textContent, /neistý/);
  await api.send();
  assert.equal(state.posts, 1);
});

test("attack preparation opens the chosen native form without sending an attack", async t => {
  const { api, state, get, session } = fixture(t);
  await api.initialized;
  get("target").value = "Jared";
  await api.load();
  get("attack-type").value = "2";
  await get("prepare-planet").listeners.click();
  const destination = new URL(state.destination);
  assert.equal(destination.searchParams.get("cil"), "Jared");
  assert.equal(destination.searchParams.get("utok"), "2");
  assert.equal(destination.hash, "#sgo-war-attack");
  assert.deepEqual({ ...JSON.parse(session.get(I.ATTACK_DRAFT_KEY)), createdAt: 0 },
    { owner: "mayk", target: "Jared", planet: "Planet", type: "2", createdAt: 0 });
  assert.equal(state.posts, 0);
});

test("native attack draft selects only a verified planet and never changes units", () => {
  const draft = { owner: "mayk", target: "Jared", planet: "Planet", type: "2", createdAt: Date.now() };
  const address = "https://game.test/game.php?page=jednotky&utok=2&cil=Jared#sgo-war-attack";
  const events = [];
  const selector = { value: "Default", options: [{ value: "Default" }, { value: "Planet" }], dispatchEvent: event => events.push(event.type) };
  const form = { method: "post", getAttribute: () => "?page=jednotky&utok=2&cil=Jared", querySelector: () => selector };
  const doc = { querySelector: s => s === "#formular" ? form : s === "#nepritele" ? { textContent: "Jared" } : null };
  I.applyAttackDraft(doc, address, draft, "Default");
  assert.equal(selector.value, "Planet");
  assert.deepEqual(events, ["input", "change"]);
  selector.value = "Default";
  assert.throws(() => I.applyAttackDraft(doc, address, draft, "UserSelection"), /medzitým zmenil/);
  assert.throws(() => I.applyAttackDraft(doc, address, { ...draft, planet: "Missing" }, "Default"), /nie je v aktuálnom/);
  assert.throws(() => I.applyAttackDraft(doc, address, { ...draft, createdAt: Date.now() - 600000 }, "Default"), /vypršalo/);
  assert.throws(() => I.applyAttackDraft(doc, address, { ...draft, type: "1" }, "Default"), /nepatrí/);
  form.getAttribute = () => "https://other.test/game.php?page=jednotky&utok=2&cil=Jared";
  assert.throws(() => I.applyAttackDraft(doc, address, draft, "Default"), /nepotvrdzuje/);
  assert.equal(selector.value, "Default");
});

test("attack preparation rejects a changed account without navigating", async t => {
  const { api, state, get, session } = fixture(t);
  await api.initialized;
  get("target").value = "Jared"; await api.load();
  state.owner = "other";
  await get("prepare-planet").listeners.click();
  assert.match(get("status").textContent, /Prihlásený hráč sa zmenil/);
  assert.equal(state.destination, undefined);
  assert.equal(session.has(I.ATTACK_DRAFT_KEY), false);
  assert.equal(state.posts, 0);
});

test("reopening restores the player, selected options, findings, units and reports without an attack", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared";
  await first.api.load();
  first.get("field").value = "uni";
  first.get("field").listeners.change();
  first.get("attack-type").value = "2";
  first.get("attack-type").listeners.change();
  await first.api.flush();
  await first.api.send();
  const second = fixture(t, first.state.saved);
  await second.api.initialized;
  assert.equal(second.get("target").value, "Jared");
  assert.equal(second.get("planet").value, "Planet");
  assert.equal(second.get("field").value, "uni");
  assert.equal(second.get("attack-type").value, "2");
  assert.match(second.get("findings").children[0].children[0].children[0].textContent, /Univerzál: 0/);
  assert.match(second.get("units").children[0].textContent, /Stíhač/);
  assert.match(second.get("status").textContent, /Uložený prehľad.*neaktuálne/);
  assert.equal(second.state.posts, 0);
  second.state.owner = "other";
  await second.api.send();
  assert.equal(second.state.posts, 0);
  assert.match(second.get("status").textContent, /Prihlásený hráč sa zmenil/);
});

test("saved target is not restored for another account and failed verification allows a manual retry", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared";
  await first.api.load();
  const other = fixture(t, first.state.saved, "other");
  await other.api.initialized;
  assert.equal(other.get("target").value, "");
  assert.match(other.get("status").textContent, /inému účtu/);
  const offline = fixture(t, first.state.saved);
  offline.state.failOwner = true;
  await offline.api.initialized;
  assert.match(offline.get("status").textContent, /Offline/);
  offline.state.failOwner = false;
  offline.get("target").value = "Jared";
  await offline.api.load();
  assert.match(offline.get("status").textContent, /Jared/);
});

test("a failed refresh preserves the last saved snapshot and invalid snapshots are rejected", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared";
  await first.api.load();
  const saved = structuredClone(first.state.saved.get(I.SNAPSHOT_KEY));
  first.state.failOwner = true;
  await first.api.load();
  assert.deepEqual(first.state.saved.get(I.SNAPSHOT_KEY), saved);
  assert.equal(first.get("target").value, "Jared");
  assert.equal(first.get("planet").value, "Planet");
  assert.throws(() => I.readSnapshot({ ...saved, planet: "unknown" }), /neplatný/);
  assert.throws(() => I.readSnapshot({ ...saved, recent: [{}] }), /neplatný/);
});

test("saved reports and their original timestamps are displayed after reopening", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared";
  await first.api.load();
  const snapshot = first.state.saved.get(I.SNAPSHOT_KEY);
  snapshot.recent = [{ meta: "#123", direction: "Jared", result: "Výsledok", rows: ["Riadok"] }];
  snapshot.planetsTime = snapshot.time - 86400000;
  first.state.saved.set(I.SNAPSHOT_KEY, snapshot);
  const second = fixture(t, first.state.saved);
  await second.api.initialized;
  assert.match(second.get("reports").children[0].children[0].textContent, /#123.*Jared/);
  assert.match(second.get("reports").children[0].children[1].textContent, /Výsledok/);
  assert.match(second.get("status").textContent, /Zoznam planét je z/);
});

test("refresh without a spy form keeps the previous planet list and its original age", async t => {
  const first = fixture(t);
  await first.api.initialized;
  first.get("target").value = "Jared";
  await first.api.load();
  const oldTime = first.state.saved.get(I.SNAPSHOT_KEY).planetsTime;
  first.state.unavailable = true;
  await first.api.load();
  assert.equal(first.get("planet").value, "Planet");
  assert.equal(first.state.saved.get(I.SNAPSHOT_KEY).planetsTime, oldTime);
  assert.match(first.get("status").textContent, /Zoznam planét je zo staršieho načítania/);
});
