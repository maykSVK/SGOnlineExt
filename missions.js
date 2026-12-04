(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.SGO;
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
  function availableTeamIds(doc) {
    const rows = [...doc.querySelectorAll(".sg-tym-radek")];
    if (!rows.length) throw new Error("Nenašiel som prehľad taktických tímov.");
    return rows.filter(row => !row.classList.contains("na-misi")).map(row => {
      const id = row.querySelector(".sg-toggle-btn")?.getAttribute("data-tym-id");
      if (!/^\d+$/.test(id || "")) throw new Error("Nerozpoznaný dostupný tím.");
      return id;
    });
  }
  function memberActions(doc, id) {
    const scripts = [...doc.querySelectorAll("script")].map(script => script.textContent).join("\n");
    const identity = /\bconst\s+clenId\s*=\s*(\d+)\s*;/.exec(scripts);
    if (!identity || identity[1] !== id) throw new Error(`Detail člena ${id} sa nepodarilo overiť.`);
    const heal = doc.querySelector('button[onclick="lecitClena(\'casove\')"]');
    const random = doc.querySelector(".sg-random-xp-btn");
    return { heal: Boolean(heal && !heal.disabled), random: Boolean(random && !random.disabled && /^trenovatRandom\(/.test(random.getAttribute("onclick") || "")) };
  }
  function shipUrl(extra = {}) {
    const url = new URL("game.php", location.href);
    url.search = new URLSearchParams({ page: "jednotky", akce: "kosmicke-lode", p: "mise", ...extra });
    return url.href;
  }
  function shipMissions(doc) {
    const rows = [...doc.querySelectorAll("table.table tr[onclick]")];
    if (!rows.length) throw new Error("Nenašiel som zoznam lodných misií.");
    const missions = rows.map(row => {
      const match = /[?&]mission=(\d+)&lod=\d+/.exec(row.getAttribute("onclick") || "");
      const cells = [...row.cells];
      if (!match || cells.length !== 5) throw new Error("Nerozpoznaná lodná misia.");
      const rewards = [...cells[4].querySelectorAll("img")].map(img => {
        const title = clean(img.getAttribute("title"));
        const src = img.getAttribute("src");
        if (!title || !src) throw new Error("Nerozpoznaná ikona odmeny lodnej misie.");
        const url = new URL(src, location.href);
        if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) throw new Error("Nerozpoznaná adresa ikony odmeny.");
        return { title, src: url.href };
      });
      if (!clean(cells[0].textContent) || !rewards.length) throw new Error("Nerozpoznaná lodná misia.");
      return { id: match[1], name: clean(cells[0].textContent), level: clean(cells[1].textContent),
        duration: clean(cells[2].textContent), damage: clean(cells[3].textContent), rewards };
    });
    if (new Set(missions.map(m => m.id)).size !== missions.length) throw new Error("Duplicitné lodné misie.");
    return missions;
  }
  function shipMissionCandidates(doc, shipId, missions) {
    const rows = [...doc.querySelectorAll("table.table tr[onclick]")];
    const candidates = new Map();
    for (const row of rows) {
      const match = /[?&]mission=(\d+)&lod=(\d+)/.exec(row.getAttribute("onclick") || "");
      if (!match || match[2] !== shipId || candidates.has(match[1])) throw new Error(`Nerozpoznaný zoznam misií pre loď ${shipId}.`);
      const color = (row.style?.color || "").toLowerCase();
      candidates.set(match[1], color !== "red");
    }
    if (candidates.size !== missions.length || missions.some(mission => !candidates.has(mission.id))) {
      throw new Error(`Zoznam misií pre loď ${shipId} sa zmenil. Načítaj ho znova.`);
    }
    return candidates;
  }
  function availableShips(doc) {
    const screen = doc.querySelector(".prvni-screen");
    if (!screen) {
      if (/Nemáte k dispozici žádnou volnou loď/.test(doc.querySelector("#upgrady")?.textContent || "")) return [];
      throw new Error("Nenašiel som hangár lodných misií.");
    }
    const ships = [...screen.querySelectorAll('select[name="moje-lod"] option')].filter(o => o.value !== "0").map(o => {
      const match = /^(.*?)\s*\(L:\s*\d+\)$/.exec(clean(o.textContent));
      if (!/^\d+$/.test(o.value) || !match || !match[1]) throw new Error("Nerozpoznaná loď v hangári.");
      return { id: o.value, name: match[1] };
    });
    const selected = screen.querySelector('input[type="hidden"][name="moje-lod"]');
    const name = clean(screen.querySelector('span[style*="font-weight: bold"]')?.textContent);
    if (name) {
      const links = [...doc.querySelectorAll("table.table tr[onclick]")].map(row => /[?&]mission=\d+&lod=(\d+)/.exec(row.getAttribute("onclick") || "")?.[1]).filter(Boolean);
      const id = selected?.value || links[0];
      if (!/^\d+$/.test(id || "") || links.some(link => link !== id)) throw new Error("Nerozpoznaná vybraná loď.");
      ships.push({ id, name });
    } else if (selected) {
      throw new Error("Nerozpoznaná vybraná loď.");
    }
    if (new Set(ships.map(s => s.id)).size !== ships.length || new Set(ships.map(s => s.name)).size !== ships.length) {
      throw new Error("Lode nemajú jednoznačnú identitu; over ich v hre.");
    }
    return ships;
  }
  function dockShips(doc, available) {
    const root = doc.querySelector("#upgrady");
    const slots = [...doc.querySelectorAll("#upgrady .hangar-zaklad")];
    const hangars = [...doc.querySelectorAll("#upgrady .hangar")];
    if (!root || !slots.length || slots.length !== hangars.length) throw new Error("Nerozpoznaný počet hangárov v dokoch.");
    const names = new Set();
    const ships = [];
    let empty = 0;
    for (const hangar of hangars) {
      const name = clean(hangar.querySelector(".nazev-lodi")?.textContent);
      if (!name) {
        if (hangar.querySelector(".img-lodi")) throw new Error("Nerozpoznaný obsah hangára.");
        empty++;
        continue;
      }
      if (names.has(name)) throw new Error("Lode v dokoch nemajú jednoznačné názvy.");
      names.add(name);
      const type = clean(hangar.querySelector('img[title="Typ lodě"]')?.closest("td")?.nextElementSibling?.textContent);
      const status = clean(hangar.querySelector('img[title="Stav lodi"]')?.closest("td")?.nextElementSibling?.textContent);
      if (!type || !["Na misi", "Ukotvena v hangáru"].includes(status)) throw new Error(`Nerozpoznaný stav lode ${name}.`);
      const free = available.find(ship => ship.name === name);
      if ((status === "Ukotvena v hangáru") !== Boolean(free)) throw new Error(`Nesúhlasí dostupnosť lode ${name} v dokoch a misiách.`);
      ships.push({ name, type, status, id: free?.id || null });
    }
    if (available.some(ship => !names.has(ship.name))) throw new Error("Loď z misií sa nenašla v dokoch.");
    return { ships, empty };
  }
  function shipDetail(doc, missionId, shipId) {
    const priceRow = [...doc.querySelectorAll("tr")].find(row => row.querySelector('img[title="Cena mise"]'));
    const cell = priceRow?.cells?.[1];
    if (!cell) throw new Error("Nerozpoznaná cena lodnej misie.");
    const icons = [...cell.childNodes].filter(node => node.nodeType === 1 && node.tagName === "IMG");
    if (!icons.length || icons.some(icon => !clean(icon.getAttribute("title") || icon.getAttribute("alt")))) throw new Error("Nerozpoznaná mena ceny lodnej misie.");
    const price = clean([...cell.childNodes].map(node => node.nodeType === 1 && node.tagName === "IMG" ?
      ` ${node.getAttribute("title") || node.getAttribute("alt") || ""} ` : node.textContent).join(""));
    if (!price || !/\d/.test(price)) throw new Error("Nerozpoznaná cena lodnej misie.");
    const priceParts = [...cell.childNodes].map(node => {
      if (node.nodeType !== 1 || node.tagName !== "IMG") return { text: node.textContent };
      const title = clean(node.getAttribute("title") || node.getAttribute("alt"));
      const src = node.getAttribute("src");
      if (!src) throw new Error("Nerozpoznaná ikona ceny lodnej misie.");
      const url = new URL(src, location.href);
      if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) throw new Error("Nerozpoznaná adresa ikony ceny.");
      return { title, src: url.href, className: node.getAttribute("class") || "" };
    });
    const button = doc.querySelector('form button[name="send"]');
    if (!button) return { price, priceParts, available: false };
    const form = button.closest("form");
    const url = new URL(form.getAttribute("action"), location.href);
    if (form.method.toLowerCase() !== "post" || url.origin !== location.origin || !["/game.php", "/www/game.php"].includes(url.pathname) ||
        url.searchParams.get("page") !== "jednotky" || url.searchParams.get("akce") !== "kosmicke-lode" ||
        url.searchParams.get("p") !== "mise" || url.searchParams.get("mission") !== missionId || url.searchParams.get("lod") !== shipId ||
        form.querySelector('input[name="id-lodi"]')?.value !== shipId || form.querySelector('input[name="mise"]')?.value !== missionId ||
        button.value !== "Odeslat" || button.disabled) throw new Error("Nerozpoznaný formulár vyslania lode.");
    return { price, priceParts, available: true, url: url.href };
  }
  function shipSent(doc, ship, mission) {
    const rows = [...doc.querySelectorAll("#probihajici-mise tr")];
    return rows.some(row => {
      const cells = [...row.cells];
      return cells.length >= 3 && clean(cells[0].textContent) === ship.name &&
        new RegExp(`^Mise č\\.${mission.id}(?:\\s|$)`).test(clean(cells[2].textContent)) &&
        clean(cells[2].textContent).includes(mission.name);
    });
  }
  function mount(container, { getDocument, canEdit, delay = ms => new Promise(resolve => setTimeout(resolve, ms)), random = Math.random, post = fetch }) {
    container.innerHTML = `<div class="sgo-missions">
      <div class="sgo-missions-intro">
        <div><span class="sgo-eyebrow">TÍMY A LODE</span><h2>Misie</h2></div>
        <span class="sgo-missions-badge">Ručné spustenie</span>
      </div>
      <div class="sgo-missions-workspace">
      <div class="sgo-missions-controls">
      <section class="sgo-missions-card sgo-missions-ships" aria-labelledby="sgo-ships-title">
        <div class="sgo-missions-section-heading">
          <h3 id="sgo-ships-title">Kozmické lode</h3>
          <div class="sgo-missions-info">
            <button type="button" class="sgo-missions-info-button" aria-label="Informácie o kozmických lodiach" aria-describedby="sgo-ships-help">i</button>
            <div id="sgo-ships-help" class="sgo-missions-help" role="tooltip">Načítaj misie, odmeny a cenu pre každú voľnú loď. Loď sa môže poškodiť alebo zničiť. Vojenský sprievod sa nekupuje.</div>
          </div>
        </div>
        <button type="button" id="sgo-ships-load" class="sgo-missions-button">Načítať lodné misie</button>
        <p id="sgo-ships-docks" class="sgo-missions-warning" role="status"></p>
        <fieldset id="sgo-ships-selection" class="sgo-ships-selection"><legend>Lode</legend><div id="sgo-ships-list">Najprv načítaj lodné misie.</div></fieldset>
        <fieldset id="sgo-ships-missions" class="sgo-ships-selection"><legend>Dostupné misie</legend><div id="sgo-ships-list-missions">Najprv načítaj lodné misie.</div></fieldset>
        <button type="button" id="sgo-ships-send" class="sgo-missions-button" disabled>Vyslať vybrané lode</button>
      </section>
      <section class="sgo-missions-card sgo-missions-teams" aria-labelledby="sgo-missions-teams-title">
        <div class="sgo-missions-section-heading">
          <h3 id="sgo-missions-teams-title">Taktické tímy</h3>
          <div class="sgo-missions-info">
            <button type="button" class="sgo-missions-info-button" aria-label="Informácie o taktických tímoch" aria-describedby="sgo-teams-help">i</button>
            <div id="sgo-teams-help" class="sgo-missions-help" role="tooltip">
              <p>Časové liečenie zranených členov a náhodné rozdelenie dostupných XP.</p>
              <p>Najprv misie s možnosťou zisku planéty, potom ostatné. Skóre nad 100 %. Diplomatické misie používajú diplomatickú taktiku, ostatné od 130 % agresívnu, inak opatrnú.</p>
              <p>Misie môžu spotrebovať suroviny. Agresívna taktika zvyšuje riziko zranenia a smrti.</p>
            </div>
          </div>
        </div>
        <button type="button" id="sgo-missions-prepare" class="sgo-missions-button">Liečiť a prideliť XP</button>
        <button type="button" id="sgo-missions-send" class="sgo-missions-button">Vyslať tímy</button>
      </section>
      </div>
      <section class="sgo-missions-progress" aria-labelledby="sgo-missions-progress-title">
        <div class="sgo-missions-progress-info">
        <div class="sgo-missions-progress-heading"><h3 id="sgo-missions-progress-title">Priebeh</h3><button type="button" id="sgo-missions-stop" disabled>Zastaviť</button></div>
        ${C.progressMarkup("sgo-missions-bar")}
        <p id="sgo-missions-progress-count" class="sgo-missions-progress-count"></p>
        <p id="sgo-missions-status" role="status">Pripravené na spustenie.</p>
        <div id="sgo-missions-pending" hidden><p>Výsledok poslednej akcie nie je istý. Over ho v hre pred pokračovaním.</p><button type="button" id="sgo-missions-ack">Overil som stav v hre</button></div>
        </div>
        <div class="sgo-missions-log-heading"><strong>Denník</strong><span>Aktuálna relácia</span></div>
        <div class="sgo-missions-log" id="sgo-missions-log" role="log" aria-label="Denník misií" aria-live="polite"></div>
      </section>
      </div>
    </div>`;
    const $ = selector => container.querySelector(selector);
    let working = false;
    let stopped = false;
    let shipOptions = [];
    let dockList = [];
    let selectedShips = new Set();
    let selectedMission = "";
    let progress = { phase: "Príprava", completed: 0, total: null, detail: "", state: "running" };
    const updateProgress = update => {
      progress = { ...progress, ...update };
      C.showProgress(container, "sgo-missions-bar", progress);
    };
    function lines() {
      const value = JSON.parse(sessionStorage.getItem(LOG_KEY) || "[]");
      if (!Array.isArray(value) || value.some(x => typeof x !== "string")) throw new Error("Denník misií je poškodený.");
      return value;
    }
    function drawLog() {
      const target = $("#sgo-missions-log");
      const follow = target.scrollHeight - target.scrollTop - target.clientHeight < 30;
      const entries = lines().map(text => {
        const entry = document.createElement("div");
        entry.textContent = text;
        if (/^\S+ · CHYBA:/.test(text)) entry.className = "sgo-missions-log-error";
        return entry;
      });
      target.replaceChildren(...entries);
      if (follow) target.scrollTop = target.scrollHeight;
    }
    function draw() {
      const pending = $("#sgo-missions-pending");
      const showPending = !working && Boolean(sessionStorage.getItem(PENDING_KEY));
      const changed = pending.hidden === showPending;
      pending.hidden = !showPending;
      if (changed) {
        const info = $(".sgo-missions-progress-info");
        info.scrollTop = showPending ? info.scrollHeight : 0;
      }
      $("#sgo-missions-prepare").disabled = working;
      $("#sgo-missions-send").disabled = working;
      $("#sgo-ships-load").disabled = working;
      $("#sgo-ships-selection").disabled = working;
      $("#sgo-ships-missions").disabled = working;
      $("#sgo-ships-send").disabled = working || !shipOptions.some(option => option.id === selectedMission && option.ships.some(ship => selectedShips.has(ship.id) && ship.available));
      $("#sgo-missions-stop").disabled = !working;
    }
    function log(text, isError = false) {
      if (isError) text = `CHYBA: ${text}`;
      const entries = lines();
      entries.push(`${new Date().toLocaleTimeString("sk-SK")} · ${text}`);
      sessionStorage.setItem(LOG_KEY, JSON.stringify(entries));
      $("#sgo-missions-status").textContent = text;
      drawLog();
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
      log(`${description}: ${data.message}`, !data.success);
      return data.success;
    }
    async function prepare() {
      log("Načítavam členov tímov, ktoré nie sú na misii.");
      const ids = memberIds(await getDocument(gameUrl("stanka")));
      log(`Na kontrolu: ${ids.length} členov.`);
      updateProgress({ phase: "Príprava členov", completed: 0, total: ids.length });
      for (const [index, id] of ids.entries()) {
        updateProgress({ completed: index, detail: `Kontrolujem člena ${id}.` });
        $("#sgo-missions-progress-count").textContent = `Príprava členov: ${index + 1} / ${ids.length}`;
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
        updateProgress({ completed: index + 1 });
      }
      $("#sgo-missions-progress-count").textContent = `Príprava členov: ${ids.length} / ${ids.length}`;
      log("Kontrola členov dokončená.");
    }
    async function dispatch() {
      log("Načítavam dostupné tímy.");
      const available = new Set(availableTeamIds(await getDocument(gameUrl("stanka"))));
      updateProgress({ phase: "Kontrola tímov", completed: 0, total: available.size });
      $("#sgo-missions-progress-count").textContent = `Vyslané tímy: 0 / ${available.size}`;
      if (!available.size) { log("Žiadny tím nie je voľný; misie netreba prehľadávať."); return; }
      log("Načítavam dostupné misie.");
      const missions = missionList(await getDocument(gameUrl("mise")));
      log(`Nájdených ${missions.length} misií; planéty majú prednosť.`);
      const details = new Map();
      let sent = 0;
      for (const [teamIndex, teamId] of [...available].entries()) {
        updateProgress({ completed: teamIndex, detail: `Kontrolujem tím ${teamId} · vyslaných ${sent}.` });
        let dispatched = false;
        for (const [index, mission] of missions.entries()) {
          $("#sgo-missions-progress-count").textContent = `Vyslané tímy: ${sent} / ${available.size} · tím ${teamIndex + 1} / ${available.size} · misia ${index + 1} / ${missions.length}`;
          if (!details.has(mission.id)) {
            await pause();
            log(`Kontrolujem ${mission.name}${mission.planet ? " · možná planéta" : ""}${mission.price ? ` · cena ${mission.price}` : ""}.`);
            const doc = await getDocument(gameUrl("mise_detail", { id: mission.id }));
            const enabled = Boolean(doc.querySelector("#btnOdeslat"));
            const teams = enabled ? missionTeams(doc, mission.id) : [];
            if (!enabled) log(`${mission.name}: vyslanie nie je dostupné, preskakujem.`);
            details.set(mission.id, { doc, teams, enabled });
          }
          const { doc, teams, enabled } = details.get(mission.id);
          if (!enabled) continue;
          const team = teams.find(item => item.id === teamId);
          if (!team || !team.available) {
            log(`${mission.name}: tím ${teamId} nie je dostupný.`);
            continue;
          }
          if (team.score <= 100) {
            log(`${mission.name}: ${team.name} má ${team.score} %, nevysielam.`);
            continue;
          }
          const tactic = chooseTactic(mission.category, team.score);
          if (!doc.querySelector(`.sg-taktika[data-taktika="${tactic.value}"]`)) throw new Error(`${mission.name}: taktika ${tactic.label} nie je v detaile dostupná.`);
          await pause();
          if (await action("odeslat_na_misi.php", { tym_id: team.id, mise_id: mission.id, taktika: tactic.value }, `${team.name} → ${mission.name} (${team.score} %) · taktika ${tactic.label}${mission.planet ? " · planéta" : ""}${mission.price ? ` · cena ${mission.price}` : ""}`)) {
            sent++;
            dispatched = true;
            break;
          }
        }
        if (!dispatched) log(`Tím ${teamId}: nenašla sa vhodná misia.`);
        updateProgress({ completed: teamIndex + 1, detail: `Vyslaných tímov: ${sent}.` });
      }
      if (stopped) throw new Error("Zastavené používateľom.");
      $("#sgo-missions-progress-count").textContent = `Vyslané tímy: ${sent} / ${available.size}`;
      log(`Prehľad misií dokončený. Vyslaných tímov: ${sent}.`);
    }
    function renderShipMissions() {
      const list = $("#sgo-ships-list-missions");
      list.replaceChildren();
      const visible = shipOptions.filter(option => option.ships.some(ship => selectedShips.has(ship.id) && ship.available));
      if (!visible.some(option => option.id === selectedMission)) selectedMission = "";
      if (!visible.length) list.textContent = selectedShips.size ? "Pre vybrané lode nie je dostupná žiadna misia." : "Vyber aspoň jednu voľnú loď.";
      for (const mission of visible) {
        const label = document.createElement("label");
        label.className = "sgo-ship-mission";
        const radio = document.createElement("input");
        radio.type = "radio"; radio.name = "sgo-ship-mission"; radio.value = mission.id; radio.checked = mission.id === selectedMission;
        radio.addEventListener("change", () => { selectedMission = mission.id; draw(); });
        const info = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = mission.name;
        const details = document.createElement("span");
        details.className = "sgo-ship-mission-details";
        const selected = mission.ships.filter(ship => selectedShips.has(ship.id));
        const available = selected.filter(ship => ship.available).length;
        details.textContent = `Level ${mission.level} · ${mission.duration} h · Poškodenie ${mission.damage}`;
        const rewards = document.createElement("span");
        rewards.className = "sgo-ship-rewards";
        const rewardLabel = document.createElement("span");
        rewardLabel.textContent = "Odmeny:";
        rewards.append(rewardLabel);
        for (const reward of mission.rewards) {
          const icon = document.createElement("img");
          icon.src = reward.src; icon.alt = reward.title; icon.title = reward.title;
          rewards.append(icon);
        }
        info.append(title, details, rewards);
        const priceGroups = new Map();
        for (const ship of selected.filter(item => item.available)) {
          const key = JSON.stringify(ship.priceParts);
          if (!priceGroups.has(key)) priceGroups.set(key, { parts: ship.priceParts, names: [] });
          priceGroups.get(key).names.push(ship.name);
        }
        for (const group of priceGroups.values()) {
          const cost = document.createElement("span");
          cost.className = "sgo-ship-cost";
          const costLabel = document.createElement("span");
          costLabel.textContent = priceGroups.size === 1 ? "Cena za loď:" : `${group.names.join(", ")}:`;
          cost.append(costLabel);
          for (const part of group.parts) {
            if (part.src) {
              const icon = document.createElement("img");
              icon.src = part.src; icon.alt = part.title; icon.title = part.title;
              icon.className = part.className;
              cost.append(icon);
            } else {
              const text = document.createElement("span");
              text.textContent = part.text;
              cost.append(text);
            }
          }
          info.append(cost);
        }
        if (available < selected.length) {
          const availability = document.createElement("span");
          availability.className = "sgo-ship-mission-details";
          availability.textContent = `Dostupná pre ${available} z ${selected.length} vybraných lodí.`;
          info.append(availability);
        }
        label.append(radio, info); list.append(label);
      }
      draw();
    }
    function renderShipSelection() {
      const list = $("#sgo-ships-list");
      list.replaceChildren();
      for (const ship of dockList) {
        const label = document.createElement("label");
        label.className = "sgo-ship-item";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox"; checkbox.disabled = !ship.id; checkbox.checked = Boolean(ship.id && selectedShips.has(ship.id));
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selectedShips.add(ship.id); else selectedShips.delete(ship.id);
          renderShipMissions();
        });
        const text = document.createElement("span");
        text.textContent = `${ship.name} · ${ship.type}${ship.id ? "" : " · na misii"}`;
        label.append(checkbox, text); list.append(label);
      }
      if (!dockList.length) list.textContent = "V dokoch nie sú žiadne lode.";
      renderShipMissions();
    }
    async function loadShips() {
      shipOptions = [];
      dockList = []; selectedShips.clear(); selectedMission = "";
      $("#sgo-ships-docks").textContent = "";
      renderShipSelection();
      log("Načítavam hangár a lodné misie.");
      const doc = await getDocument(shipUrl());
      const ships = availableShips(doc);
      await pause();
      const dockUrl = new URL(shipUrl()); dockUrl.searchParams.set("p", "doky");
      const docks = dockShips(await getDocument(dockUrl.href), ships);
      dockList = docks.ships;
      selectedShips = new Set(dockList.filter(ship => ship.id && ship.name.toLowerCase() !== "starter").map(ship => ship.id));
      $("#sgo-ships-docks").textContent = docks.empty ? `Voľné miesto v dokoch: ${docks.empty}. Nezabudni dokúpiť loď.` : "Doky sú plné.";
      renderShipSelection();
      log($("#sgo-ships-docks").textContent);
      if (!ships.length) { log("V hangári nie je žiadna voľná loď."); return; }
      $("#sgo-ships-list-missions").textContent = "Načítavam dostupnosť a ceny misií…";
      const missions = shipMissions(doc);
      const options = missions.map(mission => ({ ...mission, ships: [] }));
      let completed = 0;
      const candidatesByShip = [];
      const currentId = /[?&]mission=\d+&lod=(\d+)/.exec(doc.querySelector("table.table tr[onclick]")?.getAttribute("onclick") || "")?.[1];
      if (!currentId || !ships.some(ship => ship.id === currentId)) throw new Error("Nerozpoznaná loď v prehľade misií.");
      const currentCandidates = shipMissionCandidates(doc, currentId, missions);
      const firstMission = missions.find(mission => currentCandidates.get(mission.id)) || missions[0];
      updateProgress({ phase: "Dostupnosť lodí", completed: 0, total: ships.length });
      for (const [index, ship] of ships.entries()) {
        updateProgress({ completed: index, detail: ship.name });
        $("#sgo-missions-progress-count").textContent = `Prehľad dostupnosti lodí: ${index + 1} / ${ships.length}`;
        if (ship.id === currentId) {
          candidatesByShip.push({ ship, candidates: currentCandidates, firstDetail: null });
        } else {
          await pause();
          const shipDoc = await getDocument(shipUrl({ mission: firstMission.id, lod: ship.id }));
          const candidates = shipMissionCandidates(shipDoc, ship.id, missions);
          const firstDetail = candidates.get(firstMission.id) ? shipDetail(shipDoc, firstMission.id, ship.id) : null;
          candidatesByShip.push({ ship, candidates, firstDetail });
        }
        updateProgress({ completed: index + 1 });
      }
      const total = candidatesByShip.reduce((sum, item) => sum + [...item.candidates.values()].filter(Boolean).length, 0);
      updateProgress({ phase: "Overenie cien", completed: 0, total, detail: "" });
      for (const { ship, candidates, firstDetail } of candidatesByShip) {
        for (const mission of options) {
          if (!candidates.get(mission.id)) {
            mission.ships.push({ ...ship, price: null, available: false, excludedByGame: true });
            continue;
          }
          $("#sgo-missions-progress-count").textContent = `Overenie cien pre lode: ${completed} / ${total}`;
          let detail = mission.id === firstMission.id ? firstDetail : null;
          if (!detail) {
            await pause();
            detail = shipDetail(await getDocument(shipUrl({ mission: mission.id, lod: ship.id })), mission.id, ship.id);
          }
          mission.ships.push({ ...ship, ...detail });
          completed++;
          updateProgress({ completed, detail: `${ship.name} · ${mission.name}` });
        }
        log(`${ship.name}: overených ${[...candidates.values()].filter(Boolean).length} dostupných kandidátov.`);
      }
      $("#sgo-missions-progress-count").textContent = `Overenie cien pre lode: ${completed} / ${total}`;
      shipOptions = options;
      const visible = options.filter(option => option.ships.some(ship => selectedShips.has(ship.id) && ship.available)).length;
      log(`Pre vybrané lode je dostupných ${visible} misií. Vyber misiu.`);
      renderShipMissions();
    }
    async function dispatchShips() {
      const mission = shipOptions.find(item => item.id === selectedMission && item.ships.some(ship => selectedShips.has(ship.id) && ship.available));
      if (!mission) throw new Error("Najprv načítaj a vyber lodnú misiu.");
      const overview = await getDocument(shipUrl());
      const current = availableShips(overview);
      if (current.length !== mission.ships.length || current.some(ship => !mission.ships.some(old => old.id === ship.id && old.name === ship.name))) {
        throw new Error("Zoznam voľných lodí sa zmenil. Znovu načítaj misie a ceny.");
      }
      let sent = 0;
      const chosen = mission.ships.filter(ship => selectedShips.has(ship.id));
      updateProgress({ phase: "Kontrola lodí", completed: 0, total: chosen.length });
      for (const [index, ship] of chosen.entries()) {
        updateProgress({ completed: index, detail: `${ship.name} · vyslaných ${sent}.` });
        $("#sgo-missions-progress-count").textContent = `Lode: ${index + 1} / ${chosen.length} · vyslané ${sent}`;
        if (ship.excludedByGame) { log(`${ship.name}: misia nie je dostupná, preskakujem.`); continue; }
        await pause();
        const doc = await getDocument(shipUrl({ mission: mission.id, lod: ship.id }));
        const detail = shipDetail(doc, mission.id, ship.id);
        if (detail.price !== ship.price) throw new Error(`${ship.name}: cena sa zmenila. Znovu načítaj misie a ceny.`);
        if (detail.available !== ship.available) throw new Error(`${ship.name}: dostupnosť misie sa zmenila. Znovu načítaj misie a ceny.`);
        if (!detail.available) { log(`${ship.name}: misia nie je dostupná, preskakujem.`); continue; }
        if ([...doc.querySelectorAll("#probihajici-mise tr")].some(row => clean(row.cells?.[0]?.textContent) === ship.name)) {
          throw new Error(`${ship.name}: loď s týmto menom je už na misii; over stav v hre.`);
        }
        await pause();
        const description = `${ship.name} → ${mission.name} · ${detail.price}`;
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ description, at: Date.now() }));
        log(`Odosielam: ${description}.`);
        try {
          const response = await post(detail.url, { method: "POST", credentials: "same-origin", cache: "no-store",
            body: new URLSearchParams({ "id-lodi": ship.id, mise: mission.id, send: "Odeslat" }) });
          const url = new URL(response.url);
          if (!response.ok || url.origin !== location.origin || !["/game.php", "/www/game.php"].includes(url.pathname)) throw new Error(`Neplatná odpoveď HTTP ${response.status}`);
          const result = new DOMParser().parseFromString(await response.text(), "text/html");
          if (result.querySelector('input[type="password"]') || !shipSent(result, ship, mission)) throw new Error("Hra nepotvrdila loď medzi prebiehajúcimi misiami");
        } catch (error) {
          throw new Error(`${description}: výsledok nie je istý (${error.message}). Over stav v hre.`);
        }
        sessionStorage.removeItem(PENDING_KEY);
        sent++;
        log(`${description}: vyslanie potvrdené.`);
      }
      if (stopped) throw new Error("Zastavené používateľom.");
      $("#sgo-missions-progress-count").textContent = `Lode: ${chosen.length} / ${chosen.length} · vyslané ${sent}`;
      shipOptions = [];
      renderShipMissions();
      log(`Lodné misie dokončené. Vyslaných lodí: ${sent}. Pred ďalším vyslaním načítaj misie znova.`);
    }
    async function run(task) {
      if (working) return;
      if (sessionStorage.getItem(PENDING_KEY)) { log("Najprv over neistý výsledok poslednej akcie v hre.", true); return; }
      if (!canEdit()) { log("Najprv dokonči inú prebiehajúcu operáciu."); return; }
      working = true; stopped = false; draw();
      updateProgress({ phase: "Príprava", completed: 0, total: null, detail: "Načítavam údaje.", state: "running" });
      try { await task(); updateProgress({ completed: progress.total ?? progress.completed, state: "done" }); }
      catch (error) { updateProgress({ state: error.message === "Zastavené používateľom." ? "stopped" : "error", detail: error.message }); log(`Zastavené: ${error.message}`, error.message !== "Zastavené používateľom."); }
      finally { working = false; draw(); }
    }
    $("#sgo-missions-prepare").addEventListener("click", () => run(prepare));
    $("#sgo-missions-send").addEventListener("click", () => run(dispatch));
    $("#sgo-ships-load").addEventListener("click", () => run(loadShips));
    $("#sgo-ships-send").addEventListener("click", () => run(dispatchShips));
    $("#sgo-missions-stop").addEventListener("click", () => { stopped = true; log("Zastavenie po dokončení aktuálnej požiadavky."); });
    $("#sgo-missions-ack").addEventListener("click", () => {
      if (working) return;
      sessionStorage.removeItem(PENDING_KEY);
      log("Používateľ potvrdil kontrolu poslednej akcie v hre.");
    });
    for (const [button, help] of [
      ['[aria-describedby="sgo-ships-help"]', "#sgo-ships-help"],
      ['[aria-describedby="sgo-teams-help"]', "#sgo-teams-help"]
    ]) {
      $(button).addEventListener("focus", () => requestAnimationFrame(() => {
        if (document.activeElement !== $(button)) return;
        const controls = $(".sgo-missions-controls");
        const bounds = controls.getBoundingClientRect();
        const tooltip = $(help).getBoundingClientRect();
        if (tooltip.bottom > bounds.bottom) controls.scrollTop += tooltip.bottom - bounds.bottom;
        if (tooltip.top < bounds.top) controls.scrollTop -= bounds.top - tooltip.top;
      }));
    }
    drawLog();
    draw();
    return { get isWorking() { return working; } };
  }
  const api = { missionList, missionTeams, memberIds, availableTeamIds, memberActions, chooseTactic, shipMissions, shipMissionCandidates, availableShips, dockShips, shipDetail, shipSent, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGOMissions = api;
})(globalThis);
