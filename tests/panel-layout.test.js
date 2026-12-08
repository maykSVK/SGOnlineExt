const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../content.js"), "utf8");
const css = fs.readFileSync(require.resolve("../panel.css"), "utf8");
const layout = source.slice(source.indexOf("  const touchLayout ="), source.indexOf("  let population;"));
const collapse = source.slice(source.indexOf('  $("#sgo-collapse").addEventListener("click"'), source.indexOf('  for (const tab of ["attacks", "activity"])'));

test("the entire header is one native keyboard-accessible toggle button", () => {
  const header = source.slice(source.indexOf("root.innerHTML = `<header>"), source.indexOf("</header>"));
  assert.match(header, /<button type="button" id="sgo-collapse"/);
  assert.match(header, /aria-expanded="true"/);
  assert.ok(header.indexOf('class="sgo-brand"') > header.indexOf("<button"));
  assert.ok(header.indexOf("</button>") > header.indexOf("StarGame pomocník"));
});

test("mission controls stack above a separately scrollable log", () => {
  assert.match(css, /\[data-feature=missions\]:not\(\[data-mobile=true\]\):has\(\.sgo-body:not\(\[hidden\]\)\)\s*\{[^}]*width:\s*min\(380px,\s*calc\(100vw - 32px\)\)/);
  assert.match(css, /\.sgo-missions-workspace\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*55fr\)\s+minmax\(140px,\s*45fr\)/);
  assert.match(css, /\.sgo-missions-controls\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)[^}]*overflow:\s*auto/);
  assert.match(css, /\.sgo-missions-log\s*\{[^}]*overflow:\s*auto/);
});

test("mercenary watcher has its own persistent navigation section", () => {
  const home = source.slice(source.indexOf('<section id="sgo-home">'), source.indexOf('<section id="sgo-attacks-feature"'));
  assert.match(home, /id="sgo-open-mercenaries"/);
  assert.doesNotMatch(home, /id="sgo-mercenary-feature"/);
  assert.ok(source.includes('$("#sgo-open-mercenaries").addEventListener("click", () => showFeature("mercenaries"))'));
  const code = source.slice(source.indexOf("  function showFeature("), source.indexOf("  function status("));
  const elements = new Map(), data = {}, root = { dataset: {} };
  const $ = key => { if (!elements.has(key)) elements.set(key, {}); return elements.get(key); };
  const context = vm.createContext({ $, data, root, guardian: { render() {} }, persist() {} });
  vm.runInContext(code, context);
  vm.runInContext('showFeature("mercenaries")', context);
  assert.equal($("#sgo-home").hidden, true);
  assert.equal($("#sgo-mercenary-feature").hidden, false);
  assert.equal(data.feature, "mercenaries");
  $("#sgo-mercenary-feature").watchState = "running";
  vm.runInContext('showFeature("home")', context);
  assert.equal($("#sgo-mercenary-feature").hidden, true);
  assert.equal($("#sgo-mercenary-feature").watchState, "running");
  vm.runInContext('showFeature(data.feature = "mercenaries", false)', context);
  assert.equal($("#sgo-mercenary-feature").hidden, false);
});

function mount(data, mobile) {
  const elements = new Map();
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      hidden: false, attributes: {}, listeners: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      getAttribute(name) { return this.attributes[name]; },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      focus() {}
    });
    return elements.get(key);
  };
  const classes = new Set();
  const root = element("root");
  root.dataset = {};
  root.classList = { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } };
  root.style = { setProperty() {} };
  const media = { matches: mobile, addEventListener() {} };
  let saved;
  const context = vm.createContext({
    data: structuredClone(data), root, launcher: element("launcher"), $: element,
    matchMedia: () => media, innerWidth: mobile ? 390 : 1200, innerHeight: 800,
    window: { addEventListener() {} }, guardian: { render() {} },
    persist() { saved = structuredClone(context.data); }
  });
  vm.runInContext(layout + collapse, context);
  return {
    element, classes, media, root, context,
    saved: () => saved,
    click: () => element("#sgo-collapse").listeners.click(),
    resize(mobile) { media.matches = mobile; vm.runInContext("updateLayout()", context); }
  };
}

test("desktop collapse and reopen survive a new page without changing mobile preference", () => {
  const first = mount({}, false);
  assert.equal(first.element(".sgo-body").hidden, false);
  assert.equal(first.saved(), undefined, "restoring layout does not write settings");
  first.click();
  assert.equal(first.element(".sgo-body").hidden, true);
  assert.equal(first.element("#sgo-collapse").attributes["aria-expanded"], "false");
  const next = mount(first.saved(), false);
  assert.equal(next.element(".sgo-body").hidden, true);
  assert.equal(next.element("#sgo-collapse-icon").textContent, "+");
  next.resize(true);
  assert.equal(next.element(".sgo-body").hidden, false);
  assert.equal(next.classes.has("sgo-mobile-open"), false);
  next.resize(false);
  assert.equal(next.element(".sgo-body").hidden, true, "resize does not forget desktop collapse");
  next.click();
  assert.equal(mount(next.saved(), false).element(".sgo-body").hidden, false);
});

test("mobile open, close, Escape and native-form reveal persist across pages", () => {
  const first = mount({}, true);
  assert.equal(first.classes.has("sgo-mobile-open"), false, "mobile still defaults to closed");
  first.element("launcher").listeners.click();
  const next = mount(first.saved(), true);
  assert.equal(next.classes.has("sgo-mobile-open"), true);
  assert.equal(next.element("launcher").attributes["aria-expanded"], "true");
  next.click();
  assert.equal(mount(next.saved(), true).classes.has("sgo-mobile-open"), false);
  next.element("launcher").listeners.click();
  next.root.listeners.keydown({ key: "Escape" });
  assert.equal(mount(next.saved(), true).classes.has("sgo-mobile-open"), false);
  next.element("launcher").listeners.click();
  vm.runInContext("revealGame()", next.context);
  assert.equal(mount(next.saved(), true).classes.has("sgo-mobile-open"), false);
});

test("war tab selection is saved and restored on navigation", () => {
  const code = source.slice(source.indexOf("  function showWarTab("), source.indexOf('  $("#sgo-export").addEventListener'));
  const create = data => {
    const elements = new Map();
    const $ = key => {
      if (!elements.has(key)) elements.set(key, {
        attributes: {}, listeners: {}, setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(name, callback) { this.listeners[name] = callback; }, focus() {}
      });
      return elements.get(key);
    };
    const context = vm.createContext({ data, $, persist() {} });
    vm.runInContext(code, context);
    return { data, $ };
  };
  const first = create({});
  assert.equal(first.$("#sgo-war-intel-panel").hidden, true);
  first.$("#sgo-war-tab-intel").listeners.click();
  const second = create(structuredClone(first.data));
  assert.equal(second.$("#sgo-war-intel-panel").hidden, false);
  assert.equal(second.$("#sgo-war-tab-intel").attributes["aria-selected"], "true");
  assert.equal(second.$("#sgo-war-defense-panel").hidden, true);
});
