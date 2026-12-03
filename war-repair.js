(function (root) {
  "use strict";
  const W = typeof module !== "undefined" && module.exports ? require("./war.js") : root.SGOWar;
  const P = typeof module !== "undefined" && module.exports ? require("./population.js") : root.SGOPopulation;
  const K = typeof module !== "undefined" && module.exports ? require("./parks.js") : root.SGOParks;
  const C = typeof module !== "undefined" && module.exports ? require("./core.js") : root.SGO;
  const PENDING = "sgo-war-repair-pending";

  function formPayload(form, url, submit, changes = {}) {
    if (!form || form.method.toLowerCase() !== "post") throw new Error("Chýba platný POST formulár.");
    const action = new URL(form.getAttribute("action") || url, url), expected = new URL(url);
    if (action.origin !== expected.origin || action.pathname !== expected.pathname || action.search !== expected.search) {
      throw new Error("Nerozpoznaný cieľ formulára; nič neodosielam.");
    }
    const body = new URLSearchParams();
    for (const field of form.elements) {
      if (!field.name || field.disabled || ["submit", "button", "reset", "file"].includes(field.type) ||
        (["checkbox", "radio"].includes(field.type) && !field.checked)) continue;
      body.append(field.name, field.value);
    }
    const button = form.elements.namedItem(submit);
    if (!button || button.disabled) throw new Error(`Chýba tlačidlo ${submit}.`);
    body.set(submit, button.value);
    for (const [key, value] of Object.entries(changes)) {
      if (!form.elements.namedItem(key)) throw new Error(`Vo formulári chýba ${key}.`);
      body.set(key, String(value));
    }
    return { action: action.href, body };
  }

  function buildingPayload(doc, url, planet, changes) {
    const form = [...doc.forms].find(f => f.querySelector('[name="mest"]') &&
      f.querySelector('[name="vyroben"]') && f.querySelector('[name="postavit"]'));
    if (!form) throw new Error("Nenašiel sa formulár stavby.");
    if (![...form.elements.namedItem("planeta").options].some(o =>
      o.value === planet.id && C.clean(o.textContent) === planet.name)) {
      throw new Error(`${planet.name}: vlastníctvo alebo názov sa zmenili.`);
    }
    for (const name of ["mest", "vyroben", "sdi", "bs", "parku", "laboratori", "kasaren"]) {
      const field = form.elements.namedItem(name);
      if (!field || (field.value.trim() && field.value.trim() !== "0")) {
        throw new Error("Stavebný formulár obsahuje rozpracované hodnoty.");
      }
    }
    const mode = form.elements.namedItem("verze");
    if (!mode || ![...mode.options].some(o => o.value === "0")) throw new Error("Chýba režim pristavovania.");
    return formPayload(form, url, "postavit", { planeta: planet.id, verze: "0", ...changes });
  }

  function cityTarget(doc, planet) {
    if (planet.maxCities !== null) {
      if (!Number.isSafeInteger(planet.maxCities) || planet.maxCities < planet.cities) {
        throw new Error(`${planet.name}: neplatné maximum miest.`);
      }
      return planet.maxCities;
    }
    const cell = doc.getElementById(`pln${planet.id}`)?.cells[2];
    if (cell?.querySelector("span.g") && /^\s*[\d\s\u00a0]+\s*$/.test(cell.textContent)) return planet.cities;
    throw new Error(`${planet.name}: maximum miest sa nedá overiť.`);
  }

  function ownOffers(doc) {
    const table = doc.querySelector("table.nez-offers-table");
    if (!table) throw new Error("Chýba tabuľka vlastných ponúk nezamestnaných.");
    let total = 0;
    for (const row of table.querySelectorAll("tr")) {
      if (!row.querySelector('input[name="nabidka"]')) continue;
      const amount = C.integer(row.cells[1]?.textContent);
      if (amount === null || amount < 0 || !Number.isSafeInteger(total + amount)) {
        throw new Error("Počet nezamestnaných v ponukách sa nedá overiť.");
      }
      total += amount;
    }
    return total;
  }

  async function tradeSnapshot(url, getDocument) {
    const pages = await P.loadTradePages(url, getDocument);
    const rooms = Object.assign({}, ...pages.map(P.readTrade));
    let room = 0;
    for (const planet of Object.values(rooms)) {
      if (!Number.isSafeInteger(room + planet.room)) throw new Error("Kapacita planét je príliš veľká.");
      room += planet.room;
    }
    return { doc: pages[0], offers: ownOffers(pages[0]), room };
  }

  async function run(queue, targets, deps) {
    const { getDocument, postDocument, storage, owner, log, check, pause, lock } = deps;
    const progress = deps.progress || (() => {});
    let currentProgress = { phase: "Príprava", completed: 0, total: queue.length, repaired: 0, detail: "Overujem stav hry." };
    const emit = update => {
      currentProgress = { ...currentProgress, ...update };
      progress({ ...currentProgress });
    };
    const base = deps.baseUrl;
    const url = params => { const result = new URL("game.php", base); result.search = new URLSearchParams(params); return result.href; };
    const buildingsUrl = url({ page: "planety" }), tradeUrl = url({ page: "obchod" }), renameUrl = url({ page: "planety", s: "sp" });
    let submitted = false;
    async function send(kind, details, payload, beforeSend = async () => {}) {
      check();
      if (submitted) {
        emit({ detail: `Prestávka pred odoslaním: ${details}` });
        await pause();
      }
      check();
      await beforeSend();
      await storage.set(PENDING, { kind, details, time: Date.now() });
      log(`Vojna · zaplátanie: odosielam ${details}.`);
      emit({ detail: `Odosielam: ${details}` });
      submitted = true;
      await postDocument(payload.action, payload.body);
      emit({ detail: `Overujem: ${details}` });
    }
    async function verified(details) {
      await storage.set(PENDING, null);
      log(`Vojna · zaplátanie: ${details} overené.`);
    }
    return lock(async () => {
      emit({ detail: "Overujem predchádzajúce akcie a vlastníctvo planét." });
      if (await storage.get(PENDING)) throw new Error("Predchádzajúca akcia zaplátania je neistá. Skontroluj hru a potvrď kontrolu.");
      if (await storage.get("sgo-dostavby-pending") || await storage.get("sgo-parks-pending")) {
        throw new Error("Predchádzajúca dostavba nie je overená; najprv ju skontroluj v Dostavbách.");
      }
      if (W.readOwner(await getDocument(url({ page: "prehled" }))) !== owner) throw new Error("Prihlásený hráč sa zmenil; obnov prehľad.");
      const initialDoc = await getDocument(buildingsUrl);
      const current = W.readPlanets(initialDoc, buildingsUrl, targets);
      const selected = queue.map(item => {
        const found = current.find(p => p.id === item.id && p.name === item.name);
        if (!found) throw new Error(`${item.name}: planéta už nemá pôvodný názov alebo ju nevlastníš.`);
        cityTarget(initialDoc, found);
        return found;
      }).filter(planet => {
        if (planet.cityDeficit > 0 || planet.sdiDeficit || planet.bsDeficit) return true;
        log(`Vojna · zaplátanie: ${planet.name} už nemá deficit; preskakujem.`);
        return false;
      });
      if (!selected.length) throw new Error("Vybrané planéty už nemajú zistenú dieru; obnov prehľad.");
      emit({ phase: "Premenovanie", completed: 0, total: selected.length, detail: "Pripravujem premenovanie." });
      let completed = 0;
      for (const planet of selected) {
        check();
        emit({ detail: `Pripravujem ${planet.name}.` });
        let history = W.readRenameHistory(await storage.get(W.RENAMES_KEY));
        if (history.some(record => record.owner === owner && record.planetId === planet.id && record.state === "pending")) {
          throw new Error(`${planet.name}: predchádzajúce premenovanie je neisté; obnov prehľad.`);
        }
        const doc = await getDocument(renameUrl);
        const names = [...W.renameForm(doc).elements.namedItem("planeta").options].map(option => C.clean(option.textContent));
        const newName = W.randomPlanetName(names);
        const body = W.renamePayload(doc, planet, newName);
        const form = W.renameForm(doc);
        const payload = formPayload(form, renameUrl, "prejmenovat", { planeta: planet.id, novy: newName });
        for (const [key, value] of body) payload.body.set(key, value);
        const record = { owner, planetId: planet.id, oldName: planet.name, newName,
          attackIds: deps.attackIds(planet.name), state: "pending", time: Date.now() };
        await send("rename", `${planet.name} → ${newName}`, payload, async () => {
          history.push(record);
          await storage.set(W.RENAMES_KEY, history);
        });
        const verifiedDoc = await getDocument(renameUrl);
        const option = [...W.renameForm(verifiedDoc).elements.namedItem("planeta").options].find(o => o.value === planet.id);
        if (C.clean(option?.textContent) !== newName) throw new Error(`${planet.name}: premenovanie sa nepodarilo overiť.`);
        record.state = "done";
        await storage.set(W.RENAMES_KEY, history);
        await verified(`${planet.name} → ${newName}`);
        planet.name = newName;
        await deps.renamed(planet.id, newName);
        emit({ completed: ++completed, detail: `${newName}: premenovanie overené.` });
      }
      completed = 0;
      emit({ phase: "Mestá", completed, detail: "Kontrolujem kapacitu miest." });
      for (const planet of selected) {
        check();
        emit({ detail: `Kontrolujem mestá: ${planet.name}.` });
        const doc = await getDocument(buildingsUrl);
        const fresh = W.readPlanets(doc, buildingsUrl, targets).find(p => p.id === planet.id && p.name === planet.name);
        if (!fresh) throw new Error(`${planet.name}: planéta sa nenašla.`);
        const max = cityTarget(doc, fresh), amount = max - fresh.cities;
        if (amount <= 0) {
          log(`Vojna · zaplátanie: ${planet.name} má mestá na maxime.`);
          emit({ completed: ++completed, detail: `${planet.name}: mestá sú na maxime.` });
          continue;
        }
        const payload = buildingPayload(doc, buildingsUrl, fresh, { mest: amount });
        await send("cities", `${planet.name}: +${amount} miest`, payload);
        const afterDoc = await getDocument(buildingsUrl);
        const after = W.readPlanets(afterDoc, buildingsUrl, targets).find(p => p.id === planet.id && p.name === planet.name);
        if (!after || after.cities !== max) throw new Error(`${planet.name}: stavba miest sa nepotvrdila.`);
        await verified(`${planet.name}: ${max} miest`);
        emit({ completed: ++completed, detail: `${planet.name}: mestá overené.` });
      }
      check();
      emit({ phase: "Obyvatelia", completed: 0, detail: "Kontrolujem ponuky a kapacitu všetkých planét." });
      const before = await tradeSnapshot(tradeUrl, getDocument);
      if (before.offers && before.room) {
        const form = [...before.doc.forms].find(f => f.elements.namedItem("naplnitMojeNabidky"));
        const payload = formPayload(form, tradeUrl, "naplnitMojeNabidky");
        await send("population", "hromadné doplnenie obyvateľov zo všetkých vlastných ponúk", payload);
        const after = await tradeSnapshot(tradeUrl, getDocument);
        const moved = before.offers - after.offers;
        if (moved <= 0 || moved > before.offers || before.room - after.room !== moved) {
          throw new Error("Hromadný presun obyvateľov sa nepodarilo jednoznačne overiť.");
        }
        await verified(`presun ${moved.toLocaleString("sk-SK")} obyvateľov`);
        if (after.offers && after.room) throw new Error("Hra ponechala voľné ponuky aj kapacity; skontroluj výsledok.");
      } else {
        log("Vojna · zaplátanie: žiadni dostupní obyvatelia v ponukách alebo žiadna voľná kapacita.");
      }
      completed = 0;
      emit({ phase: "Obrana", completed, detail: "Kontrolujem SDI a BS." });
      for (const planet of selected) {
        check();
        emit({ detail: `Kontrolujem obranu: ${planet.name}.` });
        const doc = await getDocument(buildingsUrl);
        const fresh = K.readPlanets(doc).find(p => p.id === planet.id && p.name === planet.name);
        if (!fresh) throw new Error(`${planet.name}: planéta sa nenašla.`);
        const config = K.settings({ sdi: { enabled: true, target: targets.sdi },
          bs: { enabled: true, target: targets.bs }, parks: { enabled: false, target: 0 } });
        const report = K.calculate(fresh, config);
        if (!report.matches) {
          log(`Vojna · zaplátanie: ${planet.name} už spĺňa obranu.`);
          progressDefense(`${planet.name}: obrana už spĺňa cieľ.`);
          continue;
        }
        const plan = K.construction(report);
        const payload = buildingPayload(doc, buildingsUrl, fresh, {
          vyroben: plan.demolish ? -plan.demolish : "", sdi: report.missing.sdi || "", bs: report.missing.bs || ""
        });
        await send("defense", `${planet.name}: +${report.missing.sdi} SDI, +${report.missing.bs} BS, −${plan.demolish} výroben`, payload);
        const after = K.readPlanets(await getDocument(buildingsUrl)).find(p => p.id === planet.id && p.name === planet.name);
        if (!after || ["sdi", "bs", "parks", "factories"].some(key => after[key] !== plan[key])) {
          throw new Error(`${planet.name}: stavba obrany sa nepotvrdila.`);
        }
        await verified(`${planet.name}: obrana`);
        progressDefense(`${planet.name}: obrana overená.`);
      }
      return selected;

      function progressDefense(detail) {
        completed++;
        emit({ completed, repaired: completed, detail });
      }
    });
  }

  const api = { PENDING, formPayload, buildingPayload, cityTarget, ownOffers, tradeSnapshot, run };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SGOWarRepair = api;
})(globalThis);
