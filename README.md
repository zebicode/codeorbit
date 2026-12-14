# 🪐 CodeOrbit

**Explore your codebase as an interactive 3D dependency map.** Select a script to see who uses it, trace indirect dependencies and spot cycles before refactoring.

[**Launch CodeOrbit →**](https://zebicode.github.io/codeorbit/) · [MIT license](LICENSE) · [Report an issue](https://github.com/zebicode/codeorbit/issues)

Start with the built-in Moon Garden example. Select **EventBus.cs** and switch to **Etki alanı** to see five direct and five indirect dependents. Use **Proje aç** to inspect your own folder. The interface is in Turkish.

## Offline use

Open index.html directly in a modern browser. No web server or account is needed. The application runs locally and does not execute imported source files.

## Development

Use Node 22 and npm. Run these commands from the extracted directory.

    npm ci
    node build.cjs
    node --test test.cjs

The build bundles the parser and application into index.html. The tests cover parsing, graph traversal, cycle detection, the sample Unity graph, navigation, folder scanning and snapshot comparison in a simulated DOM.

## How to read the graph

Edges point from the caller to the dependency. Incoming traversal estimates change impact. Cycle groups are strongly connected components, including self-references. The sample intentionally includes one cycle and one isolated file.

- JS and TS use Babel with relative and project-root static imports, literal dynamic imports, re-exports and CommonJS require calls. Resolution is approximate and ignores package imports and configured aliases.
- HTML supports quoted external script paths.
- Unity text references match GUIDs from included .meta files. C# names are heuristic, without semantic resolution. Review inferred dependencies manually.
- The explorer filters the file list. The graph displays up to 180 nodes and 900 edges. SVG captures the current viewport. JSON includes paths, edges, source line numbers, cycle groups and scan warnings.
- To compare revisions, scan two local checkouts with the same root. Save the first JSON and open it through Karşılaştır after loading the second checkout. No Git credentials or Git history access is needed.
- No incoming references does not imply dead code. Reflection, startup files, dynamic loading and unsupported formats may be invisible.

Only use source folders you are authorized to inspect. Redact private paths and warning messages before sharing reports.

Babel parser license is included in the bundled HTML.

## 3D view

The standalone SVG renderer projects two or more inclined orbits with perspective, depth sorting and label collision checks. Orbital depth is decorative. Drag to rotate, Shift-drag to pan, scroll to zoom, and use the reset arrow to return to the initial camera. Auto-rotation pauses on hover and stops after manual rotation. Reduced-motion preferences disable autoplay. Switch to 2D using the 3D button. SVG export captures a static frame.
