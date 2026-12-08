(async function () {
  "use strict";
  if (document.readyState === "loading") await new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
  if (!["/www/game.php", "/game.php"].includes(location.pathname)) return;
  if (document.getElementById("sgo-addon")) return;
  const C = globalThis.SGO;
  const RUN_KEY = "sgo-addon-run";
  const STORE_KEY = "sgo-addon-data";
  const MAX_LOG_ENTRIES = 500;
  const MAX_VISIBLE_LOG_ENTRIES = 100;
  const storage = globalThis.SGOStorage.createStorage(globalThis);
  let saved;
  try {
    saved = await storage.get(STORE_KEY);
  } catch (error) {
    console.error("SGO: nastavenia sa nepodarilo nacitat", error);
    alert("SGO: nastavenia sa nepodarilo nacitat. Rozsirenie sa nespustilo.");
    return;
  }
  const data = saved || { plans: {}, logs: JSON.parse(sessionStorage.getItem("sgo-addon-log") || "[]") };
  data.plans ||= {};
  data.logs = Array.isArray(data.logs) ? data.logs.slice(-MAX_LOG_ENTRIES) : [];
  let run = JSON.parse(sessionStorage.getItem(RUN_KEY) || "null");
  let catalog = data.catalog || [];
  let busy = false;
  let operation = 0;
  let timer;
  let watchdog;
  let writes = Promise.resolve();
  let writeTimer = null;
  const root = document.createElement("aside");
  root.id = "sgo-addon";
  root.setAttribute("aria-label", "StarGame pomocnik");
  document.getElementById("sgo-investigation")?.remove();
  root.innerHTML = `<header>
      <button type="button" id="sgo-collapse" aria-label="Zbaliť panel" aria-expanded="true" title="Zbaliť panel">
      <span class="sgo-brand"><span class="sgo-brand-icon" aria-hidden="true">S</span><span class="sgo-brand-title">StarGame pomocník</span></span>
      <span id="sgo-collapse-icon" aria-hidden="true">&minus;</span></button>
    </header>
    <div class="sgo-body">
      <nav class="sgo-navigation" aria-label="Funkcie rozšírenia"><button type="button" id="sgo-back" hidden>&larr; Všetky funkcie</button><span id="sgo-feature-name">Prehľad funkcií</span></nav>
      <section id="sgo-home">
        <section id="sgo-guardian-feature" aria-label="Prehľad"></section>
        <div class="sgo-feature-grid">
        <button type="button" class="sgo-feature-card" id="sgo-open-attacks" title="Typy útokov, jednotky, cooldown a denník"><span class="sgo-feature-icon">01</span><span><strong>Útok na RR</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-population" title="Výpočet a predvyplnenie výroben na planétach"><span class="sgo-feature-icon">02</span><span><strong>Ideálne zaľudnenie</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-sectors" title="Náskok pred súpermi a BBCode hlásenie"><span class="sgo-feature-icon">03</span><span><strong>Naše sektory</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-war" title="Ručný prehľad vlastnej armády, obrany a prijatých špionáží"><span class="sgo-feature-icon">04</span><span><strong>Vojna</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-parks" title="Doplnenie SDI, BS a parkov"><span class="sgo-feature-icon">05</span><span><strong>Dostavby</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-rename" title="Vyhľadanie a premenovanie vlastných planét"><span class="sgo-feature-icon">06</span><span><strong>Premenovanie planét</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-missions" title="Liečenie, XP a vysielanie taktických tímov"><span class="sgo-feature-icon">07</span><span><strong>Misie</strong></span></button>
        <button type="button" class="sgo-feature-card" id="sgo-open-mercenaries" title="Sledovanie ceny a nákup žoldákov pre Battle Pass"><span class="sgo-feature-icon">08</span><span><strong>Žoldáci</strong></span></button>
        </div>
        <section id="sgo-ranking" aria-label="TOP 3 hráčov celkovo"></section>
      </section>
      <section id="sgo-attacks-feature" hidden>
      <div class="sgo-target"><div><span class="sgo-eyebrow">CIEĽ MISIE <span class="sgo-target-tag">Uprchlíci</span></span><select id="sgo-target-select" aria-label="Cieľ útokov"></select></div>
        <button type="button" id="sgo-load" title="Znovu načítať limity, jednotky a planéty">Obnoviť</button>
      </div>
      <div class="sgo-status-box"><span id="sgo-state">PRIPRAVENÝ</span><div id="sgo-status" class="sgo-status" role="status"></div></div>
      ${C.progressMarkup("sgo-attacks-progress")}
      <div class="sgo-actions"><button type="button" id="sgo-start">Spustiť útoky <span aria-hidden="true">&rarr;</span></button>
        <button type="button" id="sgo-stop">Zastaviť</button></div>
      <div class="sgo-tabs" role="tablist" aria-label="Sekcie pomocníka">
        <button type="button" id="sgo-attacks-tab" role="tab" aria-controls="sgo-attacks-view" aria-selected="true">Útoky <span id="sgo-selected-count">0</span></button>
        <button type="button" id="sgo-activity-tab" role="tab" aria-controls="sgo-activity-view" aria-selected="false" tabindex="-1">Denník <span id="sgo-log-count">0</span></button>
      </div>
      <section id="sgo-attacks-view" role="tabpanel" aria-labelledby="sgo-attacks-tab" class="sgo-view" tabindex="0">
        <p class="sgo-hint">Vyber typ útoku. Klik na dostupný počet nastaví <strong>všetky jednotky</strong>, vždy podľa aktuálneho stavu.</p>
        <div id="sgo-plans"></div>
      </section>
      <section id="sgo-activity-view" role="tabpanel" aria-labelledby="sgo-activity-tab" class="sgo-view" tabindex="0" hidden>
        <div class="sgo-log-toolbar"><span>Zobrazuje sa max. 100; export až 500 udalostí</span><button type="button" id="sgo-export">Exportovať log</button></div>
        <div class="sgo-log" id="sgo-log" role="log" aria-live="polite"></div>
      </section>
      </section>
      <section id="sgo-population-feature" hidden></section>
      <section id="sgo-sectors-feature" hidden></section>
      <section id="sgo-war-feature" hidden>
        <div class="sgo-war-tabs" role="tablist" aria-label="Sekcie vojny">
          <button type="button" id="sgo-war-tab-defense" role="tab" aria-selected="true" aria-controls="sgo-war-defense-panel">Moja obrana</button>
          <button type="button" id="sgo-war-tab-intel" role="tab" aria-selected="false" aria-controls="sgo-war-intel-panel" tabindex="-1">Útočný prieskum</button>
        </div>
        <section id="sgo-war-defense-panel" role="tabpanel" aria-labelledby="sgo-war-tab-defense"></section>
        <section id="sgo-war-intel-panel" role="tabpanel" aria-labelledby="sgo-war-tab-intel" hidden></section>
      </section>
      <section id="sgo-parks-feature" hidden></section>
      <section id="sgo-rename-feature" hidden></section>
      <section id="sgo-missions-feature" hidden></section>
      <section id="sgo-mercenary-feature" aria-label="Sledovanie žoldákov" hidden></section>
      <footer class="sgo-footer"><span class="sgo-footer-dot" aria-hidden="true"></span><span id="sgo-latest">Všetko pod kontrolou. Čakám na nastavenie.</span></footer>
    </div>`;
  document.body.append(root);
  const $ = selector => root.querySelector(selector);
  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.id = "sgo-launcher";
  launcher.textContent = "SGO";
  launcher.setAttribute("aria-label", "Otvoriť StarGame pomocník");
  launcher.setAttribute("aria-expanded", "false");
  root.append(launcher);
  const touchLayout = matchMedia("(pointer: coarse), (max-width: 700px)");
  let mobileOpen = data.mobileOpen === true;
  function setMobileOpen(open) {
    mobileOpen = open;
    data.mobileOpen = open;
    persist();
    if (open) guardian?.render();
    root.classList.toggle("sgo-mobile-open", open);
    launcher.setAttribute("aria-expanded", String(open));
    if (open) $("#sgo-collapse").focus({ preventScroll: true });
    else if (root.dataset.mobile === "true") launcher.focus({ preventScroll: true });
  }
  function updateLayout() {
    const mobile = touchLayout.matches;
    root.dataset.mobile = String(mobile);
    root.classList.toggle("sgo-mobile-open", mobileOpen);
    launcher.setAttribute("aria-expanded", String(mobileOpen));
    $(".sgo-body").hidden = !mobile && data.panelCollapsed === true;
    const viewport = window.visualViewport;
    const scale = viewport?.scale || 1;
    const width = Math.min(480, (viewport?.width || innerWidth) * scale);
    root.style.setProperty("--sgo-mobile-width", `${width}px`);
    root.style.setProperty("--sgo-mobile-height", `${(viewport?.height || innerHeight) * scale}px`);
    root.style.setProperty("--sgo-mobile-scale", String(1 / scale));
    root.style.setProperty("--sgo-mobile-left", `${(viewport?.offsetLeft || 0) + (viewport?.width || innerWidth) - width / scale}px`);
    root.style.setProperty("--sgo-mobile-top", `${viewport?.offsetTop || 0}px`);
    $("#sgo-collapse-icon").textContent = mobile ? "×" : $(".sgo-body").hidden ? "+" : "−";
    $("#sgo-collapse").setAttribute("aria-label", mobile ? "Zavrieť panel" : $(".sgo-body").hidden ? "Rozbaliť panel" : "Zbaliť panel");
    $("#sgo-collapse").title = $("#sgo-collapse").getAttribute("aria-label");
    if (mobile) $(".sgo-body").hidden = false;
    $("#sgo-collapse").setAttribute("aria-expanded", String(mobile ? mobileOpen : !$(".sgo-body").hidden));
  }
  launcher.addEventListener("click", () => { setMobileOpen(true); updateLayout(); });
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && touchLayout.matches) { setMobileOpen(false); updateLayout(); }
  });
  touchLayout.addEventListener("change", updateLayout);
  window.addEventListener("resize", updateLayout);
  window.visualViewport?.addEventListener("resize", updateLayout);
  window.visualViewport?.addEventListener("scroll", updateLayout);
  updateLayout();
  function revealGame() {
    if (touchLayout.matches) { setMobileOpen(false); updateLayout(); }
  }
  let population;
  let parks;
  let sectors;
  let war;
  let intel;
  let guardian;
  let rename;
  let missions;
  let mercenaries;
  function showFeature(feature, save = true) {
    const selected = ["attacks", "population", "sectors", "war", "parks", "rename", "missions", "mercenaries"].includes(feature) ? feature : "home";
    root.dataset.feature = selected;
    $("#sgo-home").hidden = selected !== "home";
    $("#sgo-attacks-feature").hidden = selected !== "attacks";
    $("#sgo-population-feature").hidden = selected !== "population";
    $("#sgo-parks-feature").hidden = selected !== "parks";
    $("#sgo-sectors-feature").hidden = selected !== "sectors";
    $("#sgo-war-feature").hidden = selected !== "war";
    $("#sgo-rename-feature").hidden = selected !== "rename";
    $("#sgo-missions-feature").hidden = selected !== "missions";
    $("#sgo-mercenary-feature").hidden = selected !== "mercenaries";
    $("#sgo-back").hidden = selected === "home";
    $("#sgo-feature-name").textContent = { home: "Prehľad funkcií", attacks: "Útok na RR", population: "Ideálne zaľudnenie", sectors: "Naše sektory", war: "Vojna", parks: "Dostavby", rename: "Premenovanie planét", missions: "Misie", mercenaries: "Žoldáci" }[selected];
    if (selected === "home") guardian?.render();
    if (selected === "attacks") loadTargets();
    if (selected === "population") population?.refresh();
    if (selected === "sectors") sectors?.refresh();
    if (selected === "war") war?.syncRenames();
    if (selected === "rename") rename?.refresh();
    if (save) { data.feature = selected; persist(); }
  }
  function status(text, state = run?.active ? "running" : busy ? "loading" : "idle") {
    $("#sgo-status").textContent = text;
    root.dataset.state = state;
    $("#sgo-state").textContent = { running: "PREBIEHA MISIA", loading: "NAČÍTAVAM", idle: "PRIPRAVENÝ", waiting: "COOLDOWN", error: "VYŽADUJE POZORNOSŤ" }[state];
    if (run?.active) C.showProgress(root, "sgo-attacks-progress", {
      phase: "Séria útokov", completed: run.completed || 0, total: null,
      detail: `Potvrdených výsledkov: ${run.completed || 0}. ${text}`
    });
  }
  function showTab(tab, save = true) {
    for (const name of ["attacks", "activity"]) {
      const selected = name === tab;
      $(`#sgo-${name}-tab`).setAttribute("aria-selected", String(selected));
      $(`#sgo-${name}-tab`).tabIndex = selected ? 0 : -1;
      $(`#sgo-${name}-view`).hidden = !selected;
    }
    if (tab === "activity") $("#sgo-log").scrollTop = $("#sgo-log").scrollHeight;
    if (save) { data.uiTab = tab; persist(); }
  }
  function persist() {
    sessionStorage.setItem(RUN_KEY, JSON.stringify(run));
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      writeTimer = null;
      queueWrite();
    }, 100);
  }
  function queueWrite() {
    const snapshot = JSON.parse(JSON.stringify(data));
    writes = writes.then(() => storage.set(STORE_KEY, snapshot)).catch(error => {
      clearTimeout(timer);
      if (run) run.active = false;
      sessionStorage.setItem(RUN_KEY, JSON.stringify(run));
      status(`Chyba ukladania: ${error.message}. Zastavene.`, "error");
      console.error("SGO storage", error);
    });
    return writes;
  }
  async function flushWrites() {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
      queueWrite();
    }
    await writes;
  }
  function log(message, level = "info") {
    const entry = { time: Date.now(), level, message };
    data.logs.push(entry);
    if (data.logs.length > MAX_LOG_ENTRIES) data.logs.splice(0, data.logs.length - MAX_LOG_ENTRIES);
    const container = $("#sgo-log");
    const wasAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 30;
    container.append(createLogEntry(entry));
    while (container.childElementCount > MAX_VISIBLE_LOG_ENTRIES) container.firstElementChild.remove();
    updateLogSummary();
    if (!$("#sgo-activity-view").hidden && wasAtBottom) container.scrollTop = container.scrollHeight;
    persist();
  }
  function createLogEntry(entry) {
    const p = document.createElement("p");
    p.dataset.level = entry.level;
    const time = document.createElement("time");
    time.textContent = new Date(entry.time).toLocaleTimeString("sk-SK");
    const badge = document.createElement("span");
    badge.className = "sgo-log-badge";
    badge.textContent = { info: "INFO", warn: "POZOR", error: "CHYBA", success: "VÝSLEDOK" }[entry.level] || entry.level;
    const message = document.createElement("span");
    message.className = "sgo-log-message";
    message.textContent = entry.message;
    p.append(time, badge, message);
    return p;
  }
  function updateLogSummary() {
    $("#sgo-log-count").textContent = data.logs.length;
    $("#sgo-latest").textContent = data.logs.at(-1)?.message || "Žiadne udalosti. Najprv obnov dostupné útoky.";
    $("#sgo-latest").title = $("#sgo-latest").textContent;
  }
  function drawLog() {
    const container = $("#sgo-log");
    container.replaceChildren(...data.logs.slice(-MAX_VISIBLE_LOG_ENTRIES).map(createLogEntry));
    updateLogSummary();
    if (!$("#sgo-activity-view").hidden) container.scrollTop = container.scrollHeight;
  }
  function controls() {
    $("#sgo-target-select").disabled = busy || Boolean(run?.active);
    $("#sgo-load").disabled = busy || Boolean(run?.active);
    $("#sgo-start").disabled = busy || Boolean(run?.active) || !catalog.length;
    $("#sgo-stop").disabled = !run?.active && !busy;
    $("#sgo-selected-count").textContent = catalog.filter(entry => data.plans[entry.id]?.enabled).length;
    $("#sgo-plans").querySelectorAll("input,select,button").forEach(e => { e.disabled = busy || Boolean(run?.active); });
    $("#sgo-plans").querySelectorAll("fieldset[data-unavailable] input").forEach(e => {
      e.disabled = busy || Boolean(run?.active) || e.type !== "checkbox" || !e.checked;
    });
  }
  function stop(message, level = "info") {
    const active = Boolean(run?.active), wasBusy = busy;
    busy = false;
    operation++;
    clearTimeout(timer);
    clearTimeout(watchdog);
    if (run) { run.active = false; run.pending = null; }
    if (active || wasBusy) C.showProgress(root, "sgo-attacks-progress", {
      phase: active ? "Séria útokov" : "Načítanie útokov", completed: run?.completed || 0, total: null,
      detail: active ? `Potvrdených výsledkov: ${run.completed || 0}. ${message}` : message,
      state: level === "error" ? "error" : message.startsWith("Hotovo:") ? "done" : "stopped"
    });
    status(message, level === "error" ? "error" : "idle");
    log(message, level);
    controls();
  }
  function gameUrl(params) {
    const url = new URL("game.php", location.href);
    url.search = new URLSearchParams(params);
    return url.href;
  }
  async function getDocument(url, options = {}) {
    const response = await fetch(url, { ...options, credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    if (!["/www/game.php", "/game.php"].includes(new URL(response.url).pathname) || doc.querySelector('input[type="password"]:not(#sgo-addon *)')) {
      throw new Error("Prihlasenie vyprsalo. Prihlas sa do hry.");
    }
    const result = C.response(doc);
    if (result.kind === "stop") throw new Error(result.message);
    return doc;
  }
  function drawPlans() {
    $("#sgo-plans").replaceChildren();
    const displayed = [...catalog].sort((a, b) =>
      Number(Boolean(data.plans[b.id]?.enabled)) - Number(Boolean(data.plans[a.id]?.enabled)) ||
      Number(b.available) - Number(a.available));
    for (const entry of displayed) {
      const plan = data.plans[entry.id] ||= { enabled: false, units: {}, planet: "" };
      const fieldset = document.createElement("fieldset");
      fieldset.className = "sgo-attack";
      fieldset.dataset.selected = String(plan.enabled);
      if (!entry.available || entry.remaining === 0) fieldset.dataset.unavailable = "true";
      const legend = document.createElement("legend");
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = plan.enabled;
      toggle.setAttribute("aria-label", `Vybrat ${entry.label}`);
      const body = document.createElement("div");
      body.className = "sgo-attack-body";
      body.hidden = !plan.enabled;
      toggle.addEventListener("change", () => {
        plan.enabled = toggle.checked;
        fieldset.dataset.selected = String(plan.enabled);
        body.hidden = !plan.enabled;
        persist(); controls();
      });
      const title = document.createElement("label");
      title.className = "sgo-attack-title";
      title.append(toggle, entry.label);
      const count = document.createElement("span");
      count.className = "sgo-limit";
      count.textContent = `${entry.remaining ?? "—"} / ${entry.maximum ?? "—"}`;
      count.title = "Zostávajúce útoky / limit zo stránky";
      legend.append(title, count);
      fieldset.append(legend);
      if (!entry.available) {
        const note = document.createElement("div");
        note.className = "sgo-note";
        note.textContent = entry.status.kind === "cooldown" ? "Prebieha cooldown. Po uplynutí obnov údaje." : entry.reason.slice(0, 400);
        fieldset.append(note);
      } else {
        const preview = document.createElement("div");
        preview.className = "sgo-attack-preview";
        preview.textContent = entry.fields.map(f => `${f.label} ${f.available.toLocaleString("sk-SK")}`).join(" · ");
        fieldset.append(preview, body);
        for (const field of entry.fields) {
          const row = document.createElement("div");
          row.className = "sgo-quantity";
          const unitName = document.createElement("span");
          unitName.className = "sgo-unit-name";
          unitName.textContent = field.label;
          row.append(unitName);
          const input = document.createElement("input");
          input.type = "number"; input.min = "0"; input.max = String(field.available); input.step = "1";
          input.value = plan.units[field.name] === "all" ? String(field.available) : (plan.units[field.name] || "0");
          input.setAttribute("aria-label", `${entry.label}: ${field.label}`);
          const all = document.createElement("button");
          all.type = "button";
          const showAll = () => {
            all.textContent = `${field.available.toLocaleString("sk-SK")} ks${plan.units[field.name] === "all" ? " · MAX" : " · všetky"}`;
            all.setAttribute("aria-pressed", String(plan.units[field.name] === "all"));
          };
          all.title = "Pouzit vsetky jednotky; pocet sa obnovi pred kazdym utokom";
          showAll();
          all.addEventListener("click", () => { plan.units[field.name] = "all"; input.value = field.available; showAll(); persist(); });
          input.addEventListener("input", () => { plan.units[field.name] = input.value; showAll(); persist(); });
          row.append(input, all); body.append(row);
        }
        const label = document.createElement("label");
        label.className = "sgo-planet";
        label.textContent = "Cieľová planéta";
        const select = document.createElement("select");
        select.setAttribute("aria-label", `Planeta: ${entry.label}`);
        const first = document.createElement("option"); first.value = ""; first.textContent = "Prvá aktuálne dostupná";
        select.append(first);
        for (const planet of entry.planets) {
          const option = document.createElement("option");
          option.value = planet.value; option.textContent = planet.label; select.append(option);
        }
        select.value = plan.planet;
        select.addEventListener("change", () => { plan.planet = select.value; persist(); });
        label.append(select); body.append(label);
      }
      $("#sgo-plans").append(fieldset);
    }
    persist();
    controls();
  }
  function fillTargets(targets) {
    const select = $("#sgo-target-select");
    select.innerHTML = "";
    for (const t of targets) {
      const option = document.createElement("option");
      option.value = t.name;
      option.textContent = `${t.name} (${t.planets} pl. · sila ${t.power.toLocaleString("sk-SK")})`;
      select.append(option);
    }
    let current = data.target || C.TARGET;
    if (!targets.some(t => t.name === current)) {
      current = targets[0].name;
      data.target = current;
      persist();
    }
    select.value = current;
    return current;
  }
  let targetsLoading = false;
  async function loadTargets() {
    if (targetsLoading || busy || run?.active) return;
    targetsLoading = true;
    try {
      const targets = C.readRefugeeTargets(await getDocument(gameUrl({ page: "vesmir", jak: "98" })), C.TARGET);
      if (targets.length) fillTargets(targets);
    } catch (error) { console.warn("SGO: zoznam cielov sa nenacital", error); }
    finally { targetsLoading = false; }
  }
  async function discover() {
    if (busy || run?.active || parks?.isWorking || intel?.isWorking || missions?.isWorking || mercenaries?.isWorking) return;
    const ownOperation = ++operation;
    busy = true; controls(); status("Načítavam jednotky a limity zo stránky...");
    let completed = 0, total = null;
    const progress = (detail, state = "running") => C.showProgress(root, "sgo-attacks-progress",
      { phase: "Načítanie útokov", completed, total, detail, state });
    progress("Načítavam ciele a typy útokov.");
    try {
      log("Nacitavam Vesmir > Uprchlici. Ziadny utok sa pri nacitani neodosiela.");
      const refugees = await getDocument(gameUrl({ page: "vesmir", jak: "98" }));
      if (ownOperation !== operation) return;
      const targets = C.readRefugeeTargets(refugees, C.TARGET);
      if (!targets.length) throw new Error("V zozname Uprchlici sa nenasli ziadne vhodne ciele.");
      const currentTarget = fillTargets(targets);
      const target = [...refugees.querySelectorAll("a")].find(a => C.clean(a.textContent) === currentTarget);
      const row = target?.closest("tr");
      if (!row) throw new Error(`${currentTarget} sa v zozname Uprchlici nenasiel.`);
      const links = [...row.querySelectorAll("a[href]")].map(a => new URL(a.getAttribute("href"), location.href))
        .filter(u => u.searchParams.has("utok") && u.searchParams.get("cil") === currentTarget);
      if (!links.length) throw new Error(`Na riadku ${currentTarget} nie su odkazy na utoky.`);
      const firstDoc = await getDocument(links[0].href);
      if (ownOperation !== operation) return;
      const attackLinks = [...firstDoc.querySelectorAll("a.lowopacity[href]")];
      const definitions = attackLinks.map(a => ({
        id: new URL(a.getAttribute("href"), location.href).searchParams.get("utok"),
        label: C.clean(a.firstChild.textContent),
        url: new URL(a.getAttribute("href"), location.href).href
      })).filter(a => a.id && new URL(a.url).searchParams.get("cil") === currentTarget);
      if (!definitions.length) throw new Error("Nenasiel som typy utokov a ich limity.");
      total = definitions.length; progress("Overujem typy útokov.");
      const found = [];
      for (const definition of definitions) {
        if (ownOperation !== operation) return;
        const doc = definition.url === links[0].href ? firstDoc : await getDocument(definition.url);
        if (ownOperation !== operation) return;
        const entry = { ...C.attackPage(doc, definition.id, definition.url, currentTarget), label: definition.label };
        found.push(entry);
        completed++; progress(`Overený útok: ${entry.label}.`);
        log(`${entry.label}: ${entry.remaining ?? "?"}/${entry.maximum ?? "?"}; ${entry.available ? entry.fields.map(f => `${f.label}: ${f.available}`).join(", ") : entry.reason.slice(0, 300)}`);
      }
      catalog = found;
      data.catalog = found;
      drawPlans(); status("Údaje sú aktuálne. Vyber typy útokov a jednotky.", "idle");
      progress("Typy útokov načítané.", "done");
    } catch (error) { if (ownOperation === operation) { stop(`Nacitanie zlyhalo: ${error.message}`, "error"); progress(error.message, "error"); } }
    finally { if (ownOperation === operation || !run?.active) { busy = false; controls(); } }
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (delay === undefined) {
      delay = C.pacingDelay();
      status(`Prestávka medzi krokmi: ${(delay / 1000).toFixed(1)} s.`, "waiting");
      log(`Prestávka medzi krokmi ${(delay / 1000).toFixed(1)} s.`);
    }
    timer = setTimeout(() => { tick().catch(error => stop(error.message, "error")); }, delay);
  }
  function retire(id, message) {
    run.plans[id].enabled = false;
    run.pending = null;
    run.preparing = null;
    delete run.deadlines[id];
    catalog = catalog.map(entry => entry.id === id ? {
      ...entry, remaining: 0, available: false, reason: message,
      status: { kind: "exhausted", message }
    } : entry);
    data.catalog = catalog;
    drawPlans();
    log(`${run.labels[id]}: ${message} Preskakujem tento typ, pokračujem ostatnými vybranými útokmi.`, "warn");
    schedule();
  }
  function defer(id, result) {
    run.retries[id] = (run.retries[id] || 0) + 1;
    if (run.retries[id] > 5) throw new Error("Cooldown sa opakuje bez pokroku. Seria zastavena.");
    const delay = result.delay ?? Math.min(60000, 5000 * 2 ** (run.retries[id] - 1));
    run.deadlines[id] = Date.now() + delay;
    run.pending = null;
    log(`${run.labels[id]}: cooldown, dalsi pokus najskor o ${Math.ceil(delay / 1000)} s. ${result.message.slice(0, 700)}`, "warn");
    schedule();
  }
  async function tick() {
    if (!run?.active) return;
    const activeRun = run;
    const candidates = run.order.filter(id => run.plans[id].enabled);
    if (!candidates.length) return stop("Hotovo: žiadny z vybraných typov už nemá dostupné útoky.");
    const next = C.nextAttack(run.order, run.plans, run.deadlines, run.cursor, Date.now());
    if (!next) {
      const delay = Math.max(1000, Math.min(...candidates.map(id => run.deadlines[id])) - Date.now());
      status(`Ďalší útok najskôr o ${Math.ceil(delay / 1000)} s.`, "waiting");
      return schedule(delay);
    }
    run.cursor = next.cursor;
    const id = next.id;
    const targetName = run.target || data.target || C.TARGET;
    const url = gameUrl({ page: "jednotky", utok: id, cil: targetName });
    status(`Kontrola: ${run.labels[id]}`);
    const doc = await getDocument(url);
    if (run !== activeRun || !run.active) return;
    const entry = C.attackPage(doc, id, url, targetName);
    catalog = catalog.map(previous => previous.id === id ? { ...entry, label: previous.label } : previous);
    data.catalog = catalog;
    drawPlans();
    if (entry.remaining === null) throw new Error("Chyba citatelny limit utokov. Zastavene.");
    if (entry.remaining <= 0) {
      return retire(id, entry.status.kind === "exhausted" ? entry.status.message : "Limit útokov je vyčerpaný.");
    }
    if (entry.status.kind === "cooldown") return defer(id, entry.status);
    if (!entry.available) throw new Error(`${run.labels[id]}: formular nedostupny. ${entry.reason.slice(0, 700)}`);
    C.quantities(entry.fields, run.plans[id].units);
    run.preparing = id;
    log(`${run.labels[id]}: zostava ${entry.remaining}/${entry.maximum}. Otvaram aktualny formular.`);
    await flushWrites();
    if (run !== activeRun || !run.active) return;
    location.assign(url);
  }
  async function submitPrepared(id, waited = false) {
    const activeRun = run;
    if (!activeRun?.active) return;
    const url = location.href;
    const params = new URL(url).searchParams;
    const targetName = activeRun.target || data.target || C.TARGET;
    if (params.get("utok") !== id || params.get("cil") !== targetName) throw new Error("Otvorena ina stranka nez ocakavany formular. Zastavene.");
    const entry = C.attackPage(document, id, url, targetName);
    if (entry.remaining === null) throw new Error("Nie je mozne overit limit.");
    if (entry.remaining <= 0) return retire(id, entry.status.kind === "exhausted" ? entry.status.message : "Limit útokov je vyčerpaný.");
    if (entry.status.kind === "cooldown") { run.preparing = null; return defer(id, entry.status); }
    if (!entry.available) throw new Error(`Formular nedostupny: ${entry.reason.slice(0, 700)}`);
    if (!waited) {
      const delay = C.pacingDelay("submit");
      status(`Formulár pripravený. Odoslanie o ${(delay / 1000).toFixed(1)} s.`, "waiting");
      log(`${run.labels[id]}: prestávka pred odoslaním ${(delay / 1000).toFixed(1)} s.`);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (run === activeRun && run.active) submitPrepared(id, true).catch(error => stop(error.message, "error"));
      }, delay);
      return;
    }
    run.preparing = null;
    const values = C.quantities(entry.fields, run.plans[id].units);
    const form = document.querySelector("#formular");
    const planet = form.querySelector('[name="planeta2"]');
    if (!planet || !planet.options.length) throw new Error("Ciel nema dostupnu planetu.");
    const selected = run.plans[id].planet;
    if (selected && ![...planet.options].some(o => o.value === selected)) throw new Error("Vybrana planeta uz nie je dostupna. Zvol inu.");
    if (selected) planet.value = selected;
    for (const [name, value] of Object.entries(values)) {
      const input = form.elements.namedItem(name);
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const action = new URL(form.action, url);
    if (action.origin !== location.origin || action.searchParams.get("cil") !== targetName || action.searchParams.get("utok") !== id || form.method !== "post") {
      throw new Error("Formular ma neocakavany ciel alebo metodu.");
    }
    run.pending = { id, remaining: entry.remaining, sent: Date.now(), planet: planet.value };
    log(`Odosielam ${run.labels[id]} na ${planet.value}: ${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(", ")}. Limit ${entry.remaining}/${entry.maximum}.`);
    await flushWrites();
    if (run !== activeRun || !run.active) return;
    status("Odosielam nativny formular hry...");
    // Native submission preserves the site's tokens, validation and verification.
    form.requestSubmit(form.querySelector('[name="zautocit"]'));
    watchdog = setTimeout(() => {
      stop("Formular nepresiel na vysledok. Skontroluj rucne overenie alebo chybu hry; automat nic neopakuje.", "error");
    }, 15000);
  }
  async function resume() {
    controls();
    if (!run?.active) { status("Vyber útoky alebo obnov údaje zo stránky."); return; }
    status("Pokračujem v spustenej sérii...");
    if (run.pending) {
      const pending = run.pending;
      const result = C.response(document);
      if (result.kind === "exhausted") return retire(pending.id, result.message);
      if (result.kind === "cooldown") return defer(pending.id, result);
      if (result.kind !== "result") throw new Error(`Neznamy vysledok; utok neopakujem. ${result.message.slice(0, 1600)}`);
      const targetName = run.target || data.target || C.TARGET;
      if (!result.text.includes(targetName) || !result.message.includes(pending.planet)) throw new Error("Vysledok nezodpoveda cielu/planete. Utok neopakujem.");
      log(`${run.labels[pending.id]}: ${result.message}`, C.normalize(result.message).startsWith("vitezstvi") ? "success" : "warn");
      const unitSummary = document.querySelector("#datapl")?.parentElement;
      if (unitSummary) {
        const copy = unitSummary.cloneNode(true);
        copy.querySelectorAll("script,style").forEach(e => e.remove());
        log(`Bojovy report: ${C.clean(copy.textContent).slice(0, 4000)}`);
      }
      run.pending = null;
      run.completed = (run.completed || 0) + 1;
      run.retries[pending.id] = 0;
      run.deadlines[pending.id] = Date.now();
      persist();
    }
    if (run.preparing) return submitPrepared(run.preparing);
    schedule();
  }
  const initialTarget = data.target || C.TARGET;
  const initialOpt = document.createElement("option");
  initialOpt.value = initialTarget;
  initialOpt.textContent = initialTarget;
  $("#sgo-target-select").append(initialOpt);
  $("#sgo-target-select").value = initialTarget;
  $("#sgo-target-select").addEventListener("change", () => {
    if (busy || run?.active) return;
    data.target = $("#sgo-target-select").value;
    persist();
    discover();
  });
  $("#sgo-load").addEventListener("click", discover);
  $("#sgo-start").addEventListener("click", () => {
    try {
      if (parks?.isWorking || rename?.isWorking || war?.isWorking || intel?.isWorking || missions?.isWorking || mercenaries?.isWorking) throw new Error("Najprv dokonči prebiehajúcu operáciu.");
      const requested = catalog.filter(e => data.plans[e.id]?.enabled);
      if (!requested.length) throw new Error("Vyber aspon jeden typ utoku.");
      const depleted = requested.filter(e => e.remaining === 0 || e.status.kind === "exhausted");
      for (const entry of depleted) log(`${entry.label}: limit je vyčerpaný, tento typ pri spustení preskakujem.`, "warn");
      const selected = requested.filter(e => !depleted.includes(e));
      if (!selected.length) return stop("Hotovo: všetky vybrané typy majú vyčerpané limity.");
      for (const entry of selected) {
        if (!entry.available || entry.remaining === null || entry.remaining <= 0) throw new Error(`${entry.label}: nedostupny alebo vycerpany.`);
        C.quantities(entry.fields, data.plans[entry.id].units);
      }
      const targetName = data.target || C.TARGET;
      if (!confirm(`Spustit ${selected.map(e => e.label).join(", ")} na ${targetName}? Pocet utokov urcuju zostavajuce limity hry. Jednotky mozu byt stratene.`)) return;
      run = {
        active: true, completed: 0, target: targetName, plans: JSON.parse(JSON.stringify(data.plans)),
        order: selected.map(e => e.id), labels: Object.fromEntries(selected.map(e => [e.id, e.label])),
        cursor: 0, deadlines: {}, retries: {}, pending: null, preparing: null
      };
      log(`Seria spustena: ${selected.map(e => `${e.label} (${e.remaining}/${e.maximum})`).join(", ")}. Striedam vybrane typy; iny typ neodoslem.`);
      showTab("activity");
      showFeature("attacks");
      status("Seria spustena. Kontrolujem aktualne limity...");
      controls(); schedule();
    } catch (error) { stop(error.message, "error"); }
  });
  $("#sgo-stop").addEventListener("click", () => stop("Zastavene pouzivatelom. Uz odoslany utok nie je mozne vratit."));
  $("#sgo-collapse").addEventListener("click", () => {
    if (touchLayout.matches) { revealGame(); return; }
    data.panelCollapsed = !data.panelCollapsed;
    persist();
    updateLayout();
    if (!data.panelCollapsed) guardian.render();
  });
  for (const tab of ["attacks", "activity"]) {
    $(`#sgo-${tab}-tab`).addEventListener("click", () => showTab(tab));
    $(`#sgo-${tab}-tab`).addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "attacks" : event.key === "End" ? "activity" : tab === "attacks" ? "activity" : "attacks";
      showTab(next);
      $(`#sgo-${next}-tab`).focus();
    });
  }
  $("#sgo-back").addEventListener("click", () => showFeature("home"));
  $("#sgo-open-attacks").addEventListener("click", () => showFeature("attacks"));
  $("#sgo-open-population").addEventListener("click", () => showFeature("population"));
  population = globalThis.SGOPopulation.mount($("#sgo-population-feature"), { getDocument, log, canEdit: () => !run?.active && !busy && !parks?.isWorking && !rename?.isWorking && !war?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking, revealGame });
  $("#sgo-open-parks").addEventListener("click", () => showFeature("parks"));
  parks = globalThis.SGOParks.mount($("#sgo-parks-feature"), {
    getDocument, postDocument: (url, body, options) => getDocument(url, { ...options, method: "POST", body }),
    storage, log, canEdit: () => !run?.active && !busy && !rename?.isWorking && !war?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking, revealGame,
    navigate: async url => { await flushWrites(); location.assign(url); }
  });
  $("#sgo-open-sectors").addEventListener("click", () => showFeature("sectors"));
  $("#sgo-open-war").addEventListener("click", () => showFeature("war"));
  $("#sgo-open-rename").addEventListener("click", () => showFeature("rename"));
  $("#sgo-open-missions").addEventListener("click", () => showFeature("missions"));
  $("#sgo-open-mercenaries").addEventListener("click", () => showFeature("mercenaries"));
  missions = globalThis.SGOMissions.mount($("#sgo-missions-feature"), {
    getDocument, canEdit: () => !run?.active && !busy && !parks?.isWorking && !rename?.isWorking && !war?.isWorking && !intel?.isWorking && !mercenaries?.isWorking
  });
  guardian = globalThis.SGOGuardian.mount($("#sgo-guardian-feature"), {
    getDocument, log, storage, rankingContainer: $("#sgo-ranking"), canEdit: () => !run?.active && !busy && !parks?.isWorking && !rename?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking,
    revealGame, navigate: async url => { await flushWrites(); location.assign(url); }
  });
  sectors = globalThis.SGOSectors.mount($("#sgo-sectors-feature"), {
    getDocument, log, canEdit: () => !run?.active && !busy && !parks?.isWorking && !rename?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking, revealGame,
    navigate: async url => { await flushWrites(); location.assign(url); }
  });
  war = globalThis.SGOWar.mount($("#sgo-war-defense-panel"), {
    getDocument, postDocument: (url, body) => getDocument(url, { method: "POST", body }),
    storage, log, revealGame, canEdit: () => !run?.active && !busy && !population?.isWorking && !parks?.isWorking && !rename?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking,
    navigate: async url => { await flushWrites(); location.assign(url); }
  });
  rename = globalThis.SGORename.mount($("#sgo-rename-feature"), {
    getDocument, postDocument: (url, body) => getDocument(url, { method: "POST", body }),
    storage, log, canEdit: () => !run?.active && !busy && !parks?.isWorking && !war?.isWorking && !intel?.isWorking && !missions?.isWorking && !mercenaries?.isWorking,
    onRenamed: () => war.syncRenames()
  });
  intel = globalThis.SGOWarIntel.mount($("#sgo-war-intel-panel"), {
    getDocument, postDocument: (url, body) => getDocument(url, { method: "POST", body }),
    storage, log, canEdit: () => !run?.active && !busy && !parks?.isWorking && !rename?.isWorking && !war?.isWorking && !missions?.isWorking && !mercenaries?.isWorking,
    revealGame, navigate: async url => { await intel.flush(); await flushWrites(); location.assign(url); }
  });
  mercenaries = globalThis.SGOMercenaries.mount($("#sgo-mercenary-feature"), {
    getDocument, postDocument: (url, body) => getDocument(url, { method: "POST", body }),
    storage, log, canEdit: () => !run?.active && !busy && !population?.isWorking && !parks?.isWorking && !rename?.isWorking && !war?.isWorking && !intel?.isWorking && !missions?.isWorking
  });
  function showWarTab(selected, save = true) {
    for (const name of ["defense", "intel"]) {
      const active = name === selected;
      $(`#sgo-war-tab-${name}`).setAttribute("aria-selected", String(active));
      $(`#sgo-war-tab-${name}`).tabIndex = active ? 0 : -1;
      $(`#sgo-war-${name}-panel`).hidden = !active;
    }
    if (save) { data.warTab = selected; persist(); }
  }
  for (const name of ["defense", "intel"]) {
    const tab = $(`#sgo-war-tab-${name}`);
    tab.addEventListener("click", () => showWarTab(name));
    tab.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "defense" : event.key === "End" ? "intel" : name === "defense" ? "intel" : "defense";
      showWarTab(next);
      $(`#sgo-war-tab-${next}`).focus();
    });
  }
  showWarTab(data.warTab === "intel" ? "intel" : "defense", false);
  $("#sgo-export").addEventListener("click", () => {
    const blob = new Blob([data.logs.map(e => `${new Date(e.time).toISOString()} [${e.level}] ${e.message}`).join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "stargame-log.txt"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  drawLog();
  if (catalog.length) drawPlans();
  showTab(data.uiTab === "activity" ? "activity" : "attacks", false);
  showFeature(run?.active ? "attacks" : data.feature, false);
  sectors.resumeForumDraft();
  guardian.resumeCasinoBet();
  guardian.resumeNNWatch();
  resume().catch(error => stop(error.message, "error"));
})();
