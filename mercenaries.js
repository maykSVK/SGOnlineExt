(function (root) {
  "use strict";
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.SGO;
  const W = typeof module !== "undefined" && module.exports ? require("./war.js") : root.SGOWar;
  const KEY = "sgo-mercenary-pending";
  const LAST = "sgo-mercenary-last-purchase";
  const WATCH = "sgo-mercenary-watch";

  function readTask(doc) {
    const tasks = [...doc.querySelectorAll(".vyzva")].filter(element =>
      /nakup\s+[\d\s]+\s+zoldaku\s+s\s+cenou\s+pod/i.test(C.normalize(C.clean(element.textContent))));
    if (tasks.length !== 1) throw new Error("Nenašiel som práve jednu úlohu Battle Passu na nákup žoldákov pod cenou.");
    const text = C.normalize(C.clean(tasks[0].textContent));
    const task = text.match(/nakup\s+([\d\s]+?)\s+zoldaku\s+s\s+cenou\s+pod\s+([\d\s]+?)\s+naq\b/);
    const progress = [...tasks[0].querySelectorAll("p")].map(p => C.clean(p.textContent))
      .map(value => value.match(/^([\d\s]+)\s*\/\s*([\d\s]+)$/)).filter(Boolean);
    if (!task || progress.length !== 1) throw new Error("Úlohu alebo postup Battle Passu sa nepodarilo overiť.");
    const goal = C.integer(task[1]), limit = C.integer(task[2]);
    const current = C.integer(progress[0][1]), total = C.integer(progress[0][2]);
    if (!goal || !limit || current === null || goal !== total || current > goal) {
      throw new Error("Neplatný cieľ, cena alebo postup Battle Passu.");
    }
    return { goal, limit, current };
  }

  function readMarket(doc, address) {
    const forms = [...doc.querySelectorAll('form[name="jednotky"]')];
    if (forms.length !== 1) throw new Error("Nenašiel som jednoznačný formulár jednotiek.");
    const form = forms[0], expected = new URL(address);
    const action = new URL(form.getAttribute("action") || address, address);
    if (form.method.toLowerCase() !== "post" || action.origin !== expected.origin ||
      action.pathname !== expected.pathname || action.search !== expected.search) {
      throw new Error("Nerozpoznaná adresa formulára jednotiek.");
    }
    const priceFields = form.querySelectorAll('[name="cenaZoldak"]');
    const fields = form.querySelectorAll('[name="zoldner"]');
    if (priceFields.length !== 1 || fields.length !== 1 || priceFields[0].type !== "hidden" ||
      fields[0].disabled || fields[0].type !== "text") throw new Error("Nerozpoznané polia žoldákov.");
    const panel = fields[0].closest(".sb");
    const price = C.integer(priceFields[0].value);
    const icon = panel?.querySelector('img[alt="Cena"]');
    const shownPrice = C.integer(icon?.nextSibling?.textContent || "");
    const stock = C.clean(panel?.textContent).match(/Máme:\s*([\d\s]+?)\s*\+/i);
    const available = panel?.querySelectorAll('abbr[title="Můžeme"]');
    const count = available?.length === 1 ? C.integer(C.clean(available[0].textContent).replace(/^\+/, "")) : null;
    const fill = available?.length === 1 && available[0].getAttribute("onclick")?.match(
      /^\s*document\.jednotky\.zoldner\.value\s*=\s*['"](\d+)['"]\s*;?\s*$/);
    const fillCount = fill ? C.integer(fill[1]) : null;
    const owned = stock ? C.integer(stock[1]) : null;
    if (!price || price !== shownPrice || count === null || count !== fillCount || owned === null) {
      throw new Error("Cenu alebo dostupný počet žoldákov sa nepodarilo overiť.");
    }
    const body = new URLSearchParams();
    const names = new Set();
    for (const element of form.elements) {
      if (!element.name || element.disabled) continue;
      if (names.has(element.name)) throw new Error("Formulár obsahuje duplicitné polia.");
      names.add(element.name);
      if (element.type === "hidden") body.append(element.name, element.value);
      else if (element.type === "text") body.append(element.name, "0");
      else if (element.type === "submit" && element.name === "kupj") body.append(element.name, element.value);
      else throw new Error("Formulár obsahuje nerozpoznané pole.");
    }
    if (!names.has("kupj")) throw new Error("Formulár nemá tlačidlo nákupu.");
    return { action: action.href, price, count, owned, body };
  }

  function showAlert(doc, count, price, remaining) {
    doc.getElementById("sgo-mercenary-alert")?.remove();
    const overlay = doc.createElement("div"), box = doc.createElement("div");
    overlay.id = "sgo-mercenary-alert";
    overlay.className = "sgo-nn-alert-overlay sgo-mercenary-alert";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-label", "Potvrdený nákup žoldákov");
    box.className = "sgo-nn-alert-box";
    for (const [tag, text] of [["strong", "ŽOLDÁCI NAKÚPENÍ"], ["span", `${count.toLocaleString("sk-SK")} za ${price} NAQ · zostáva ${remaining.toLocaleString("sk-SK")}`], ["small", "Klikni pre zatvorenie"]]) {
      const element = doc.createElement(tag); element.textContent = text; box.append(element);
    }
    overlay.append(box);
    overlay.addEventListener("click", () => overlay.remove());
    doc.body.append(overlay);
  }

  function mount(container, { getDocument, postDocument, storage, log, canEdit }) {
    container.innerHTML = `<section class="sgo-war-card"><strong>Žoldáci · Battle Pass</strong>
      <p class="sgo-note">Kontroluje cenu a pri splnení podmienky nakúpi zostávajúci počet. Sledovanie funguje len v otvorenej karte.</p>
      <p id="sgo-mercenary-status" role="status">Sledovanie je zastavené.</p>
      ${C.progressMarkup("sgo-mercenary-progress")}
      <button type="button" id="sgo-mercenary-start">Sledovať</button>
      <button type="button" id="sgo-mercenary-stop">Stop</button>
      <button type="button" id="sgo-mercenary-clear" hidden>Skontroloval som nákup</button></section>`;
    const $ = selector => container.querySelector(selector);
    const address = params => { const url = new URL("game.php", root.location.href); url.search = new URLSearchParams(params); return url.href; };
    const marketUrl = address({ page: "jednotky", akce: "jednotky" });
    const taskUrl = address({ page: "prehled", akce: "battle-pass" });
    const ownerUrl = address({ page: "prehled" });
    let running = false, working = false, timer = null, wake = null, pending = null, lastTask = null;
    const status = (text, error = false) => {
      $("#sgo-mercenary-status").textContent = text;
      $("#sgo-mercenary-status").classList.toggle("sgo-error", error);
    };
    const render = () => {
      $("#sgo-mercenary-start").disabled = running || Boolean(pending);
      $("#sgo-mercenary-stop").disabled = !running;
      $("#sgo-mercenary-clear").hidden = !pending;
    };
    const sleep = ms => new Promise(resolve => { wake = resolve; timer = root.setTimeout(() => { wake = null; resolve(); }, ms); });
    function stop() {
      running = false;
      root.sessionStorage.removeItem(WATCH);
      if (timer) root.clearTimeout(timer);
      if (wake) { const resolve = wake; wake = null; resolve(); }
      C.showProgress(container, "sgo-mercenary-progress", {
        phase: pending && working ? "Overovanie nákupu" : "Sledovanie zastavené",
        completed: lastTask?.current || 0, total: lastTask?.goal ?? null,
        detail: pending && working ? "Čakám na výsledok už odoslaného nákupu." : "Ďalší nákup sa neodošle.",
        state: pending && working ? "running" : "stopped"
      });
      render();
    }
    async function start() {
      if (running) return;
      if (!root.navigator?.locks) { status("Prehliadač nepodporuje bezpečný zámok medzi kartami.", true); return; }
      if (!storage.persistent) { status("Bez trvalého úložiska nie je automatický nákup bezpečný.", true); return; }
      running = true; render();
      try {
        await root.navigator.locks.request("sgo-mercenary-watch", { ifAvailable: true }, async lock => {
          if (!lock) throw new Error("Sledovanie žoldákov už beží v inej karte.");
          pending = await storage.get(KEY);
          if (pending) throw new Error("Predchádzajúci nákup je neistý. Skontroluj Battle Pass a jednotky.");
          const storedLast = await storage.get(LAST) ?? {};
          if (!storedLast || typeof storedLast !== "object" || Array.isArray(storedLast) ||
            Object.entries(storedLast).some(([name, price]) => !name || !Number.isSafeInteger(price) || price <= 0)) {
            throw new Error("Uložená cena posledného nákupu je neplatná.");
          }
          const last = Object.assign(Object.create(null), storedLast);
          root.sessionStorage.setItem(WATCH, "1");
          log("Žoldáci: sledovanie spustené.");
          let previousPrice = null, changed = false, boughtPrice = null, owner = "";
          while (running) {
            if (!canEdit()) { status("Čakám na dokončenie inej operácie."); await sleep(5000); continue; }
            working = true;
            try {
              const actual = W.readOwner(await getDocument(ownerUrl));
              if (owner && actual !== owner) throw new Error("Prihlásený hráč sa zmenil.");
              if (!owner) boughtPrice = last[actual] ?? null;
              owner = actual;
              const task = readTask(await getDocument(taskUrl));
              lastTask = task;
              if (task.current === task.goal) {
                stop(); status("Úloha Battle Passu je splnená.");
                C.showProgress(container, "sgo-mercenary-progress", { phase: "Úloha splnená", completed: task.goal, total: task.goal, state: "done" });
                break;
              }
              const market = readMarket(await getDocument(marketUrl), marketUrl);
              if (previousPrice !== market.price) log(`Žoldáci: cena ${market.price} NAQ, Battle Pass ${task.current}/${task.goal}, dostupných ${market.count}.`);
              if (previousPrice !== null && previousPrice !== market.price) { changed = true; boughtPrice = null; }
              if (previousPrice === null && boughtPrice !== null && boughtPrice !== market.price) boughtPrice = null;
              previousPrice = market.price;
              status(`Cena ${market.price} NAQ · Battle Pass ${task.current}/${task.goal} · dostupných ${market.count}.`);
              C.showProgress(container, "sgo-mercenary-progress", { phase: "Sledovanie žoldákov", completed: task.current, total: task.goal, detail: `Cena ${market.price} NAQ; cieľ pod ${task.limit} NAQ.` });
              if (market.price < task.limit && market.count > 0 && boughtPrice !== market.price) {
                await sleep(C.pacingDelay("submit"));
                if (!running) break;
                if (!canEdit()) throw new Error("Začala iná operácia; nákup nebol odoslaný.");
                if (W.readOwner(await getDocument(ownerUrl)) !== owner) throw new Error("Prihlásený hráč sa zmenil.");
                const freshTask = readTask(await getDocument(taskUrl));
                const fresh = readMarket(await getDocument(marketUrl), marketUrl);
                if (freshTask.goal !== task.goal || freshTask.limit !== task.limit || freshTask.current !== task.current ||
                  fresh.price !== market.price || fresh.price >= freshTask.limit) {
                  status("Cena alebo Battle Pass sa zmenili; nákup nebol odoslaný.");
                } else {
                  const amount = Math.min(fresh.count, freshTask.goal - freshTask.current);
                  if (amount > 0) {
                    if (!running || !canEdit()) throw new Error("Operácia bola zastavená; nákup nebol odoslaný.");
                    fresh.body.set("zoldner", String(amount));
                    pending = { owner, price: fresh.price, amount, current: freshTask.current, goal: freshTask.goal, owned: fresh.owned, time: Date.now() };
                    await storage.set(KEY, pending);
                    if (!running || !canEdit()) {
                      await storage.set(KEY, null); pending = null;
                      throw new Error("Operácia bola zastavená; nákup nebol odoslaný.");
                    }
                    log(`Žoldáci: odosielam nákup ${amount} za ${fresh.price} NAQ.`);
                    await postDocument(fresh.action, fresh.body);
                    await sleep(C.pacingDelay("between"));
                    const afterTask = readTask(await getDocument(taskUrl));
                    const afterMarket = readMarket(await getDocument(marketUrl), marketUrl);
                    if (W.readOwner(await getDocument(ownerUrl)) !== owner || afterTask.goal !== freshTask.goal ||
                      afterTask.limit !== freshTask.limit || afterTask.current - freshTask.current !== amount ||
                      afterMarket.owned - fresh.owned !== amount) {
                      throw new Error("Výsledok nákupu nie je jednoznačný; skontroluj Battle Pass a jednotky.");
                    }
                    last[owner] = fresh.price;
                    await storage.set(LAST, last);
                    await storage.set(KEY, null); pending = null; boughtPrice = fresh.price;
                    lastTask = afterTask;
                    log(`Žoldáci: potvrdený nákup ${amount} za ${fresh.price} NAQ.`);
                    status(`Nakúpených ${amount} žoldákov za ${fresh.price} NAQ.`);
                    if (afterTask.current < afterTask.goal) showAlert(container.ownerDocument, amount, fresh.price, afterTask.goal - afterTask.current);
                    else {
                      stop(); status("Úloha Battle Passu je splnená.");
                      C.showProgress(container, "sgo-mercenary-progress", { phase: "Úloha splnená", completed: afterTask.goal, total: afterTask.goal, state: "done" });
                    }
                  }
                }
              }
            } finally { working = false; render(); }
            if (running) await sleep(changed ? 55000 + Math.floor(Math.random() * 10001) : 10000 + Math.floor(Math.random() * 10001));
          }
        });
      } catch (error) {
        stop();
        C.showProgress(container, "sgo-mercenary-progress", { phase: "Sledovanie prerušené", completed: lastTask?.current || 0,
          total: lastTask?.goal ?? null, detail: error.message, state: "error" });
        status(`Sledovanie zastavené: ${error.message}${pending ? " Nákup sa automaticky nezopakuje." : ""}`, true);
        log(`Žoldáci: ${error.message}`, "error");
      } finally { working = false; render(); }
    }
    $("#sgo-mercenary-start").addEventListener("click", start);
    $("#sgo-mercenary-stop").addEventListener("click", () => {
      stop(); status(pending && working ? "Sledovanie zastavené; čakám na výsledok odoslaného nákupu." : "Sledovanie zastavené.");
      log("Žoldáci: sledovanie zastavené používateľom.");
    });
    $("#sgo-mercenary-clear").addEventListener("click", async () => {
      if (!pending || !root.confirm("Skontroloval si Battle Pass a jednotky? Po potvrdení môžeš sledovanie znova spustiť.")) return;
      try {
        await root.navigator.locks.request("sgo-mercenary-watch", { ifAvailable: true }, async lock => {
          if (!lock) throw new Error("Sledovanie beží v inej karte.");
          const saved = await storage.get(KEY);
          if (JSON.stringify(saved) !== JSON.stringify(pending)) throw new Error("Čakajúci nákup sa zmenil; skontroluj ho znova.");
          await storage.set(KEY, null); pending = null;
        });
        status("Kontrola nákupu bola potvrdená."); log("Žoldáci: používateľ potvrdil ručnú kontrolu nákupu.");
      } catch (error) { status(error.message, true); log(`Žoldáci: ${error.message}`, "error"); }
      render();
    });
    const ready = (async () => {
      try {
        pending = await storage.get(KEY);
        if (pending) status("Predchádzajúci nákup je neistý. Skontroluj Battle Pass a jednotky.", true);
        else if (root.sessionStorage.getItem(WATCH) === "1") start();
      } catch (error) { status(`Úložisko žoldákov: ${error.message}`, true); log(`Žoldáci: ${error.message}`, "error"); }
      render();
    })();
    render();
    return { ready, get isWorking() { return working; } };
  }
  const api = { readTask, readMarket, mount };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGOMercenaries = api;
})(globalThis);
