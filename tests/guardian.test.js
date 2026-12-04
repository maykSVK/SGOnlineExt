const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../guardian.js");

function rankingDoc(values = [
  ["1.", "mayk", "Terrané", "45", "22 919", "22 176", "514 440", "0×"],
  ["2.", "fordkrupa", "Nekthari", "38", "11 234", "647 472", "370 120", "0×"],
  ["3.", "Iskander", "Asgarané", "40", "14 518", "4", "352 600", "0×"]
]) {
  const rows = values.map(values => ({
    querySelector: () => null,
    cells: values.map(textContent => ({ textContent, querySelector: () => ({ textContent }) }))
  }));
  return { querySelector: selector => selector === "table.serazeniHracuAll" ? { rows } : null };
}
test("ranking reads three actual player rows and all screenshot columns in game order", () => {
  const ranking = G.readRanking(rankingDoc());
  assert.deepEqual(ranking.rows[0], {
    rank: 1, name: "mayk", race: "Terrané", planets: 45, population: 22919,
    power: 22176, area: 514440, conquered: 0
  });
  assert.deepEqual(ranking.rows.map(row => row.name), ["mayk", "fordkrupa", "Iskander"]);
  assert.equal(ranking.rows[1].power, 647472);
  assert.throws(() => G.readRanking({ querySelector: () => null }), /TOP 3/);
  assert.throws(() => G.readRanking(rankingDoc([])), /TOP 3/);
  assert.throws(() => G.readRanking(rankingDoc([
    ["1.", "mayk", "Terrané", "unknown", "22", "1", "1", "0×"],
    ["2.", "b", "Terrané", "1", "22", "1", "1", "0×"],
    ["3.", "c", "Terrané", "1", "22", "1", "1", "0×"]
  ])), /Nečitateľné/);
});

test("bonus with no remaining attempts is complete; unreadable attempts stay unknown", () => {
  const completed = G.readBonus("Denní bonus\n0x\nKaždý den máte 5 zatočení zdarma");
  assert.deepEqual(completed, { status: "ok", text: "Dnešné pokusy využité" });
  const now = Date.parse("2026-11-04T09:30:00Z");
  assert.equal(G.displayState("bonus", { ...completed, time: now }, now).status, "ok");
  assert.equal(G.displayState("bonus", { ...completed, time: now }, now + 86400000).status, "unknown");
  assert.equal(G.readBonus("Denní bonus\n0\nx\nKaždý den máte 5 zatočení zdarma").status, "ok");
  assert.equal(G.readBonus("Denní bonus\n5 x\nKaždý den máte 5 zatočení zdarma").status, "action");
  assert.equal(G.readBonus("Každý den máte 5 zatočení zdarma").status, "unknown");
  assert.throws(() => G.readBonus("Login"), /Nerozpoznaná/);
});
test("casino detects existing bets without inferring an absent bet", () => {
  assert.deepEqual(G.readCasino("Super 6 Již máme vsazeno. Počet slosování: 12"), { status: "ok", text: "Vsadené · 12 slosovaní" });
  assert.equal(G.readCasino("Super 6").status, "unknown");
  assert.equal(G.readCasino("Super 6 Je možné vsadit na další slosování.").status, "unknown");
  assert.equal(G.readCasino("Super 6 Ještě nemáte vsazeno.").status, "action");
  assert.equal(G.readCasino("Super 6", { querySelectorAll: () => [{ value: "Vsadit", textContent: "" }] }).status, "action");
  assert.equal(G.readCasino("Super 6 Již máme vsazeno.", { querySelectorAll: () => [{ value: "Vsadit", textContent: "" }] }).status, "ok");
  assert.throws(() => G.readCasino("Login"), /Nerozpoznaná/);
});
test("NN uses newest dated report and does not invent an interval", () => {
  assert.equal(G.readNN("» 4. 11. 2026:\n08:34:19 mayk NN - další 09:14 - 09:34\nNN - další 08:31 - 08:51").start, "09:14");
  assert.equal(G.readNN("NN - další 09:14 - 09:34").status, "unknown");
  assert.equal(G.readNN("» 3. 11. 2026:\n23:45:00 mayk NN - další 00:25 - 00:45").date, "2026-11-04");
});

function marketDoc(offers, { hidden = false } = {}) {
  const rows = offers.map(({ planet, type, nn = true }) => ({
    cells: [{ textContent: "" }, { textContent: `${planet}${nn ? " (NN)" : ""} (Delta)` }, { textContent: type }]
  }));
  const table = { closest: () => hidden ? {} : null, querySelectorAll: () => rows };
  return { querySelector: selector => selector === "#obchodPlanety" ? table : null };
}
test("advent checks the Prague calendar day and distinguishes claimed, available and unknown", () => {
  const now = Date.parse("2026-12-01T10:00:00Z");
  assert.equal(G.isAdventMonth(now), true);
  assert.equal(G.isAdventMonth(Date.parse("2026-11-30T22:30:00Z")), false);
  assert.equal(G.isAdventMonth(Date.parse("2026-11-30T23:30:00Z")), true);
  const doc = (state, day = 1) => ({ querySelectorAll: () => Array.from({ length: 24 }, (_, i) => ({
    querySelector: selector => {
      if (i !== day - 1) return null;
      if (selector === 'input[name="getByDay"]') return state.input || null;
      if (selector === ".door") return state.closed ? {} : null;
      if (selector === ".doorway") return state.doorway ? {
        textContent: state.text || "", firstElementChild: state.child ? {} : null,
        querySelector: selector => selector === "input, button" && state.otherControl ? {} : null
      } : null;
      return null;
    }
  })) });
  assert.equal(G.readAdvent(doc({ doorway: true, text: "1x", child: true }), now).status, "ok");
  assert.equal(G.readAdvent(doc({ input: { value: "1", disabled: false } }), now).status, "action");
  assert.equal(G.readAdvent(doc({ input: { value: "1", disabled: true } }), now).status, "unknown");
  const fourth = Date.parse("2026-12-04T06:00:00Z");
  assert.equal(G.readAdvent(doc({ doorway: true, text: "12 000", child: true }, 4), fourth).status, "ok");
  assert.equal(G.readAdvent(doc({ doorway: true, child: true }, 4), fourth).status, "ok");
  assert.equal(G.readAdvent(doc({ doorway: true, text: "Ľubovoľná odmena" }, 4), fourth).status, "ok");
  assert.equal(G.readAdvent(doc({ doorway: true, text: "12 000", closed: true }, 4), fourth).status, "unknown");
  assert.equal(G.readAdvent(doc({ doorway: true, text: "12 000", input: { value: "4", disabled: true } }, 4), fourth).status, "unknown");
  assert.equal(G.readAdvent(doc({ doorway: true, otherControl: true, text: "Vybrať" }, 4), fourth).status, "unknown");
  assert.equal(G.readAdvent(doc({ doorway: true }, 4), fourth).status, "unknown");
  assert.throws(() => G.readAdvent({ querySelectorAll: () => [] }, now), /kompletný/);
  assert.equal(G.readAdvent(doc({}), Date.parse("2026-12-25T10:00:00Z")).status, "ok");
});
test("NN market reads actual table with planet types and ignores non-NN offers", () => {
  assert.deepEqual(G.readMarketOffers(marketDoc([
    { planet: "CHKL-8843-28", type: "Asteroid" },
    { planet: "RVYZ-1365-83", type: "Satelit" },
    { planet: "AAAA-1234-12", type: "Pustá", nn: false }
  ])), [{ planet: "CHKL-8843-28", type: "Asteroid" }, { planet: "RVYZ-1365-83", type: "Satelit" }]);
  assert.throws(() => G.readMarketOffers(marketDoc([], { hidden: true })), /skrytá/);
  assert.throws(() => G.readMarketOffers(marketDoc([{ planet: "bad", type: "Asteroid" }])), /Nečitateľný/);
  assert.throws(() => G.readMarketOffers({ querySelector: () => null }), /Nenašiel/);
  assert.deepEqual(G.readMarketOffers({ querySelector: s => s === ".contentStranky" ? { textContent: "Bohužel v obchodě nikdo nenabízí planety ke koupi." } : null }), []);
});
test("local NN estimate uses fixed 40–60 minute interval and last valid event across midnight", () => {
  const at = Date.parse("2026-11-03T22:45:00Z");
  const history = { min: 40, max: 60, entries: [
    { id: "1", at, source: "manual", falseAlarm: false },
    { id: "2", at: at + 60000, source: "watch", falseAlarm: true }
  ] };
  assert.equal(G.localNNState(history, at + 39 * 60000).status, "ok");
  assert.equal(G.localNNState(history, at + 40 * 60000).status, "action");
  assert.equal(G.localNNState(history, at + 61 * 60000).status, "unknown");
  assert.equal(G.localNNState(history, at + 40 * 60000).latest.id, "1");
  assert.equal(G.localNNState(history, at).text, "Čakáme zajtra 00:25–00:45");
  assert.equal(G.localNNState(history, at + 40 * 60000).text, "Okno 00:25–00:45");
  const legacy = { ...history, min: 10, max: 20 };
  assert.equal(G.localNNState(legacy, at + 15 * 60000).status, "ok");
  assert.equal(G.localNNState(G.readNNHistory(legacy), at + 40 * 60000).status, "action");
  assert.equal(G.localNNState({ entries: [history.entries[0]] }, at + 60 * 60000).status, "action");
  assert.deepEqual(G.readNNHistory(null), { entries: [] });
  assert.equal(G.localNNState({ ...history, entries: [history.entries[1]] }, at + 15 * 60000), null);
  const override = { ...history, window: { start: at + 10 * 60000, end: at + 20 * 60000 } };
  assert.equal(G.localNNState(override, at + 15 * 60000).status, "ok", "Legacy window is ignored");
  assert.equal(G.localNNState({ ...override, entries: [] }, at + 15 * 60000), null);
  assert.throws(() => G.readNNHistory({ entries: null }), /poškodená/);
  assert.throws(() => G.readNNHistory({ ...history, window: { start: at + 1, end: at } }), /poškodená/);
});
test("NN chooses valid observed, manual then mail windows and expires automatically", () => {
  const now = Date.parse("2026-11-04T08:30:00Z");
  const mail = { ...G.readNN("» 4. 11. 2026: 08:34:19 NN - další 09:40 - 10:00"), time: now };
  const watched = { id: "watch", at: now - 20 * 60000, source: "watch", falseAlarm: false };
  const manual = { id: "manual", at: now - 10 * 60000, source: "manual", falseAlarm: false };
  const history = { entries: [watched, manual], window: { start: now + 60000, end: now + 1800000 }, source: "mail" };
  assert.equal(G.chooseNNState(history, mail, now).view.latest.id, "watch");
  const fake = { ...history, entries: [{ ...watched, falseAlarm: true }, manual] };
  assert.equal(G.chooseNNState(fake, mail, now).view.latest.id, "manual");
  assert.equal(G.chooseNNState({ entries: [manual] }, mail, now).view.latest.id, "manual");
  assert.equal(G.chooseNNState({ entries: [], window: history.window }, mail, now).source, "mail", "Legacy window cannot override mail");
  assert.equal(G.chooseNNState({ entries: [{ ...watched, at: now - 61 * 60000 }] }, mail, now).source, "mail");
  assert.equal(G.chooseNNState({ entries: [], window: { start: now - 2, end: now - 1 } }, mail, now).source, "mail");
  assert.equal(G.chooseNNState({ entries: [manual], window: { start: now - 2, end: now - 1 } }, mail, now).view.latest.id, "manual");
  assert.equal(G.chooseNNState({ entries: [] }, mail, Date.parse("2026-11-04T09:01:00Z")).view.status, "unknown");
  assert.equal(G.chooseNNState({ entries: [], window: { start: now - 2, end: now - 1 } }, null, now).source, "");
  const overnight = { ...G.readNN("» 3. 11. 2026: 23:14:54 NN - ďalší 23:54 - 00:14".replace("ďalší", "další")), time: now };
  assert.equal(G.chooseNNState({ entries: [] }, overnight, Date.parse("2026-11-03T23:10:00Z")).source, "mail");
  assert.equal(G.chooseNNState({ entries: [] }, overnight, Date.parse("2026-11-03T23:15:00Z")).source, "");
});

test("NN time-only inputs use the selected day, preserve history dates and handle midnight", () => {
  const reference = new Date(2026, 10, 4, 12, 0).getTime();
  assert.equal(G.timeOnDay("09:15", reference), new Date(2026, 10, 4, 9, 15).getTime());
  assert.equal(G.timeOnDay("23:45", reference, -1), new Date(2026, 10, 3, 23, 45).getTime());
  assert.equal(G.timeOnDay("24:15", reference), null);
  assert.equal(G.timeOnDay("", reference), null);
});

function targetDoc(name, power, attackLinks = []) {
  const row = {
    cells: ["1.", name, "40", "1 798", power, "271 520", "4×", attackLinks.length ? "" : "nelze"].map((textContent, index) => ({
      textContent,
      querySelector: selector => index === 1 && selector === "a" ? { textContent: name } : null
    })),
    querySelectorAll: selector => selector === "a[href]" ? attackLinks.map(item => ({
      getAttribute: attr => attr === "href" ? item.href : (attr === "title" ? item.title : null),
      querySelector: () => item.imgTitle || item.icon ? { getAttribute: attr => attr === "title" ? item.imgTitle : (attr === "class" ? item.icon : null) } : null
    })) : []
  };
  return { querySelectorAll: selector => selector === "tr" ? [row] : [] };
}

test("target checks detect Vala conquest D and Odyssean attack availability with military power", () => {
  const valaNormal = targetDoc("Vala Mal Doran", "19 232", [
    { href: "game.php?page=jednotky&utok=2&cil=Vala Mal Doran", title: "„P“ - Partyzánský útok, zbývá: 12" },
    { href: "game.php?page=jednotky&utok=3&cil=Vala Mal Doran", title: "„Z“ - Zlodějský útok, zbývá: 8" }
  ]);
  assert.deepEqual(G.readTarget(valaNormal, "vala"), { status: "ok", text: "Vala bez D (19\u00a0232)" });

  const valaConquest = targetDoc("Vala Mal Doran", "19 232", [
    { href: "game.php?page=jednotky&utok=1&cil=Vala Mal Doran", title: "„D“ - Dobývací útok, zbývá: 1" }
  ]);
  assert.deepEqual(G.readTarget(valaConquest, "vala"), { status: "action", text: "Vala UP · D (19\u00a0232)" });

  const odyssClosed = targetDoc("Odyssean", "2 025 108", []);
  assert.deepEqual(G.readTarget(odyssClosed, "odyssean"), { status: "ok", text: "Nelze útočiť (2\u00a0025\u00a0108)" });

  const odyssUp = targetDoc("Odyssean", "2 025 108", [
    { href: "game.php?page=jednotky&utok=1&cil=Odyssean", title: "„D“ - Dobývací útok, zbývá: 1" }
  ]);
  assert.deepEqual(G.readTarget(odyssUp, "odyssean"), { status: "action", text: "Odyss!!! UP · k dobytiu (2\u00a0025\u00a0108)" });

  assert.throws(() => G.readTarget({ querySelectorAll: () => [] }, "vala"), /Vala Mal Doran/);
  assert.throws(() => G.readTarget(targetDoc("Odyssean", "unknown", []), "odyssean"), /Nečitateľná/);
});

test("runner check flags defectors with more than 1 planet that can be conquered", () => {
  const mk = (name, planets, links) => ({
    cells: [{ textContent: "1." }, { textContent: name, querySelector: () => ({ textContent: name }) }, { textContent: planets }, { textContent: "1 800" }, { textContent: "0" }],
    querySelectorAll: () => links.map(title => ({
      getAttribute: a => a === "href" ? `game.php?page=jednotky&utok=1&cil=${name}` : (a === "title" ? title : null),
      querySelector: () => null
    }))
  });
  const doc = rows => ({ querySelectorAll: s => s === "tr" ? rows : [] });
  const vala = mk("Vala Mal Doran", "81", ["„D“ - Dobývací útok, zbývá: 1"]);
  assert.deepEqual(G.readRunner(doc([vala, mk("mrk", "4", ["„P“ - Partyzánský útok"])])), { status: "ok", text: "Runner bez D (1)" });
  assert.equal(G.readRunner(doc([vala, mk("mrk", "4", ["„D“ - Dobývací útok, zbývá: 1"])])).status, "action");
  assert.match(G.readRunner(doc([vala, mk("mrk", "4", ["„D“ - Dobývací útok, zbývá: 1"])])).text, /Runner UP · D mrk \(4 pl\.\)/);
  assert.equal(G.readRunner(doc([vala, mk("x", "1", ["„D“ - Dobývací útok"])])).status, "ok");
});

test("status colors reflect pending actions, freshness and NN windows in game timezone", () => {
  const now = Date.parse("2026-11-04T08:20:00Z");
  assert.equal(G.displayState("bonus", undefined, now).status, "unknown");
  assert.equal(G.displayState("bonus", { status: "ok", time: now - 86400000 }, now).status, "unknown");
  assert.equal(G.displayState("casino", { status: "ok", time: now - 6 * 3600000 }, now).status, "unknown");
  assert.equal(G.displayState("vala", { status: "action", text: "Vala UP · D (19 232)", time: now - 1800000 }, now).status, "action");
  assert.equal(G.displayState("vala", { status: "action", text: "Vala UP · D (19 232)", time: now - 3600000 }, now).status, "unknown");
  assert.equal(G.displayState("odyssean", { status: "ok", text: "Nelze útočiť (2 025 108)", time: now - 3600000 }, now).status, "unknown");
  const nn = { ...G.readNN("» 4. 11. 2026: 08:34:19 NN - další 09:14 - 09:34"), time: now };
  assert.equal(G.displayState("nn", nn, Date.parse("2026-11-04T08:00:00Z")).status, "ok");
  assert.equal(G.displayState("nn", nn, now).status, "action");
  assert.equal(G.displayState("nn", nn, Date.parse("2026-11-04T09:00:00Z")).status, "unknown");
  const overnight = { ...G.readNN("» 3. 11. 2026: 23:14:54 NN - další 23:54 - 00:14"), time: now };
  assert.equal(G.displayState("nn", overnight, Date.parse("2026-11-03T23:05:00Z")).status, "action");
});

test("detached DOM text preserves adjacent inline boundaries and skips scripts", () => {
  const nodes = ["Poslední tažená čísla:", "04.11.2026", " v ", "08:00", "5, 8, 10, 22, 6, 7"];
  let removed = 0;
  const doc = {
    body: { cloneNode: () => ({ querySelectorAll: () => [{ remove: () => removed++ }] }) },
    createTreeWalker: () => {
      let i = -1;
      return { nextNode() { i++; this.currentNode = { textContent: nodes[i] }; return i < nodes.length; } };
    }
  };
  const text = G.pageText(doc);
  assert.equal(removed, 1);
  assert.match(text, /08:00\n5,/);
  assert.equal(require("../lottery.js").readDraws(text).length, 1);
});

test("one explicit refresh checks all pages; history errors never replace casino status or skip NN", async t => {
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.dataset = {}; this.value = ""; }
    removeAttribute(name) { delete this[name]; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
  }
  const oldDoc = globalThis.document;
  const oldLocation = globalThis.location;
  t.after(() => {
    if (oldDoc === undefined) delete globalThis.document;
    else globalThis.document = oldDoc;
    if (oldLocation === undefined) delete globalThis.location;
    else globalThis.location = oldLocation;
  });
  globalThis.document = { createElement: () => new Element() };
  globalThis.location = { href: "https://stargame-online.cz/game.php" };
  const elements = new Map();
  const container = { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  } };
  const requests = [];
  let active = 0;
  let maxActive = 0;
  const saved = {};
  let fail = false;
  let badHistory = false;
  let badRanking = false;
  let synced = 0;
  let calendarTime = Date.parse("2026-11-04T12:00:00Z");
  const store = {
    "sgo-gist-config": { id: "a".repeat(32), token: "test-token" },
    "sgo-lottery-history": [{ at: "2026-11-04T02:00", numbers: [1, 2, 3, 4, 5, 6] }]
  };
  const rankingContainer = new Element();
  const guardian = G.mount(container, {
    rankingContainer,
    storage: { get: async key => store[key], set: async (key, state) => { saved[key] = structuredClone(state); } },
    syncHistory: async (config, history) => { synced++; return history; },
    log() {}, canEdit: () => true, calendarNow: () => calendarTime,
    getDocument: async url => {
      requests.push(url);
      maxActive = Math.max(maxActive, ++active);
      await Promise.resolve();
      active--;
      if (fail) throw new Error("Offline");
      const text = url.includes("denniBonus") ? "Každý den máte 5 zatočení zdarma 0x" :
        url.includes("s=6") ? `Super 6 Již máme vsazeno. Počet slosování: 12 ${badHistory ? "" : "Poslední tažená čísla: 04.11.2026 v 08:00 5, 8, 10, 22, 6, 7"}` :
          "» 4. 11. 2026:\nNN - další 09:14 - 09:34";
      const targetRows = url.includes("jak=98") ? targetDoc("Vala Mal Doran", "19 232", [
        { href: "game.php?page=jednotky&utok=1&cil=Vala Mal Doran", title: "„D“ - Dobývací útok, zbývá: 1" }
      ]).querySelectorAll("tr") : url.includes("jak=102") ? targetDoc("Odyssean", "2 025 108", []).querySelectorAll("tr") : [];
      return {
        querySelector: selector => badRanking ? null : rankingDoc().querySelector(selector),
        querySelectorAll: selector => selector === "tr" ? targetRows :
          selector === "#home ul.doors > li" && url.includes("akce=advent") ?
            Array.from({ length: 24 }, (_, i) => ({ querySelector: s => i === 0 && s === ".doorway"
              ? { textContent: "1x", firstElementChild: {}, querySelector: () => null } : null })) : [],
        body: { cloneNode: () => ({ querySelectorAll: () => [] }) },
        createTreeWalker: () => {
          let read = false;
          return { currentNode: { textContent: text }, nextNode() { if (read) return false; read = true; return true; } };
        }
      };
    }
  });
  await Promise.resolve();
  assert.equal(requests.length, 0, "mount and restore make no game requests");
  assert.equal(rankingContainer.children.length, 2, "ranking starts without invented player rows");
  assert.match(rankingContainer.children[1].textContent, /Neznáme/);
  await container.querySelector("#sgo-guardian-refresh").listeners.click();
  assert.equal(requests.length, 7);
  assert.equal(container.querySelector("#sgo-guardian-progress").dataset.state, "done");
  assert.equal(container.querySelector("#sgo-guardian-progress-bar").value, 8);
  assert.equal(container.querySelector("#sgo-guardian-progress-bar").max, 8);
  assert.match(requests[2], /page=posta&s=4$/, "NN checks still read race mail");
  assert.match(requests[3], /page=vesmir&jak=hraci$/, "ranking uses overall player order");
  assert.match(requests[4], /page=vesmir&jak=98$/, "Vala checks Uprchlíci list");
  assert.match(requests[5], /page=vesmir&jak=102$/, "Odyssean checks Příběh list");
  assert.match(requests[6], /page=vesmir&jak=98$/, "Runner checks Uprchlíci list");
  const nnLink = container.querySelector("#sgo-guardian-items").children[2];
  assert.equal(nnLink.href, "game.php?page=obchod&s=3", "NN click opens trade planets");
  const valaLink = container.querySelector("#sgo-guardian-items").children[3];
  const odyssLink = container.querySelector("#sgo-guardian-items").children[4];
  assert.equal(valaLink.href, "game.php?page=vesmir&jak=98");
  assert.equal(odyssLink.href, "game.php?page=vesmir&jak=102");
  assert.equal(saved["sgo-guardian"].vala.status, "action");
  assert.match(saved["sgo-guardian"].vala.text, /Vala UP · D \(19\s*232\)/);
  assert.equal(saved["sgo-guardian"].odyssean.status, "ok");
  assert.match(saved["sgo-guardian"].odyssean.text, /Nelze útočiť \(2\s*025\s*108\)/);
  assert.equal(saved["sgo-guardian"].ranking.rows.length, 3);
  assert.equal(rankingContainer.children.length, 6, "heading, shared columns, three players and last-check timestamp");
  assert.equal(rankingContainer.children[0].href, "game.php?page=vesmir&jak=hraci");
  assert.equal(rankingContainer.children[1].children.length, 6, "column labels appear once");
  assert.equal(rankingContainer.children[2].children[0].children[0].textContent, "1. mayk");
  assert.equal(rankingContainer.children[2].children.length, 6, "player plus five compact metric cells");
  assert.equal(rankingContainer.children[2].children[1].textContent, "45");
  assert.equal(rankingContainer.children[2].children[1].title, "Planéty: 45");
  assert.equal(maxActive, 1);
  assert.match(saved["sgo-guardian"].casino.text, /12/);
  assert.ok(saved["sgo-guardian"].bonus.time);
  assert.equal(saved["sgo-guardian"].bonus.status, "ok");
  assert.match(saved["sgo-guardian"].nn.text, /09:14/);
  assert.equal(synced, 1);
  guardian.render();
  await Promise.resolve();
  assert.equal(requests.length, 7, "render makes no requests, and there are no automatic retries or refreshes");
  badHistory = true;
  badRanking = true;
  await container.querySelector("#sgo-guardian-refresh").listeners.click();
  assert.equal(requests.length, 14);
  assert.equal(saved["sgo-guardian"].ranking.status, "unknown");
  assert.match(rankingContainer.children[1].textContent, /Neznáme/);
  assert.equal(saved["sgo-guardian"].casino.status, "ok");
  assert.match(saved["sgo-guardian"].nn.text, /09:14/);
  assert.equal(synced, 2, "cached history still synchronizes after draw parsing fails");
  assert.equal(saved["sgo-lottery-history"].length, 2, "stored history is preserved");
  assert.match(container.querySelector("#sgo-guardian-status").textContent, /Časť kontroly zlyhala/);
  assert.equal(container.querySelector("#sgo-guardian-progress").dataset.state, "error");
  assert.equal(container.querySelector("#sgo-guardian-progress-bar").value, 8);
  calendarTime = Date.parse("2026-12-01T10:00:00Z");
  await container.querySelector("#sgo-guardian-refresh").listeners.click();
  assert.match(requests.at(-1), /akce=advent/);
  assert.equal(saved["sgo-guardian"].advent.status, "ok");
  assert.equal(container.querySelector("#sgo-guardian-items").children.at(-1).href, "game.php?page=prehled&akce=advent");
  calendarTime = Date.parse("2027-01-01T10:00:00Z");
  guardian.render();
  assert.equal(container.querySelector("#sgo-guardian-items").children.length, 6);
  fail = true;
  await container.querySelector("#sgo-guardian-refresh").listeners.click();
  assert.equal(requests.length, 23, "network failure stops the sequence");
  assert.equal(container.querySelector("#sgo-guardian-progress-bar").value, 0);
  assert.equal(container.querySelector("#sgo-guardian-progress").dataset.state, "error");
  assert.equal(saved["sgo-guardian"].bonus.status, "unknown");
  assert.match(saved["sgo-guardian"].bonus.error, /Offline/);
});

test("Staviť button appears when casino needs action, navigates to casino and prefills numbers", async t => {
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.dataset = {}; this.value = ""; this.hidden = false; this.checked = false; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
  }
  const oldDoc = globalThis.document;
  const oldLocation = globalThis.location;
  const oldSession = globalThis.sessionStorage;
  const session = new Map();
  t.after(() => {
    if (oldDoc === undefined) delete globalThis.document; else globalThis.document = oldDoc;
    if (oldLocation === undefined) delete globalThis.location; else globalThis.location = oldLocation;
    if (oldSession === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = oldSession;
  });
  const hiddenInput = { value: "" };
  const cells = {};
  const slots = {};
  for (let n = 1; n <= 25; n++) cells[`#vsaz-${n}`] = { className: "" };
  for (let i = 1; i <= 6; i++) slots[`#los-${i}`] = { textContent: "" };
  globalThis.document = {
    createElement: () => new Element(),
    querySelector: selector => cells[selector] || slots[selector] || (selector === "#cisla" ? hiddenInput : null)
  };
  globalThis.location = { href: "https://stargame-online.cz/www/game.php?page=prehled" };
  globalThis.sessionStorage = {
    getItem: key => session.get(key) ?? null,
    setItem: (key, val) => session.set(key, String(val)),
    removeItem: key => session.delete(key)
  };
  const elements = new Map();
  const container = { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  } };
  const store = {
    "sgo-guardian": { casino: { status: "action", text: "Treba vsadiť", time: Date.now() } },
    "sgo-lottery-history": [
      { at: "2026-11-04T02:00", numbers: [4, 8, 11, 19, 22, 23] },
      { at: "2026-11-04T08:00", numbers: [5, 6, 7, 8, 10, 22] }
    ],
    "sgo-gist-config": { id: "", token: "", pureRandom: false }
  };
  let navigatedTo = null;
  let revealed = 0;
  const guardian = G.mount(container, {
    storage: { get: async key => store[key], set: async (key, val) => { store[key] = val; } },
    log() {}, canEdit: () => true, getDocument: async () => ({}),
    navigate: async url => { navigatedTo = url; },
    revealGame: () => { revealed++; }
  });
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(container.querySelector("#sgo-casino-actions").hidden, false, "Staviť actions shown when casino status is action");
  assert.ok(container.querySelector("#sgo-guardian-items").children[1].children.includes(container.querySelector("#sgo-casino-actions")), "casino actions are placed directly inside casino row");
  assert.match(container.querySelector("#sgo-lottery-stats").textContent, /Najčastejšie: 8 \(2×\), 22 \(2×\)/);

  container.querySelector("#sgo-casino-pure-random").checked = true;
  await container.querySelector("#sgo-casino-pure-random").listeners.change();
  assert.equal(store["sgo-gist-config"].pureRandom, true);

  await container.querySelector("#sgo-casino-bet").listeners.click();
  assert.match(navigatedTo, /page=obchod&s=6$/);
  assert.ok(session.get("sgo-casino-bet"));

  globalThis.location.href = navigatedTo;
  await guardian.resumeCasinoBet();
  assert.equal(session.has("sgo-casino-bet"), false);
  assert.match(hiddenInput.value, /^(?:\d{2}\.){6}$/);
  assert.equal(revealed, 1);
});

test("NN watch ignores initial and fake offers, confirms after 3 consecutive refreshes and shows dismissible alert", async t => {
  class Element {
    constructor() { this.children = []; this.listeners = {}; this.dataset = {}; this.value = ""; this.hidden = false; this.disabled = false; this.removed = false; }
    removeAttribute(name) { delete this[name]; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    setAttribute(name, val) { this[name] = val; }
    remove() { this.removed = true; }
  }
  const oldDoc = globalThis.document;
  const oldLocation = globalThis.location;
  const oldSession = globalThis.sessionStorage;
  const session = new Map();
  t.after(() => {
    if (oldDoc === undefined) delete globalThis.document; else globalThis.document = oldDoc;
    if (oldLocation === undefined) delete globalThis.location; else globalThis.location = oldLocation;
    if (oldSession === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = oldSession;
  });

  let offers = [{ planet: "AAAA-1111-11", type: "Satelit" }];
  const bodyEl = new Element();
  let docClickListener = null;
  globalThis.document = {
    body: bodyEl,
    createElement: () => new Element(),
    getElementById: () => null,
    addEventListener: (name, cb) => { if (name === "click") docClickListener = cb; },
    removeEventListener: (name, cb) => { if (name === "click" && docClickListener === cb) docClickListener = null; },
    querySelectorAll: () => [],
    querySelector: selector => marketDoc(offers).querySelector(selector)
  };
  globalThis.location = { href: "https://stargame-online.cz/www/game.php?page=obchod&s=3" };
  globalThis.sessionStorage = {
    getItem: key => session.get(key) ?? null,
    setItem: (key, val) => session.set(key, String(val)),
    removeItem: key => session.delete(key)
  };

  const elements = new Map();
  const container = { querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  } };

  const now = new Date();
  const pragueDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const store = {
    "sgo-guardian": { nn: { status: "unknown", text: "NN", date: pragueDay, start: "00:00", end: "23:59", time: Date.now() } },
    "sgo-lottery-history": [],
    "sgo-gist-config": {},
    "sgo-nn-history": { min: 15, max: 30, entries: [] }
  };

  const delays = [];
  let navigations = 0;
  let failNNWrite = false;
  const guardian = G.mount(container, {
    storage: { get: async key => store[key], set: async (key, val) => {
      if (key === "sgo-nn-history" && failNNWrite) throw new Error("storage offline");
      store[key] = structuredClone(val);
    } },
    log() {}, canEdit: () => true, getDocument: async () => ({}),
    delayFn: mode => { delays.push(mode); return 0; },
    navigate: async () => { navigations++; }
  });
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(container.querySelector("#sgo-nn-actions").hidden, false, "Start/Stop visible during active NN window");
  assert.ok(container.querySelector("#sgo-guardian-items").children[2].children.includes(container.querySelector("#sgo-nn-actions")), "NN actions are placed directly inside NN row");
  store["sgo-guardian"].nn = { status: "unknown", text: "Neznáme · chýba hlásenie NN" };
  guardian.render();
  assert.equal(container.querySelector("#sgo-nn-actions").hidden, false, "Start/Stop visible even outside NN window or when unknown");
  assert.equal(container.querySelector("#sgo-nn-start").disabled, false, "Start enabled outside NN window");
  await container.querySelector("#sgo-nn-start").listeners.click();
  assert.equal(container.querySelector("#sgo-nn-progress").dataset.state, "running");
  assert.equal(container.querySelector("#sgo-nn-progress-bar").value, undefined);
  assert.deepEqual(JSON.parse(session.get("sgo-nn-watch")).baseline, offers);
  assert.equal(delays.at(-1), "human");
  await new Promise(r => setTimeout(r, 10));
  assert.equal(navigations, 1);

  // Fake NN appears on 1st refresh, then disappears on 2nd refresh
  offers = [{ planet: "AAAA-1111-11", type: "Satelit" }, { planet: "FAKE-2222-22", type: "Asteroid" }];
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 1);
  assert.equal(container.querySelector("#sgo-nn-progress-bar").value, 1);
  assert.equal(container.querySelector("#sgo-nn-progress-bar").max, 3);
  assert.equal(delays.at(-1), "confirm");
  await new Promise(r => setTimeout(r, 10));

  offers = [{ planet: "AAAA-1111-11", type: "Satelit" }];
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 0, "Fake offer resets confirmations to 0");
  assert.equal(container.querySelector("#sgo-nn-progress-bar").value, undefined);
  assert.equal(delays.at(-1), "human");
  await new Promise(r => setTimeout(r, 10));

  // Real NN stays across 3 consecutive checks
  offers = [{ planet: "AAAA-1111-11", type: "Satelit" }, { planet: "REAL-3333-33", type: "Asteroid" }];
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 1);
  assert.equal(delays.at(-1), "confirm");
  await new Promise(r => setTimeout(r, 10));

  offers[1].type = "Satelit";
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 1, "Changed type starts confirmation again");
  offers[1].planet = "DIFF-3333-33";
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 1, "Different planet starts confirmation again");
  const detectedAt = JSON.parse(session.get("sgo-nn-watch")).detectedAt;
  await guardian.resumeNNWatch();
  assert.equal(JSON.parse(session.get("sgo-nn-watch")).confirmations, 2);
  assert.equal(delays.at(-1), "confirm");
  await new Promise(r => setTimeout(r, 10));

  await guardian.resumeNNWatch();
  assert.equal(session.has("sgo-nn-watch"), false, "Watch stops after 3rd confirmation");
  assert.equal(container.querySelector("#sgo-nn-progress").dataset.state, "done");
  assert.equal(container.querySelector("#sgo-nn-progress-bar").value, 3);
  assert.equal(store["sgo-nn-history"].entries.length, 1);
  assert.equal(store["sgo-nn-history"].entries[0].source, "watch");
  assert.equal(store["sgo-nn-history"].entries[0].at, detectedAt, "Detection uses the first matching observation");
  const entry = container.querySelector("#sgo-nn-history").children[0];
  assert.equal(entry.children[1].type, "time");
  await entry.children[3].listeners.click();
  assert.equal(store["sgo-nn-history"].entries[0].falseAlarm, true);
  assert.equal(G.localNNState(store["sgo-nn-history"]), null);
  await container.querySelector("#sgo-nn-history").children[0].children[3].listeners.click();
  assert.equal(store["sgo-nn-history"].entries[0].falseAlarm, false);
  const detected = store["sgo-nn-history"].entries[0].at;
  assert.equal(G.localNNState(store["sgo-nn-history"], detected + 15 * 60000).status, "ok", "Old interval is ignored");
  assert.equal(G.localNNState(store["sgo-nn-history"], detected + 40 * 60000).status, "action");
  assert.doesNotMatch(container.innerHTML, /sgo-nn-(min|max|save-interval)/);
  assert.doesNotMatch(container.innerHTML, /sgo-nn-window-|sgo-nn-save-window/);
  const mockNow = t.mock.method(Date, "now", () => new Date(2026, 10, 4, 12, 0).getTime());
  container.querySelector("#sgo-nn-time").value = "";
  await container.querySelector("#sgo-nn-add").listeners.click();
  assert.match(container.querySelector("#sgo-nn-add-status").textContent, /Zadaj platný čas/);
  container.querySelector("#sgo-nn-time").value = "12:01";
  await container.querySelector("#sgo-nn-add").listeners.click();
  assert.match(container.querySelector("#sgo-nn-add-status").textContent, /budúcnosti.*Včera/);
  assert.equal(container.querySelector("#sgo-nn-add-status").dataset.error, "true");
  assert.equal(store["sgo-nn-history"].entries.length, 1, "Invalid times do not create an entry");
  container.querySelector("#sgo-nn-yesterday").checked = true;
  await container.querySelector("#sgo-nn-add").listeners.click();
  assert.equal(store["sgo-nn-history"].entries[1].at, new Date(2026, 10, 3, 12, 1).getTime());
  await container.querySelector("#sgo-nn-history").children[1].children[4].listeners.click();
  assert.equal(store["sgo-nn-history"].entries.length, 1);
  mockNow.mock.restore();
  const past = new Date(Date.now() - 3 * 3600000);
  const localPast = new Date(past.getTime() - past.getTimezoneOffset() * 60000).toISOString().slice(11, 16);
  container.querySelector("#sgo-nn-time").value = localPast;
  container.querySelector("#sgo-nn-yesterday").checked = past.toDateString() !== new Date().toDateString();
  failNNWrite = true;
  await container.querySelector("#sgo-nn-add").listeners.click();
  assert.equal(store["sgo-nn-history"].entries.length, 1, "Failed write does not create an entry");
  assert.match(container.querySelector("#sgo-guardian-status").textContent, /storage offline/);
  assert.match(container.querySelector("#sgo-nn-add-status").textContent, /storage offline/);
  failNNWrite = false;
  await container.querySelector("#sgo-nn-add").listeners.click();
  assert.equal(store["sgo-nn-history"].entries.length, 2);
  assert.equal(store["sgo-nn-history"].entries[1].source, "manual");
  assert.match(container.querySelector("#sgo-nn-add-status").textContent, /40–60 minút/);
  assert.equal(container.querySelector("#sgo-nn-add-status").dataset.error, "false");
  const addedAt = store["sgo-nn-history"].entries[1].at;
  const estimate = G.localNNState({ entries: [store["sgo-nn-history"].entries[1]] }, addedAt);
  assert.equal(estimate.start, addedAt + 40 * 60000);
  assert.equal(estimate.end, addedAt + 60 * 60000);
  const manual = container.querySelector("#sgo-nn-history").children[1];
  manual.children[1].value = localPast;
  await manual.children[2].listeners.click();
  assert.equal(store["sgo-nn-history"].entries[1].at, G.timeOnDay(localPast, past.getTime()));
  manual.children[1].value = "00:01";
  await manual.children[2].listeners.click();
  assert.equal(store["sgo-nn-history"].entries[1].at, G.timeOnDay("00:01", past.getTime()), "Editing retains the original date");
  await container.querySelector("#sgo-nn-history").children[1].children[4].listeners.click();
  assert.equal(store["sgo-nn-history"].entries.length, 1);
  assert.match(container.querySelector("#sgo-guardian-items").children[2].children[1].textContent, /^Vlastné/);
  assert.match(container.querySelector("#sgo-nn-mail").textContent, /Pošta:/);
  assert.match(container.querySelector("#sgo-nn-local").textContent, /Vlastný odhad:/);
  assert.equal(bodyEl.children.length, 1, "Full-screen alert appended to document.body outside #sgo-addon");
  const alertOverlay = bodyEl.children[0];
  assert.equal(alertOverlay.id, "sgo-nn-alert");
  await new Promise(r => setTimeout(r, 10));
  assert.ok(docClickListener, "Document click listener registered to dismiss anywhere");
  docClickListener();
  assert.equal(alertOverlay.removed, true, "Clicking anywhere hides the alert");

  const secondElements = new Map();
  const secondContainer = { querySelector(selector) {
    if (!secondElements.has(selector)) secondElements.set(selector, new Element());
    return secondElements.get(selector);
  } };
  const second = G.mount(secondContainer, {
    storage: { get: async key => store[key], set: async (key, val) => {
      if (key === "sgo-nn-history" && failNNWrite) throw new Error("storage offline");
      store[key] = structuredClone(val);
    } },
    log() {}, canEdit: () => true, getDocument: async () => ({}),
    delayFn: () => 10000, navigate: async () => {}
  });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(secondContainer.querySelector("#sgo-nn-history").children.length, 1, "History survives a new mount");
  await secondContainer.querySelector("#sgo-nn-start").listeners.click();
  offers.push({ planet: "NEXT-4444-44", type: "Asteroid" });
  await second.resumeNNWatch();
  await second.resumeNNWatch();
  failNNWrite = true;
  await second.resumeNNWatch();
  assert.equal(session.has("sgo-nn-watch"), false, "Storage failure stops the watch");
  assert.equal(store["sgo-nn-history"].entries.length, 1);
  assert.match(secondContainer.querySelector("#sgo-guardian-status").textContent, /storage offline/);
  assert.equal(bodyEl.children.length, 1, "Failed persistence does not show a new success alert");
});
