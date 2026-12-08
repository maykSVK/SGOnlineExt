const { test } = require("node:test");
const assert = require("node:assert/strict");
const M = require("../mercenaries.js");

const address = "https://game.test/game.php?page=jednotky&akce=jednotky";
function taskDoc({ goal = "75 000", limit = "750", current = "0", total = goal } = {}) {
  const text = `Nakup ${goal} žoldáků s cenou pod ${limit} NAQ.`;
  const task = { textContent: `${text} ${current} / ${total}`, querySelectorAll: () => [{ textContent: text }, { textContent: `${current} / ${total}` }] };
  return { querySelectorAll: () => [task] };
}
function marketDoc({ price = 749, shown = price, count = 100, owned = 1000 } = {}) {
  const panel = {
    textContent: `Těžký žoldnéř Máme: ${owned} +${count} ks`,
    querySelector: () => ({ nextSibling: { textContent: String(shown) } }),
    querySelectorAll: () => [{ textContent: `+${count}`, getAttribute: () => `document.jednotky.zoldner.value = '${count}';` }]
  };
  const hidden = { name: "cenaZoldak", type: "hidden", value: String(price) };
  const unit = { name: "zoldner", type: "text", value: "0", closest: () => panel };
  const fields = [hidden, unit, { name: "sonda", type: "text", value: "123" }, { name: "kupj", type: "submit", value: "Vyzbrojit" }];
  const form = {
    method: "post", elements: fields, getAttribute: () => "",
    querySelectorAll: selector => selector.includes("cenaZoldak") ? [hidden] : [unit]
  };
  return { querySelectorAll: () => [form] };
}
test("reads only an unambiguous Battle Pass task and validates its progress", () => {
  assert.deepEqual(M.readTask(taskDoc({ current: "1 000" })), { goal: 75000, limit: 750, current: 1000 });
  assert.throws(() => M.readTask(taskDoc({ total: "50" })), /Neplatný/);
  assert.throws(() => M.readTask(taskDoc({ current: "75 001" })), /Neplatný/);
  assert.throws(() => M.readTask({ querySelectorAll: () => [] }), /jednu úlohu/);
});
test("validates displayed price and constructs a purchase without other units", () => {
  const market = M.readMarket(marketDoc(), address);
  assert.equal(market.price, 749);
  assert.equal(market.count, 100);
  assert.equal(market.owned, 1000);
  assert.equal(market.body.get("sonda"), "0");
  assert.equal(market.body.get("kupj"), "Vyzbrojit");
  assert.throws(() => M.readMarket(marketDoc({ shown: 750 }), address), /overiť/);
});

function container() {
  const nodes = new Map();
  const node = () => ({ dataset: {}, hidden: false, classList: { toggle() {} }, listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; }, removeAttribute() {} });
  return {
    ownerDocument: { getElementById: () => null, createElement: () => ({ append() {}, setAttribute() {}, addEventListener() {} }), body: { append() {} } },
    querySelector(selector) { if (!nodes.has(selector)) nodes.set(selector, node()); return nodes.get(selector); }
  };
}
async function exercise({ price = 749, failingPost = false, initialCurrent = 0, freshPrice = price, lastPrice = null,
  initialPending = null, verifyMismatch = false, changedTask = false, stopBeforePost = false, lockAvailable = true, persistent = true } = {}) {
  const original = {};
  for (const key of ["navigator", "location", "sessionStorage", "setTimeout", "clearTimeout"]) original[key] = Object.getOwnPropertyDescriptor(globalThis, key);
  const set = (key, value) => Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const data = new Map(), session = new Map(), ui = container();
  let posts = 0, purchased = false, marketReads = 0, taskReads = 0;
  const amount = Math.min(100, 150 - initialCurrent);
  if (lastPrice !== null) data.set("sgo-mercenary-last-purchase", { mayk: lastPrice });
  if (initialPending) data.set("sgo-mercenary-pending", initialPending);
  const storage = { persistent, get: async key => data.get(key) ?? null, set: async (key, value) => data.set(key, value) };
  set("location", { href: address });
  set("navigator", { locks: { request: async (_name, _options, fn) => fn(lockAvailable ? {} : null) } });
  set("sessionStorage", { setItem: (key, value) => session.set(key, value), getItem: key => session.get(key), removeItem: key => session.delete(key) });
  set("setTimeout", (fn, delay) => { queueMicrotask(() => { if (delay >= 10000 || stopBeforePost) stop(); fn(); }); return 1; });
  set("clearTimeout", () => {});
  const stop = () => ui.querySelector("#sgo-mercenary-stop").listeners.click();
  try {
    const app = M.mount(ui, {
      storage, canEdit: () => true,
      getDocument: async url => {
        const params = new URL(url).searchParams;
        if (params.get("akce") === "battle-pass") {
          const current = initialCurrent + (purchased ? amount : 0) + (changedTask && taskReads > 0 ? 1 : 0);
          taskReads++;
          return taskDoc({ goal: "150", total: "150", current: String(current) });
        }
        if (params.get("akce") === "jednotky") return marketDoc({ price: marketReads++ === 0 ? price : freshPrice, owned: 1000 + (purchased && !verifyMismatch ? amount : 0) });
        return { querySelector: () => ({ getAttribute: () => "?hledat=mayk" }) };
      },
      postDocument: async (_url, body) => {
        posts++;
        assert.equal(body.get("zoldner"), String(amount));
        if (failingPost) throw new Error("network");
        purchased = true;
      },
      log: message => { if (message.includes("potvrdený nákup")) stop(); }
    });
    await app.ready;
    await ui.querySelector("#sgo-mercenary-start").listeners.click();
    return { posts, data, status: ui.querySelector("#sgo-mercenary-status").textContent };
  } finally {
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}
test("purchases only below the limit and journals uncertain submissions", async () => {
  const equal = await exercise({ price: 750 });
  assert.equal(equal.posts, 0);
  const bought = await exercise();
  assert.equal(bought.posts, 1);
  assert.equal(bought.data.get("sgo-mercenary-pending"), null);
  assert.equal(bought.data.get("sgo-mercenary-last-purchase").mayk, 749);
  const remaining = await exercise({ initialCurrent: 145 });
  assert.equal(remaining.posts, 1);
  const changed = await exercise({ freshPrice: 750 });
  assert.equal(changed.posts, 0);
  const alreadyBought = await exercise({ lastPrice: 749 });
  assert.equal(alreadyBought.posts, 0);
  const failed = await exercise({ failingPost: true });
  assert.equal(failed.posts, 1);
  assert.equal(failed.data.get("sgo-mercenary-pending").amount, 100);
  assert.match(failed.status, /automaticky nezopakuje/);
  const mismatch = await exercise({ verifyMismatch: true });
  assert.equal(mismatch.posts, 1);
  assert.equal(mismatch.data.get("sgo-mercenary-pending").amount, 100);
  const restored = await exercise({ initialPending: { owner: "mayk" } });
  assert.equal(restored.posts, 0);
  const changedTask = await exercise({ changedTask: true });
  assert.equal(changedTask.posts, 0);
  const stopped = await exercise({ stopBeforePost: true });
  assert.equal(stopped.posts, 0);
  const locked = await exercise({ lockAvailable: false });
  assert.equal(locked.posts, 0);
  const temporary = await exercise({ persistent: false });
  assert.equal(temporary.posts, 0);
});
