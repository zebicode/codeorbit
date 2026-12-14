const { parse } = require("@babel/parser");
const js = /\.[cm]?[jt]sx?$/i,
  cs = /\.cs$/i,
  supported = /\.(?:[cm]?[jt]sx?|html?|cs|prefab|unity|asset|asmdef|meta)$/i;
function scan(files) {
  const names = [...files.keys()].filter((k) => !k.endsWith(".meta")).sort();
  const nodes = new Set(names),
    types = new Map(),
    guids = new Map(),
    tokens = new Map(),
    links = new Map(),
    warnings = [];
  function warn(file, reason) {
    warnings.push({ file, reason });
  }
  function add(a, b, kind, line) {
    const key = a + "\0" + b;
    if (!links.has(key)) links.set(key, { a, b, kind, line });
  }
  const lineAt = (s, i) => s.slice(0, i).split("\n").length;
  for (const [k, s] of files) {
    if (k.endsWith(".meta")) {
      const id = s.match(/^guid:\s*([0-9a-f]{32})/im)?.[1]?.toLowerCase();
      if (id && nodes.has(k.slice(0, -5))) guids.set(id, k.slice(0, -5));
    }
    if (cs.test(k)) {
      const clean = s.replace(
        /\/\*[\s\S]*?\*\/|\/\/[^\n]*|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
        (x) => x.replace(/[^\n]/g, " "),
      );
      tokens.set(k, clean);
      for (const m of clean.matchAll(
        /\b(?:class|interface|enum|struct|record)\s+(?:class\s+|struct\s+)?([A-Za-z_]\w*)/g,
      )) {
        const t = m[1];
        if (types.has(t) && types.get(t) !== k) {
          types.set(t, null);
          warn(k, "Birden fazla tanım · " + t);
        } else types.set(t, k);
      }
    }
  }
  for (const k of names) {
    const s = files.get(k);
    function resolve(raw, line, kind) {
      if (!raw || /^(?:[a-z]+:|\/\/)/i.test(raw)) return;
      if (kind !== "HTML" && !/^\.{1,2}\//.test(raw) && !raw.startsWith("/"))
        return;
      const p = raw.startsWith("/") ? [] : k.split("/").slice(0, -1);
      for (const part of raw.split(/[?#]/)[0].split("/")) {
        if (part === "..") {
          if (!p.length) return warn(k, "Kök dışında · " + raw);
          p.pop();
        } else if (part && part !== ".") p.push(part);
      }
      const base = p.join("/"),
        ext = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
      const choices = [
        base,
        ...ext.map((e) => base + e),
        ...ext.map((e) => base + "/index" + e),
      ];
      if (/\.js$/.test(base))
        choices.push(base.slice(0, -3) + ".ts", base.slice(0, -3) + ".tsx");
      const target = choices.find((n) => nodes.has(n));
      if (target) add(k, target, kind, line);
      else warn(k, "Bulunamadı · " + raw + " · satır " + line);
    }
    if (js.test(k)) {
      try {
        const plugins = ["decorators-legacy"];
        if (/tsx?$|mts$|cts$/i.test(k)) plugins.push("typescript");
        if (!/\.[cm]?ts$/i.test(k)) plugins.push("jsx");
        const stack = [
          parse(s, {
            plugins,
            sourceType: "unambiguous",
            createImportExpressions: true,
            allowReturnOutsideFunction: true,
          }),
        ];
        while (stack.length) {
          const n = stack.pop();
          let ref;
          if (
            [
              "ImportDeclaration",
              "ExportNamedDeclaration",
              "ExportAllDeclaration",
              "ImportExpression",
            ].includes(n.type)
          )
            ref = n.source;
          if (
            n.type === "CallExpression" &&
            n.callee?.type === "Identifier" &&
            n.callee.name === "require"
          )
            ref = n.arguments[0];
          if (n.type === "TSImportEqualsDeclaration")
            ref = n.moduleReference?.expression;
          if (ref?.type === "StringLiteral")
            resolve(
              ref.value,
              n.loc.start.line,
              n.type === "CallExpression" ? "require" : "import / export",
            );
          for (const val of Object.values(n))
            if (Array.isArray(val)) {
              for (const a of val) if (a?.type) stack.push(a);
            } else if (val?.type) stack.push(val);
        }
      } catch (e) {
        warn(k, "Ayrıştırılamadı · " + e.message.slice(0, 100));
      }
    } else if (/\.html?$/i.test(k)) {
      const clean = s.replace(/<!--[\s\S]*?-->/g, (x) =>
        x.replace(/[^\n]/g, " "),
      );
      for (const m of clean.matchAll(
        /<script\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi,
      ))
        resolve(m[1], lineAt(clean, m.index), "HTML");
    } else if (cs.test(k)) {
      let line = 0;
      for (const row of tokens.get(k).split("\n")) {
        line++;
        for (const word of row.match(/[A-Za-z_]\w*/g) || []) {
          const target = types.get(word);
          if (target && target !== k) add(k, target, "C# · tahmini", line);
        }
      }
    } else if (/\.(unity|prefab|asset|asmdef)$/i.test(k)) {
      if (s.includes("\0")) {
        warn(k, "İkili Unity dosyası atlandı");
        continue;
      }
      let line = 0;
      for (const row of s.split("\n")) {
        line++;
        for (const m of row.matchAll(/guid:\s*([a-f0-9]{32})/gi)) {
          const target = guids.get(m[1].toLowerCase());
          if (target) add(k, target, "Unity GUID", line);
        }
      }
    }
  }
  return { names, edges: [...links.values()], warnings };
}
function graph(data) {
  const { names, edges } = data,
    outs = new Map(),
    ins = new Map(),
    loops = new Map(),
    groups = [];
  for (const n of names) {
    outs.set(n, []);
    ins.set(n, []);
  }
  for (const { a, b } of edges) {
    outs.get(a).push(b);
    ins.get(b).push(a);
  }
  const visited = new Set(),
    order = [];
  for (const start of names) {
    if (visited.has(start)) continue;
    const stack = [[start, 0]];
    visited.add(start);
    while (stack.length) {
      const f = stack.at(-1),
        next = outs.get(f[0])[f[1]++];
      if (next === undefined) {
        order.push(stack.pop()[0]);
      } else if (!visited.has(next)) {
        visited.add(next);
        stack.push([next, 0]);
      }
    }
  }
  visited.clear();
  for (const n of order.reverse()) {
    if (visited.has(n)) continue;
    const group = [n];
    visited.add(n);
    for (const k of group)
      for (const v of ins.get(k))
        if (!visited.has(v)) {
          visited.add(v);
          group.push(v);
        }
    if (group.length > 1 || outs.get(n).includes(n)) {
      groups.push(group);
      for (const k of group) loops.set(k, group);
    }
  }
  function impact(n) {
    const paths = new Map([[n, null]]),
      q = [n];
    for (const k of q)
      for (const v of ins.get(k))
        if (!paths.has(v)) {
          paths.set(v, k);
          q.push(v);
        }
    return paths;
  }
  return { ...data, outs, ins, loops, groups, impact };
}
module.exports = { graph, scan, supported };
