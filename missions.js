(function (root) {
  "use strict";
  const LOG_KEY = "sgo-missions-log";
  const PENDING_KEY = "sgo-missions-pending";
  const base = { page: "jednotky", akce: "sgc-team" };
  const categories = ["bojova", "vedecka", "diplomaticka", "pruzkumna", "zachranna", "specialni"];
  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  function gameUrl(section, extra = {}) {
    const url = new URL("game.php", location.href);
    url.search = new URLSearchParams({ ...base, s: section, ...extra });
    return url.href;
  }
  function missionList(doc) {
    const active = doc.querySelector(".sg-kategorie-btn.active");
    if (!active || !/[?&]setfilter=vse(?:&|$)/.test(active.getAttribute("href") || "")) {
      throw new Error("V hre nastav filter misií na Všetky a skús to znova.");
    }
    const cards = [...doc.querySelectorAll(".sg-mise-card")];
    if (!cards.length) throw new Error("Nenašiel som zoznam misií.");
    const result = [];
    for (const card of cards) {
      if (card.classList.contains("locked") || card.querySelector("button")?.disabled) continue;
      const match = /^location\.href='game\.php\?page=jednotky&akce=sgc-team&s=mise_detail&id=(\d+)'$/.exec(card.getAttribute("onclick") || "");
      const name = clean(card.querySelector(".sg-mise-overlay-nazev")?.textContent);
      if (!match || !name) throw new Error("Nerozpoznaná dostupná misia; zoznam nebol spracovaný.");
      const category = card.getAttribute("data-kategorie");
      if (!categories.includes(category)) throw new Error(`Nerozpoznaný typ misie ${name}; vysielanie bolo zastavené.`);
      const price = clean(card.textContent).match(/Cena:\s*([\d\s]+)\s*NAQ/i);
      result.push({ id: match[1], name, category, planet: /Planeta\s*-\s*šance na získání/i.test(card.textContent), price: price ? `${clean(price[1])} NAQ` : null });
    }
    if (new Set(result.map(item => item.id)).size !== result.length) throw new Error("Duplicitné misie v zozname.");
    return result.sort((a, b) => Number(b.planet) - Number(a.planet));
  }
  function chooseTactic(category, score) {
    if (!categories.includes(category) || !Number.isFinite(score)) throw new Error("Nerozpoznaný typ misie alebo skóre tímu.");
    if (category === "diplomaticka") return { value: "diplomaticky", label: "diplomatická" };
    return score >= 130 ? { value: "agresivni", label: "agresívna" } : { value: "opatrny", label: "opatrná" };
  }
  function missionTeams(doc, missionId) {
    if (missionId) {
      const scripts = [...doc.querySelectorAll("script")].map(script => script.textContent).join("\n");
      const identity = /mise_id=(\d+)&taktika=/.exec(scripts);
      if (!identity || identity[1] !== missionId) throw new Error(`Detail misie ${missionId} sa nepodarilo overiť.`);
    }
    return [...doc.querySelectorAll(".sg-tym[data-tym-id]")].map(el => {
      const id = el.getAttribute("data-tym-id");
      const name = clean(el.querySelector(".sg-tym-name")?.textContent);
      const match = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(clean(el.querySelector(".sg-tym-percent")?.textContent));
      if (!/^\d+$/.test(id || "") || !name || !match) throw new Error("Nerozpoznané skóre alebo identita tímu v detaile misie.");
      return { id, name, score: Number(match[1].replace(",", ".")), available: !el.classList.contains("disabled") && el.getAttribute("onclick") === "vyberTym(this)" };
    });
  }
  function memberIds(doc) {
    if (!doc.querySelector(".sg-tym-radek")) throw new Error("Nenašiel som prehľad taktických tímov.");
    const ids = new Set();
    for (const link of doc.querySelectorAll('.sg-tym-radek:not(.na-misi) a[href*="clen-detail"]')) {
      const url = new URL(link.getAttribute("href"), location.href);
      const id = url.searchParams.get("clen_id");
      if (url.origin !== location.origin || url.pathname !== location.pathname || url.searchParams.get("page") !== base.page ||
          url.searchParams.get("akce") !== base.akce || url.searchParams.get("s") !== "clen-detail" || !/^\d+$/.test(id || "")) {
        throw new Error("Nerozpoznaný odkaz na člena tímu.");
      }
      ids.add(id);
    }
    return [...ids];
  }
  function memberActions(doc, id) {
    const scripts = [...doc.querySelectorAll("script")].map(script => script.textContent).join("\n");
    const identity = /\bconst\s+clenId\s*=\s*(\d+)\s*;/.exec(scripts);
    if (!identity || identity[1] !== id) throw new Error(`Detail člena ${id} sa nepodarilo overiť.`);
    const heal = doc.querySelector('button[onclick="lecitClena(\'casove\')"]');
    const random = doc.querySelector(".sg-random-xp-btn");
    return { heal: Boolean(heal && !heal.disabled), random: Boolean(random && !random.disabled && /^trenovatRandom\(/.test(random.getAttribute("onclick") || "")) };
  }
  function mount(container, { getDocument, canEdit, delay = ms => new Promise(resolve => setTimeout(resolve, ms)), random = Math.random, post = fetch }) {
    container.innerHTML = `<div class="sgo-missions">
      <div class="sgo-missions-intro">
        <div><span class="sgo-eyebrow">TAKTICKÝ TÍM</span><h2>Misie</h2></div>
        <span class="sgo-missions-badge">Ručné spustenie</span>
      </div>
      <section class="sgo-missions-card" aria-labelledby="sgo-missions-prepare-title">
        <div class="sgo-missions-card-heading"><span class="sgo-missions-number" aria-hidden="true">01</span><div><h3 id="sgo-missions-prepare-title">Príprava tímov</h3><p>Časové liečenie zranených členov a náhodné rozdelenie dostupných XP.</p></div></div>
        <button type="button" id="sgo-missions-prepare" class="sgo-missions-button">Liečiť a prideliť XP</button>
      </section>
      <section class="sgo-missions-card" aria-labelledby="sgo-missions-send-title">
        <div class="sgo-missions-card-heading"><span class="sgo-missions-number" aria-hidden="true">02</span><div><h3 id="sgo-missions-send-title">Vyslanie na misie</h3><p>Najprv misie s možnosťou zisku planéty, potom ostatné.</p></div></div>
        <div class="sgo-missions-rules"><span>Skóre nad 100 %</span><span>Diplomacia: diplomatická</span><span>Od 130 %: agresívna</span><span>Inak opatrná</span></div>
        <p class="sgo-missions-warning">Misie môžu spotrebovať suroviny. Agresívna taktika zvyšuje riziko zranenia a smrti.</p>
        <button type="button" id="sgo-missions-send" class="sgo-missions-button">Vyslať tímy</button>
      </section>
      <section class="sgo-missions-progress" aria-labelledby="sgo-missions-progress-title">
        <div class="sgo-missions-progress-heading"><h3 id="sgo-missions-progress-title">Priebeh</h3><button type="button" id="sgo-missions-stop" disabled>Zastaviť</button></div>
        <p id="sgo-missions-status" role="status">Pripravené na spustenie.</p>
        <div id="sgo-missions-pending" hidden><p>Výsledok poslednej akcie nie je istý. Over ho v hre pred pokračovaním.</p><button type="button" id="sgo-missions-ack">Overil som stav v hre</button></div>
        <div class="sgo-missions-log-heading"><strong>Denník</strong><span>Aktuálna relácia</span></div>
        <div class="sgo-missions-log" id="sgo-missions-log" role="log" aria-label="Denník misií" aria-live="polite"></div>
      </section>
    </div>`;
    const $ = selector => container.querySelector(selector);
    let working = false;
    let stopped = false;
    function lines() {
      const value = JSON.parse(sessionStorage.getItem(LOG_KEY) || "[]");
      if (!Array.isArray(value) || value.some(x => typeof x !== "string")) throw new Error("Denník misií je poškodený.");
      return value;
    }
    function draw() {
      $("#sgo-missions-log").textContent = lines().join("\n");
      $("#sgo-missions-pending").hidden = !sessionStorage.getItem(PENDING_KEY);
      $("#sgo-missions-prepare").disabled = working;
      $("#sgo-missions-send").disabled = working;
      $("#sgo-missions-stop").disabled = !working;
    }
    function log(text) {
      const entries = lines();
      entries.push(`${new Date().toLocaleTimeString("sk-SK")} · ${text}`);
      sessionStorage.setItem(LOG_KEY, JSON.stringify(entries));
      $("#sgo-missions-status").textContent = text;
      draw();
    }
    async function pause() {
      const ms = 600 + Math.floor(random() * 1201);
      await delay(ms);
      if (stopped) throw new Error("Zastavené používateľom.");
    }
    async function action(path, values, description) {
      if (stopped) throw new Error("Zastavené používateľom.");
      const url = new URL(`game/jednotky/sgteam/ajax/${path}`, location.href);
      const pending = { description, at: Date.now() };
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
      log(`Odosielam: ${description}.`);
      let data;
      try {
        const response = await post(url.href, { method: "POST", credentials: "same-origin", cache: "no-store", body: new URLSearchParams(values) });
        if (!response.ok || response.redirected || new URL(response.url).origin !== url.origin || new URL(response.url).pathname !== url.pathname) throw new Error(`Neplatná odpoveď HTTP ${response.status}`);
        data = await response.json();
        if (typeof data.success !== "boolean" || typeof data.message !== "string") throw new Error("Nerozpoznaná odpoveď hry");
      } catch (error) {
        throw new Error(`${description}: výsledok nie je istý (${error.message}). Over stav v hre.`);
      }
      sessionStorage.removeItem(PENDING_KEY);
      draw();
      log(`${description}: ${data.message}`);
      return data.success;
    }
    async function prepare() {
      log("Načítavam členov tímov, ktoré nie sú na misii.");
      const ids = memberIds(await getDocument(gameUrl("stanka")));
      log(`Na kontrolu: ${ids.length} členov.`);
      for (const id of ids) {
        await pause();
        const doc = await getDocument(gameUrl("clen-detail", { clen_id: id }));
        const options = memberActions(doc, id);
        log(`Člen ${id}: ${options.heal ? "možno začať časové liečenie" : "liečenie nedostupné"}; ${options.random ? "XP dostupné" : "XP nedostupné"}.`);
        if (options.heal) {
          await pause();
          await action("lecit_clena.php", { clen_id: id, typ: "casove" }, `Člen ${id}, časové liečenie`);
        }
        if (options.random) {
          await pause();
          await action("trenovat_za_xp.php", { clen_id: id, random: "1" }, `Člen ${id}, náhodné XP`);
        }
      }
      log("Kontrola členov dokončená.");
    }
    async function dispatch() {
      log("Načítavam dostupné misie.");
      const missions = missionList(await getDocument(gameUrl("mise")));
      log(`Nájdených ${missions.length} misií; planéty majú prednosť.`);
      const sent = new Set();
      for (const mission of missions) {
        await pause();
        log(`Kontrolujem ${mission.name}${mission.planet ? " · možná planéta" : ""}${mission.price ? ` · cena ${mission.price}` : ""}.`);
        let doc = await getDocument(gameUrl("mise_detail", { id: mission.id }));
        if (!doc.querySelector("#btnOdeslat")) { log(`${mission.name}: vyslanie nie je dostupné, preskakujem.`); continue; }
        let teams = missionTeams(doc, mission.id);
        if (!teams.some(team => team.available && !sent.has(team.id))) log(`${mission.name}: žiadny ďalší dostupný tím.`);
        for (const team of teams.filter(t => t.available && t.score <= 100)) log(`${mission.name}: ${team.name} má ${team.score} %, nevysielam.`);
        while (!stopped) {
          const team = teams.find(t => t.available && t.score > 100 && !sent.has(t.id));
          if (!team) break;
          const tactic = chooseTactic(mission.category, team.score);
          if (!doc.querySelector(`.sg-taktika[data-taktika="${tactic.value}"]`)) throw new Error(`${mission.name}: taktika ${tactic.label} nie je v detaile dostupná.`);
          await pause();
          if (await action("odeslat_na_misi.php", { tym_id: team.id, mise_id: mission.id, taktika: tactic.value }, `${team.name} → ${mission.name} (${team.score} %) · taktika ${tactic.label}${mission.planet ? " · planéta" : ""}${mission.price ? ` · cena ${mission.price}` : ""}`)) sent.add(team.id);
          else break;
          await pause();
          doc = await getDocument(gameUrl("mise_detail", { id: mission.id }));
          if (!doc.querySelector("#btnOdeslat")) break;
          teams = missionTeams(doc, mission.id);
        }
      }
      if (stopped) throw new Error("Zastavené používateľom.");
      log(`Prehľad misií dokončený. Vyslaných tímov: ${sent.size}.`);
    }
    async function run(task) {
      if (working) return;
      if (sessionStorage.getItem(PENDING_KEY)) { log("Najprv over neistý výsledok poslednej akcie v hre."); return; }
      if (!canEdit()) { log("Najprv dokonči inú prebiehajúcu operáciu."); return; }
      working = true; stopped = false; draw();
      try { await task(); } catch (error) { log(`Zastavené: ${error.message}`); }
      finally { working = false; draw(); }
    }
    $("#sgo-missions-prepare").addEventListener("click", () => run(prepare));
    $("#sgo-missions-send").addEventListener("click", () => run(dispatch));
    $("#sgo-missions-stop").addEventListener("click", () => { stopped = true; log("Zastavenie po dokončení aktuálnej požiadavky."); });
    $("#sgo-missions-ack").addEventListener("click", () => {
      if (working) return;
      sessionStorage.removeItem(PENDING_KEY);
      log("Používateľ potvrdil kontrolu poslednej akcie v hre.");
    });
    draw();
    return { get isWorking() { return working; } };
  }
  const api = { missionList, missionTeams, memberIds, memberActions, chooseTactic, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGOMissions = api;
})(globalThis);
