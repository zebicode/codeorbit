const fs = require("node:fs"),
  read = (f) => fs.readFileSync(f, "utf8");
const js = require("esbuild").buildSync({
  entryPoints: ["app.js"],
  bundle: true,
  write: false,
  minify: true,
  platform: "browser",
  target: "es2022",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.BABEL_8_BREAKING": "false",
  },
}).outputFiles[0].text;
fs.writeFileSync(
  "index.html",
  read("shell.html")
    .replace("/*BUNDLE*/", () => js)
    .replace(
      "</html>",
      () =>
        "<!-- @babel/parser\n" +
        read("node_modules/@babel/parser/LICENSE") +
        "-->\n</html>",
    ),
);
