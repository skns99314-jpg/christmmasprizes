const fs = require("fs");
const path = require("path");
const root = "C:/Users/pc/Downloads/NitroChristmas";
const src = fs.readFileSync(path.join(root, "index.html"), "utf8");
const out = path.join(root, "assets");
fs.mkdirSync(path.join(out, "flags"), { recursive: true });

function save(rel, b64) {
  const buf = Buffer.from(b64, "base64");
  const full = path.join(out, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf);
  return `${rel} ${buf.length}B magic=${buf.subarray(0, 4).toString("hex")}`;
}

// 1) style data URIs
const sA = src.indexOf("<style>"), sB = src.indexOf("</style>");
const style = src.slice(sA + 7, sB);
const re = /data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g;
const seen = new Map();
let m;
while ((m = re.exec(style))) {
  const b64 = m[2];
  if (!seen.has(b64.length)) seen.set(b64.length, { type: m[1], b64, count: 0 });
  seen.get(b64.length).count++;
}
console.log("style data URIs:", [...seen.keys()].join(","));
console.log(save("bg.webp", seen.get(41680).b64), "occurrences", seen.get(41680).count);
console.log(save("rubik-latin.woff2", seen.get(47132).b64));
console.log(save("rubik-latin-ext.woff2", seen.get(25868).b64));

// 2) favicon
const fav = src.match(/rel=icon href="data:image\/vnd\.microsoft\.icon;base64,([A-Za-z0-9+/=]+)"/);
console.log("favicon:", fav ? save("favicon.ico", fav[1]) : "MISSING");

// 3) files map
const fA = src.indexOf("const files=");
const fStart = src.indexOf("{", fA);
const fEnd = src.indexOf("};", fStart);
const map = JSON.parse(src.slice(fStart, fEnd + 1));
for (const [k, v] of Object.entries(map)) {
  const b64 = v.split(";base64,")[1];
  console.log(save(k.replace(/^assets\//, ""), b64));
}
