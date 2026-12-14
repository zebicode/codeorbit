const { graph, scan, supported } = require("./engine");
const $ = (k) => document.getElementById(k),
  base = (k) => k.split("/").pop(),
  dir = (k) => k.slice(0, -base(k).length) || "/",
  mk = (tag, text, host) => {
    const el = document.createElement(tag);
    el.textContent = text;
    host.append(el);
    return el;
  };
let g,
  current,
  ranked,
  paths,
  mode = "galaxy",
  past = [],
  run = 0,
  focusPath = [],
  flagged,
  limit = 100;
const active = "#acffda",
  incoming = "#88adff",
  outgoing = "#ffbf79",
  cycle = "#ff819a",
  quiet = "#7385a6";
function demo() {
  ++run;
  const f = new Map(),
    id = (i) => String(i).padStart(32, "0");
  function add(path, text, n) {
    f.set(path, text);
    if (n) f.set(path + ".meta", "guid: " + id(n));
  }
  function asset(path, ids, n) {
    add(
      path,
      ids
        .map((i) => "reference: {fileID: 11500000, guid: " + id(i) + "}")
        .join("\n"),
      n,
    );
  }
  asset("Scenes/Garden.unity", [1, 2, 3], 9);
  asset("Prefabs/Florist.prefab", [4], 1);
  asset("Prefabs/Counter.prefab", [5], 2);
  asset("Prefabs/Hud.prefab", [6], 3);
  const types = {
    Player: ["Inventory", "EventBus"],
    Shop: ["Orders", "Inventory", "EventBus"],
    HUD: ["EventBus", "Sound"],
    Inventory: ["Item", "EventBus"],
    Orders: ["Shop", "Item"],
    EventBus: ["Clock", "Log"],
    Sound: ["EventBus"],
    Clock: [],
    Log: [],
    Item: [],
    OldPanel: [],
  };
  Object.entries(types).forEach(([t, refs], i) =>
    add(
      (i < 5 ? "Gameplay/" : "Core/") + t + ".cs",
      "class " +
        t +
        " {\n" +
        refs.map((x) => "  " + x + " value" + x + ";").join("\n") +
        "\n}",
      i < 3 ? i + 4 : null,
    ),
  );
  load(f, "Moon Garden", true);
}
function load(files, name, demo = false) {
  const data = scan(files);
  if (!data.names.length) throw Error("Desteklenen kaynak bulunamadı.");
  if (data.edges.length > 100000)
    throw Error("100.000 bağlantı sınırı aşıldı. Daha küçük bir klasör seç.");
  g = graph(data);
  ranked = [...g.names].sort(
    (a, b) =>
      g.ins.get(b).length - g.ins.get(a).length ||
      g.outs.get(b).length - g.outs.get(a).length,
  );
  flagged = new Set(g.warnings.map((w) => w.file));
  current = ranked[0];
  past = [];
  mode = "galaxy";
  focusPath = [];
  $("title").textContent = name;
  $("source").textContent = demo ? "Örnek proje / Unity" : "Yerel proje";
  $("search").value = "";
  $("filter").value = "all";
  $("status").textContent = "";
  render();
}
function choose(k, keep = false) {
  if (!g.ins.has(k)) return;
  if (k !== current) {
    past.push(current);
    current = k;
  }
  if (!keep) focusPath = [];
  $("dialog").close();
  render();
}
function item(k, info, host, fn = () => choose(k)) {
  const el = mk("button", base(k), host);
  el.className = "item" + (current === k ? " active" : "");
  el.title = k;
  mk("span", info, el);
  el.onclick = fn;
  return el;
}
const alone = (k) => !g.ins.get(k).length && !g.outs.get(k).length;
function filtered(k) {
  switch ($("filter").value) {
    case "loop":
      return g.loops.has(k);
    case "alone":
      return alone(k);
    case "root":
      return !g.ins.get(k).length;
    case "affected":
      return paths.has(k) && k !== current;
    case "warning":
      return flagged.has(k);
    default:
      return true;
  }
}
function list() {
  const q = $("search").value.toLowerCase(),
    keys = ranked.filter((k) => filtered(k) && k.toLowerCase().includes(q)),
    l = $("list");
  l.replaceChildren();
  $("count").textContent = keys.length + " sonuç · gelen / giden";
  for (const k of keys.slice(0, limit)) {
    const el = item(
      k,
      dir(k) + " · " + g.ins.get(k).length + " / " + g.outs.get(k).length,
      l,
    );
    if (g.loops.has(k)) el.prepend("↻ ");
    if (flagged.has(k)) el.prepend("! ");
  }
  if (keys.length > limit)
    mk("button", "Daha fazla", l).onclick = () => {
      limit += 100;
      list();
    };
}
function showRoute(k) {
  focusPath = [k];
  while (paths.get(k)) {
    k = paths.get(k);
    focusPath.push(k);
  }
  mode = "impact";
  render();
}
function render() {
  paths = g.impact(current);
  $("prev").disabled = !past.length;
  const st = $("stats");
  st.replaceChildren();
  for (const [id, n, title] of [
    ["all", g.names.length, "dosya"],
    ["edges", g.edges.length, "bağlantı"],
    ["loop", g.groups.length, "döngü grubu"],
    ["alone", g.names.filter(alone).length, "bağlantısız"],
    ["warning", g.warnings.length, "uyarı"],
  ]) {
    const btn = mk("button", "", st);
    mk("b", n, btn);
    btn.append(title);
    btn.onclick = () => {
      if (id === "edges") return review();
      $("filter").value = id;
      $("search").value = "";
      limit = 100;
      list();
      if (id === "warning" || id === "loop") review();
    };
  }
  list();
  const d = $("detail");
  d.replaceChildren();
  mk("div", "SEÇİLİ DOSYA", d).className = "tag";
  mk("h2", base(current), d);
  mk("p", dir(current), d);
  const box = mk("div", "", d);
  box.className = "impact";
  mk("strong", paths.size - 1, box);
  box.append(" olası etki");
  mk(
    "p",
    g.ins.get(current).filter((k) => k !== current).length +
      " doğrudan · " +
      [...paths.keys()].filter(
        (k) => k !== current && !g.ins.get(current).includes(k),
      ).length +
      " dolaylı",
    box,
  );
  mk("button", "Etki alanını göster", box).onclick = () => setMode("impact");
  if (g.loops.has(current))
    mk(
      "p",
      "↻ Döngü grubu · " + g.loops.get(current).map(base).join(", "),
      d,
    ).className = "warn";
  for (const w of g.warnings.filter((w) => w.file === current).slice(0, 8))
    mk("p", w.reason, d).className = "warn";
  for (const [side, title] of [
    ["a", "Kullandıkları"],
    ["b", "Kullananlar"],
  ]) {
    const edges = g.edges.filter((e) => e[side] === current);
    mk("h3", title + " · " + edges.length, d);
    for (const e of edges.slice(0, 60)) {
      const k = side === "a" ? e.b : e.a;
      item(k, e.kind + " · " + base(e.a) + ":" + e.line, d);
    }
    if (edges.length > 60) mk("p", "İlk 60 bağlantı gösteriliyor.", d);
  }
  const indirect = [...paths.keys()].filter(
    (k) => k !== current && !g.ins.get(current).includes(k),
  );
  if (indirect.length) {
    mk("h3", "Dolaylı yollar · " + indirect.length, d);
    for (const k of indirect.slice(0, 60))
      item(k, "Yolu vurgula ↗", d, () => showRoute(k));
  }
  $("trail").textContent = focusPath.join(" → ");
  d.scrollTop = 0;
  for (const id of ["galaxy", "near", "impact"])
    $(id).className = mode === id ? "active" : "";
  draw();
}
function setMode(id) {
  mode = id;
  focusPath = [];
  render();
}
for (const id of ["galaxy", "near", "impact"])
  $(id).onclick = () => setMode(id);
$("prev").onclick = () => {
  if (past.length) {
    current = past.pop();
    focusPath = [];
    render();
  }
};
$("search").oninput = $("filter").onchange = () => {
  limit = 100;
  list();
};
const canvas = $("canvas"),
  ns = "http://www.w3.org/2000/svg";
function svg(tag, attrs, parent) {
  const e = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.append(e);
  return e;
}
let layer,
  z = 1,
  x = 0,
  y = 0,
  drag,
  skip = false,
  positions;
function transform() {
  layer.setAttribute(
    "transform",
    "translate(" + x + " " + y + ") scale(" + z + ")",
  );
}
function zoom(f, cx = canvas.clientWidth / 2, cy = canvas.clientHeight / 2) {
  const next = Math.min(5, Math.max(0.04, z * f));
  x = cx - ((cx - x) * next) / z;
  y = cy - ((cy - y) * next) / z;
  z = next;
  transform();
}
const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
let spatial = true,
  spinning = !reduced?.matches,
  azimuth = 0.22,
  tilt = -0.17;
let frame = 0,
  lastTime = 0,
  hoverKey = null,
  universe = null;
function motionControls() {
  $("space").textContent = spatial ? "3D" : "2D";
  $("space").setAttribute("aria-pressed", String(spatial));
  $("space").title = spatial ? "2D haritaya geç" : "3D haritaya geç";
  $("spin").hidden = !spatial;
  $("spin").textContent = spinning ? "Ⅱ Duraklat" : "▷ Döndür";
  $("spin").setAttribute("aria-pressed", String(spinning));
  $("hint").textContent = spatial
    ? "Sürükle · döndür   /   Shift + sürükle · kaydır"
    : "Sürükle · kaydır";
}
function schedule() {
  if (frame && window.cancelAnimationFrame) cancelAnimationFrame(frame);
  frame = lastTime = 0;
  function tick(t) {
    if (!spatial || !spinning) return;
    if (!lastTime || t - lastTime >= (positions.length > 85 ? 49 : 24)) {
      if (
        lastTime &&
        !drag &&
        !hoverKey &&
        !document.hidden &&
        !$("dialog").open
      ) {
        azimuth += Math.min(t - lastTime, 65) * 0.00016;
        project();
      }
      lastTime = t;
    }
    frame = requestAnimationFrame(tick);
  }
  if (spatial && spinning && window.requestAnimationFrame)
    frame = requestAnimationFrame(tick);
}
function spin(value) {
  spinning = value;
  motionControls();
  schedule();
}
reduced?.addEventListener?.("change", (e) => {
  if (e.matches) spin(false);
});
$("space").onclick = () => {
  spatial = !spatial;
  draw();
};
$("spin").onclick = () => spin(!spinning);
$("reset").onclick = () => {
  azimuth = 0.22;
  tilt = -0.17;
  fit();
  if (spatial) project();
};
function startSpace(display, ring) {
  const groups = [...layer.querySelectorAll("g.node")],
    links = [...layer.querySelectorAll(":scope > path")];
  const radius = 170 + Math.max(0, ring - 1) * 90;
  const lookup = new Map();
  const tracks = [];
  const points = positions.map(({ k }, i) => {
    const shell = Math.ceil((Math.sqrt(1 + 8 * (i / 7)) - 1) / 2 - 1e-8);
    const start = 1 + (7 * (shell - 1) * shell) / 2,
      count = Math.min(shell * 7, positions.length - start);
    const angle = i ? ((i - start) * 2 * Math.PI) / count + 0.61 * shell : 0;
    const r = i ? 170 + (shell - 1) * 90 : 0;
    const slope = shell % 2 === 1 ? 0.57 : -0.96;
    if (i === start) {
      const path = svg(
        "path",
        {
          fill: "none",
          stroke: "#5e779b",
          "stroke-dasharray": "2 7",
          opacity: 0.45,
        },
        layer,
      );
      layer.prepend(path);
      tracks.push({ r, slope, path });
    }
    const group = groups[i],
      label = group.querySelector("text");
    const point = { k, group, label, angle, r, slope };
    lookup.set(k, point);
    group.onpointerenter = (e) => {
      if (e.pointerType !== "touch" && !drag) {
        hoverKey = k;
        project();
      }
    };
    group.onpointerleave = () => {
      if (hoverKey === k) {
        hoverKey = null;
        project();
      }
    };
    group.onfocus = () => {
      hoverKey = k;
      project();
    };
    group.onblur = () => {
      hoverKey = null;
      project();
    };
    return point;
  });
  universe = {
    points,
    tracks,
    radius,
    links: display.map((e, i) => ({
      el: links[i],
      a: lookup.get(e.a),
      b: lookup.get(e.b),
      baseOpacity: Number(links[i].getAttribute("opacity")),
    })),
  };
  project();
}
function project() {
  if (!spatial || !universe) return;
  const { points, tracks, radius, links } = universe,
    ca = Math.cos(azimuth),
    sa = Math.sin(azimuth),
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    cam = radius * 3.75;
  function xyz(r, t, slope) {
    const a = r * Math.cos(t),
      b = r * Math.sin(t) * Math.sin(slope),
      c = r * Math.sin(t) * Math.cos(slope);
    const xx = a * ca + c * sa,
      zz = c * ca - a * sa,
      depth = b * st + zz * ct,
      scale = cam / (cam - depth);
    return { x: xx * scale, y: (b * ct - zz * st) * scale, depth, scale };
  }
  for (const track of tracks) {
    const arr = [];
    for (let i = 0; i < 80; i++) {
      const p = xyz(track.r, (i * Math.PI) / 40, track.slope);
      arr.push(p.x.toFixed(1) + "," + p.y.toFixed(1));
    }
    track.path.setAttribute("d", "M" + arr.join(" L") + " Z");
  }
  for (const p of points) {
    Object.assign(p, xyz(p.r, p.angle, p.slope));
    const hot = p.k === hoverKey || p.k === current;
    p.group.setAttribute(
      "transform",
      "translate(" + p.x + " " + p.y + ") scale(" + p.scale + ")",
    );
    p.group.setAttribute(
      "opacity",
      hot ? 1 : Math.min(1, 0.84 + (p.depth / radius) * 0.4),
    );
    p.weight = hot ? (p.k === hoverKey ? 4 : 3) : p.depth / radius;
  }
  for (const { el, a, b, baseOpacity } of links) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1;
    const gap = (b.k === current ? 22 : 14) * b.scale;
    const emphasis = hoverKey && (a.k === hoverKey || b.k === hoverKey);
    el.setAttribute(
      "opacity",
      a !== b && len < gap + 8
        ? 0
        : emphasis
          ? 1
          : hoverKey
            ? 0.14
            : baseOpacity,
    );
    const bend = Math.min(18, len * 0.13);
    el.setAttribute(
      "d",
      a === b
        ? "M" + a.x + " " + (a.y - 9) + " c45 -40 45 40 9 15"
        : "M" +
            a.x +
            "," +
            a.y +
            " Q" +
            ((a.x + b.x) / 2 - (dy / len) * bend) +
            "," +
            ((a.y + b.y) / 2 + (dx / len) * bend) +
            " " +
            (b.x - (dx / len) * gap) +
            "," +
            (b.y - (dy / len) * gap),
    );
  }
  const occupied = [];
  const order = [...points].sort((a, b) => b.weight - a.weight);
  for (const p of order) {
    const half = (p.label.textContent.length * 3.7 + 5) * p.scale;
    const cy = p.y + Number(p.label.getAttribute("y")) * p.scale;
    const hide =
      p.weight < 3 &&
      (occupied.some(
        (b) => Math.abs(b.x - p.x) < b.half + half && Math.abs(b.cy - cy) < 18,
      ) ||
        points.some(
          (b) =>
            b !== p &&
            Math.abs(b.x - p.x) < half + 6 &&
            Math.abs(b.y - cy) < 13,
        ));
    p.label.setAttribute("visibility", hide ? "hidden" : "visible");
    if (!hide) occupied.push({ x: p.x, cy, half });
  }
  let next = null;
  for (const p of order) {
    if (p.group.nextSibling !== next && !p.group.matches(":focus"))
      layer.insertBefore(p.group, next);
    next = p.group;
  }
}

function fit() {
  const w = canvas.clientWidth || 760,
    h = canvas.clientHeight || 640;
  const rx = Math.max(...positions.map((p) => Math.abs(p.x))) + 91,
    ry = Math.max(...positions.map((p) => Math.abs(p.y))) + 51;
  z = Math.min(1.35, (w - 20) / (2 * rx), (h - 145) / (2 * ry));
  if (spatial && universe)
    z = Math.min(
      1.45,
      (w - 12) / (2 * (universe.radius * 1.05 + 80)),
      (h - 150) / (2 * (universe.radius * 1.04 + 38)),
    );
  x = w / 2;
  y = h / 2;
  transform();
}
function draw() {
  hoverKey = null;
  universe = null;
  motionControls();
  const ins = g.ins.get(current),
    outs = g.outs.get(current),
    selected = new Set([current, ...focusPath, ...ins, ...outs]);
  const pool =
    mode === "near"
      ? [...selected]
      : mode === "impact"
        ? [...paths.keys()]
        : [...new Set([...selected, ...ranked])];
  const keys = pool.slice(0, 180),
    nodes = new Set(keys);
  const category = (k) =>
    k === current
      ? active
      : g.loops.has(k)
        ? cycle
        : outs.includes(k)
          ? outgoing
          : paths.has(k)
            ? incoming
            : quiet;
  positions = [{ k: current, x: 0, y: 0 }];
  const rest = keys
    .filter((k) => k !== current)
    .sort(
      (a, b) =>
        Number(!selected.has(a)) - Number(!selected.has(b)) ||
        dir(a).localeCompare(dir(b)),
    );
  let ring = 0;
  while (rest.length) {
    ring++;
    const arr = rest.splice(0, ring * 7),
      rx = ring * 174,
      ry = ring * 128;
    arr.forEach((k, i) => {
      const t =
        (2 * Math.PI * i) / arr.length - Math.PI / 2 + (ring % 2 ? 0 : 0.24);
      positions.push({ k, x: rx * Math.cos(t), y: ry * Math.sin(t) });
    });
  }
  const coords = new Map(positions.map((p) => [p.k, p]));
  canvas.replaceChildren();
  const defs = svg("defs", {}, canvas);
  for (const color of [active, incoming, outgoing, quiet, cycle]) {
    const m = svg(
      "marker",
      {
        id: "m" + color.slice(1),
        markerWidth: 7,
        markerHeight: 7,
        refX: 6,
        refY: 3.5,
        orient: "auto",
        markerUnits: "userSpaceOnUse",
      },
      defs,
    );
    svg("path", { d: "M0 0 L7 3.5 L0 7 Z", fill: color }, m);
  }
  layer = svg("g", {}, canvas);
  if (!spatial)
    for (let i = 1; i <= ring; i++)
      svg(
        "ellipse",
        {
          rx: i * 174,
          ry: i * 128,
          fill: "none",
          stroke: "#364561",
          "stroke-dasharray": "2 6",
        },
        layer,
      );
  const edges = g.edges.filter(
    (e) =>
      nodes.has(e.a) &&
      nodes.has(e.b) &&
      (mode !== "near" || e.a === current || e.b === current),
  );
  const pathSet = new Set(
    focusPath.slice(1).map((k, i) => focusPath[i] + "\0" + k),
  );
  const priority = (e) =>
    pathSet.has(e.a + "\0" + e.b)
      ? 3
      : e.a === current || e.b === current
        ? 2
        : g.loops.has(e.a) && g.loops.get(e.a) === g.loops.get(e.b)
          ? 1
          : 0;
  const display = edges
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, 900)
    .reverse();
  for (const e of display) {
    const a = coords.get(e.a),
      b = coords.get(e.b),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len;
    const p = priority(e),
      color =
        p === 3
          ? active
          : p === 1
            ? cycle
            : p === 2
              ? e.a === current
                ? outgoing
                : incoming
              : quiet;
    const gap = e.b === current ? 21 : 13;
    const d =
      a === b
        ? "M" + a.x + " " + (a.y - 9) + " c45 -40 45 40 9 15"
        : "M" +
          a.x +
          " " +
          a.y +
          " Q" +
          ((a.x + b.x) / 2 - uy * 18) +
          " " +
          ((a.y + b.y) / 2 + ux * 18) +
          " " +
          (b.x - ux * gap) +
          " " +
          (b.y - uy * gap);
    const l = svg(
      "path",
      {
        d,
        stroke: color,
        fill: "none",
        "stroke-width": p === 3 ? 3 : p ? 1.6 : 1,
        opacity: p ? 0.9 : 0.46,
        "marker-end": "url(#m" + color.slice(1) + ")",
      },
      layer,
    );
    if (e.kind.startsWith("C#")) l.setAttribute("stroke-dasharray", "5 4");
  }
  for (const { k, x, y } of positions) {
    const group = svg(
      "g",
      {
        transform: "translate(" + x + " " + y + ")",
        class: "node",
        role: "button",
        tabindex: 0,
        "aria-label": k,
      },
      layer,
    );
    svg("title", {}, group).textContent = k;
    const color = category(k),
      r =
        k === current
          ? 13
          : Math.min(10, 5 + Math.sqrt(g.ins.get(k).length) * 2);
    svg(
      "circle",
      { r: r + 7, fill: color, opacity: 0.13, stroke: color },
      group,
    );
    svg(
      "circle",
      { r, fill: color, class: "core", stroke: "#0b111c", "stroke-width": 2 },
      group,
    );
    const label = svg("text", { y: r + 21, "text-anchor": "middle" }, group);
    label.textContent =
      base(k).length > 20
        ? base(k).slice(0, 12) + "…" + base(k).slice(-6)
        : base(k);
    group.onclick = () => {
      if (!skip) choose(k);
    };
    group.onkeydown = (e) => {
      if (e.key === "Enter") choose(k);
    };
  }
  $("note").textContent =
    keys.length +
    " / " +
    pool.length +
    " dosya · " +
    display.length +
    " bağlantı" +
    (keys.length < pool.length || display.length < edges.length
      ? " · sınırlı görünüm"
      : "");
  const l = $("legend");
  l.replaceChildren();
  for (const [c, t] of [
    [active, "Seçili"],
    [incoming, "Etkilenen"],
    [outgoing, "Kullanılan"],
    [cycle, "Döngü"],
  ]) {
    const dot = mk("i", "", l);
    dot.className = "dot";
    dot.style.background = c;
    l.append(t + "  ");
  }
  if (spatial) startSpace(display, ring);
  fit();
  schedule();
}
canvas.onwheel = (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  zoom(
    Math.exp(-e.deltaY * 0.0015),
    e.clientX - rect.left,
    e.clientY - rect.top,
  );
};
canvas.onpointerdown = (e) => {
  skip = false;
  drag = {
    x,
    y,
    a: e.clientX,
    b: e.clientY,
    azimuth,
    tilt,
    rotate: spatial && !e.shiftKey,
  };
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.a,
    dy = e.clientY - drag.b;
  if (Math.hypot(dx, dy) > 4) {
    skip = true;
    if (
      canvas.setPointerCapture &&
      e.pointerId != null &&
      canvas.hasPointerCapture(e.pointerId) === false
    )
      canvas.setPointerCapture(e.pointerId);
    if (drag.rotate) {
      if (spinning) spin(false);
      hoverKey = null;
      azimuth = drag.azimuth + dx * 0.008;
      tilt = drag.tilt - dy * 0.008;
      project();
      return;
    }
    x = drag.x + dx;
    y = drag.y + dy;
    transform();
  }
};
window.onpointerup = window.onpointercancel = () => (drag = null);
$("plus").onclick = () => zoom(1.25);
$("minus").onclick = () => zoom(0.8);
$("fit").onclick = fit;
window.onresize = fit;
function dialog(title, content) {
  $("caption").textContent = title;
  $("body").replaceChildren();
  mk("p", content, $("body"));
  $("dialog").showModal();
  $("dialog").scrollTop = 0;
}
$("close").onclick = () => $("dialog").close();
function review() {
  dialog(
    "Mimari özeti",
    g.names.length +
      " dosya · " +
      g.edges.length +
      " benzersiz yönlü bağlantı.\n" +
      g.names.filter(alone).length +
      " bağlantısız dosya var. Başlangıç noktaları, dinamik yüklenen sınıflar ve editör araçları da bağlantısız görünebilir. Silmeden önce doğrula.",
  );
  const h = $("body");
  mk("h3", "En çok kullanılanlar", h);
  for (const k of ranked.filter((k) => g.ins.get(k).length).slice(0, 6))
    item(
      k,
      g.ins.get(k).length +
        " doğrudan · " +
        (g.impact(k).size - 1) +
        " toplam etki",
      h,
    );
  mk("h3", "Döngü grupları · " + g.groups.length, h);
  for (const group of g.groups.slice(0, 50))
    item(group[0], group.slice(0, 20).join(" · "), h, () => {
      choose(group[0]);
      setMode("impact");
    });
  mk("h3", "Tarama uyarıları · " + g.warnings.length, h);
  for (const w of g.warnings.slice(0, 60)) item(w.file, w.reason, h);
  mk(
    "p",
    "Özet en fazla 50 grup ve 60 uyarı içerir. Tüm kayıtları JSON olarak indirebilirsin.",
    h,
  );
}
$("review").onclick = review;
$("help").onclick = () =>
  dialog(
    "Haritayı oku",
    `Proje aç ile bir kaynak klasörü seç. Unity için Assets klasörünü .meta dosyalarıyla birlikte seçmen yeterli. Tarama yereldir ve seçtiğin projeyi çalıştırmaz.

Bir düğmeyi seçerek merkeze getir. 3D görünümde sürükleyerek döndür. Elle dönüş otomatik hareketi durdurur. Shift ile sürükleyerek kaydır. Tekerlekle yakınlaştır. 3D düğmesiyle 2D görünüme geç. Bir düğümün üzerinde bekleyerek hareketi geçici olarak durdur. Derinlik yalnızca görselleştirme içindir. Sol filtreler dosya listesini süzer. Galaksi proje genelini, Komşular yalnızca doğrudan bağlantıları, Etki alanı ise seçili dosyayı kullananları gösterir. Dolaylı yollar listesinden bir zinciri vurgula.

A → B, A dosyasının B kullandığı anlamına gelir. Düğüm çapı doğrudan kullanan sayısına göre büyür. Pembe, bir döngü grubunu gösterir. Seçili dosya yeşildir. Kesik oklar tahmini C# eşleşmeleridir.

JS, JSX, TS ve TSX dosyalarında Babel ile sabit yerel import, export ve require yolları aranır. HTML için dış script yolları okunur. Paket adları, alias ayarları, değişken yollar ve HTML içindeki kod çözümlenmez.

Unity metin dosyalarında taranan kaynakların GUID referansları eşleştirilir. Görsel, ses ve ikili varlıklar kapsam dışıdır. C# analizi sınıf ve tür adlarını eşleştirir, namespace veya çalışma zamanı davranışını çözmez. Bulgular olası etkileri gösterir.

Klasör sınırı 2.500 kaynak ve .meta dosyası, toplam 25 MB. Haritada en fazla 180 dosya ve 900 ok gösterilir. Analiz ve JSON tüm taramayı kapsar.

JSON indir ile anlık görüntü al. Başka bir sürümü aynı kökten tara, Karşılaştır ile önceki JSON'u seç. Yollar ve bağlantılar karşılaştırılır. Git geçmişi kendiliğinden okunmaz. Raporlarda dosya adları ve yolları bulunur.`,
  );
function download(file, type, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("snapshot").onclick = () =>
  download(
    "codeorbit-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json",
    "application/json",
    JSON.stringify(
      {
        format: "codeorbit-1",
        project: $("title").textContent,
        names: g.names,
        edges: g.edges,
        cycles: g.groups,
        warnings: g.warnings,
      },
      null,
      2,
    ),
  );
$("svg").onclick = () => {
  const image = canvas.cloneNode(true),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  image.setAttribute("width", w);
  image.setAttribute("height", h);
  const rect = document.createElementNS(ns, "rect");
  rect.setAttribute("width", "100%");
  rect.setAttribute("height", "100%");
  rect.setAttribute("fill", "#0b111c");
  image.prepend(rect);
  for (const t of image.querySelectorAll("text"))
    t.setAttribute(
      "style",
      "font:12px monospace;fill:#d2dcf0;paint-order:stroke;stroke:#0b111c;stroke-width:4",
    );
  download(
    "codeorbit.svg",
    "image/svg+xml",
    new XMLSerializer().serializeToString(image),
  );
};
$("compare").onclick = () => $("baseline").click();
$("baseline").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 50000000) throw Error();
    const old = JSON.parse(await file.text());
    if (
      old.format !== "codeorbit-1" ||
      !Array.isArray(old.names) ||
      !Array.isArray(old.edges) ||
      !old.names.every((k) => typeof k === "string") ||
      !old.edges.every(
        (e) => typeof e.a === "string" && typeof e.b === "string",
      )
    )
      throw Error();
    const pairs = (data) => new Set(data.edges.map((e) => e.a + " → " + e.b));
    const a = new Set(old.names),
      b = new Set(g.names),
      c = pairs(old),
      d = pairs(g);
    dialog(
      "İki taramayı karşılaştır",
      String(old.project) +
        " → " +
        $("title").textContent +
        "\nAynı yoldaki içerik değişiklikleri sayılmaz. Yeniden adlandırma, silme ve ekleme olarak görünür.",
    );
    for (const [title, l, r] of [
      ["Eklenen dosyalar", b, a],
      ["Çıkan dosyalar", a, b],
      ["Yeni bağlantılar", d, c],
      ["Kaldırılan bağlantılar", c, d],
    ]) {
      const diff = [...l].filter((v) => !r.has(v));
      mk("h3", title + " · " + diff.length, $("body"));
      if (diff.length)
        mk(
          "p",
          diff.slice(0, 80).join("\n") + (diff.length > 80 ? "\n…" : ""),
          $("body"),
        );
    }
  } catch {
    dialog(
      "Rapor okunamadı",
      "CodeOrbit ile alınmış, 50 MB altındaki bir JSON dosyası seç.",
    );
  }
};
$("demo").onclick = demo;
$("open").onclick = () => $("folder").click();
$("folder").onchange = async (e) => {
  const all = [...e.target.files];
  e.target.value = "";
  if (!all.length) return;
  const ticket = ++run,
    files = new Map(),
    items = all.filter(
      (f) =>
        !/(^|\/)(node_modules|\.git|dist|coverage|build|\.next|Library|Temp|obj|bin)\//i.test(
          f.webkitRelativePath.slice(f.webkitRelativePath.indexOf("/") + 1),
        ) &&
        supported.test(f.name) &&
        (!f.name.endsWith(".meta") || supported.test(f.name.slice(0, -5))),
    );
  try {
    if (
      !items.length ||
      items.length > 2500 ||
      items.reduce((s, f) => s + f.size, 0) > 25000000
    )
      throw Error(
        "Desteklenen dosya bulunamadı veya sınır aşıldı. Daha küçük bir kaynak klasörü seç (2.500 dosya, 25 MB).",
      );
    for (const f of items) {
      if (ticket !== run) return;
      const k = f.webkitRelativePath.split("/").slice(1).join("/");
      if (files.size % 50 === 0)
        $("status").textContent =
          "Okunuyor · " + files.size + " / " + items.length;
      files.set(k, await f.text());
    }
    if (ticket === run) load(files, all[0].webkitRelativePath.split("/")[0]);
  } catch (e) {
    if (ticket === run)
      $("status").textContent = "Önceki harita korunuyor. " + e.message;
  }
};
demo();
