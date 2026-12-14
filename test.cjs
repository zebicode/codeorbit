const test = require("node:test"),
  assert = require("node:assert/strict"),
  { scan, graph } = require("./engine"),
  fs = require("node:fs"),
  { JSDOM } = require("jsdom");
const analyze = (f) => graph(scan(new Map(Object.entries(f))));
test("JS and TS paths, comment exclusion, TSX, reexports and missing paths", () => {
  const g = analyze({
    "index.html": '<script src="a.ts"></script>',
    "a.ts":
      "// import './fake'\nexport * from './b'; import('./folder');require('./missing')",
    "b.tsx": "export const b=<span/>",
    "folder/index.ts": "import type {A} from '../a.js'",
  });
  assert.equal(g.edges.length, 4);
  assert.equal(g.warnings.length, 1);
  assert.equal(g.groups.length, 1);
  assert.equal(g.impact("b.tsx").size, 4);
});
test("Unity references and C# estimates", () => {
  const g = analyze({
    "A.cs": "class A { B b; }",
    "B.cs": "class B { /* A */ }",
    "A.cs.meta": "guid: " + "a".repeat(32),
    "P.prefab": "ref: {guid: " + "a".repeat(32) + "}",
  });
  assert.equal(g.edges.length, 2);
  assert.equal(g.groups.length, 0);
  assert.equal(g.impact("B.cs").size, 3);
});
test("cycle, isolated file and self dependency", () => {
  const g = analyze({
    "a.js": "import './b'",
    "b.js": "import './a'",
    "c.js": "",
    "d.js": "import './d'",
  });
  assert.equal(g.groups.length, 2);
  assert.equal(g.impact("c.js").size, 1);
});
test("standalone demo, impact, filters, back and bundled JS parser", async () => {
  const w = new JSDOM(fs.readFileSync("index.html", "utf8"), {
    runScripts: "dangerously",
  }).window;
  w.HTMLDialogElement.prototype.close = function () {};
  w.HTMLDialogElement.prototype.showModal = function () {};
  const id = (s) => w.document.getElementById(s),
    size = () => id("canvas").querySelectorAll(".node").length;
  assert.equal(size(), 15);
  id("impact").click();
  assert.equal(size(), 11);
  id("near").click();
  assert.equal(size(), 8);
  id("filter").value = "loop";
  id("filter").onchange();
  assert.equal(id("list").children.length, 2);
  id("list").firstChild.click();
  id("prev").click();
  assert.equal(id("detail").querySelector("h2").textContent, "EventBus.cs");
  const names = ["index.html", "cli.js", "scanner.js", "test.cjs"];
  const files = names.map((n) => ({
    name: n,
    webkitRelativePath: "project/" + n,
    size: 100,
    text: async () =>
        n === "index.html"
          ? '<script src="scanner.js"></script>'
          : n === "scanner.js"
            ? ""
            : 'require("./scanner")',
  }));
  await id("folder").onchange({ target: { files } });
  id("review").click();
  assert.equal(size(), 4);
  assert.match(id("stats").textContent, /3bağlantı/);
  assert.match(id("stats").textContent, /0uyarı/);
  const prior = {
    format: "codeorbit-1",
    project: "old",
    names: ["old.js"],
    edges: [],
  };
  await id("baseline").onchange({
    target: { files: [{ size: 99, text: async () => JSON.stringify(prior) }] },
  });
  assert.match(id("body").textContent, /Yeni bağlantılar · 3/);
  assert.match(id("body").textContent, /Çıkan dosyalar · 1/);
  w.close();
});
test("3D motion, pause, drag, 2D toggle and reduced motion", () => {
  for (const reduced of [false, true]) {
    let cb = null;
    const w = new JSDOM(fs.readFileSync("index.html", "utf8"), {
      runScripts: "dangerously",
      beforeParse(w) {
        Object.defineProperty(w.document,"hidden",{value:false});
        w.matchMedia = () => ({ matches: reduced });
        w.requestAnimationFrame = (f) => {
          cb = f;
          return 1;
        };
        w.cancelAnimationFrame = () => {
          cb = null;
        };
      },
    }).window;
    const id = (k) => w.document.getElementById(k),
      map = id("canvas");
    const pt = () =>
      map
        .querySelector('[aria-label="Gameplay/Player.cs"]')
        .getAttribute("transform");
    const initial = pt();
    assert.equal(!!cb, !reduced);
    if (reduced) id("spin").click();
    cb(1);
    cb(51);
    assert.notEqual(initial, pt());
    const changed = pt();
    map.onpointerdown({ clientX: 10, clientY: 10 });
    map.onpointermove({ clientX: 80, clientY: 100 });
    w.onpointerup();
    assert.notEqual(pt(), changed);
    assert.equal(cb, null);
    assert(!map.outerHTML.includes("NaN"));
    id("reset").click();
    assert.equal(initial, pt());
    id("space").click();
    assert.equal(id("space").textContent, "2D");
    assert.equal(map.querySelectorAll("ellipse").length, 2);
    id("space").click();
    assert.equal(pt(), initial);
    id("spin").click();
    assert.ok(cb);
    id("spin").click();
    assert.equal(cb, null);
    w.close();
  }
});
