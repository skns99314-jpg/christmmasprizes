const fs = require("fs");
const orig = fs.readFileSync("C:/Users/pc/Downloads/NitroChristmas/_old/index.single.html", "utf8");
const app = fs.readFileSync("C:/Users/pc/Downloads/NitroChristmas/app.js", "utf8");
function grab(src, name) {
  const re = new RegExp("const\\s+" + name + "\\s*=");
  const m = re.exec(src);
  if (!m) throw new Error("not found " + name);
  let s = src.indexOf("[", m.index + m[0].length), depth = 0, j = s;
  for (; j < src.length; j++) { if (src[j] === "[") depth++; else if (src[j] === "]") { depth--; if (!depth) break; } }
  return src.slice(s, j + 1);
}
for (const name of ["people", "threads"]) {
  const a = eval(grab(orig, name));
  const b = eval(grab(app, name));
  console.log(name, a.length, b.length, JSON.stringify(a) === JSON.stringify(b) ? "IDENTICAL" : "DIFF");
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) console.log("  first diff at", i, JSON.stringify(a[i]).slice(0, 160), "vs", JSON.stringify(b[i]).slice(0, 160));
    }
  }
}
const html = fs.readFileSync("C:/Users/pc/Downloads/NitroChristmas/index.html", "utf8");
const css = fs.readFileSync("C:/Users/pc/Downloads/NitroChristmas/style.css", "utf8");
const refs = new Set();
for (const m of html.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)) refs.add(m[1]);
for (const m of css.matchAll(/url\("(assets\/[^"]+)"\)/g)) refs.add(m[1]);
let missing = 0;
for (const r of refs) { if (!fs.existsSync("C:/Users/pc/Downloads/NitroChristmas/" + r)) { console.log("MISSING", r); missing++; } }
console.log("asset refs:", refs.size, "missing:", missing);
console.log("sizes -> old html:", orig.length, "new html:", html.length, "css:", css.length, "offers:", fs.statSync("C:/Users/pc/Downloads/NitroChristmas/offers.js").size, "app:", fs.statSync("C:/Users/pc/Downloads/NitroChristmas/app.js").size);
