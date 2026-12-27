const fs = require("fs");
const src = fs.readFileSync("C:/Users/pc/Downloads/NitroChristmas/index.html", "utf8");
let out = src.replace(/[A-Za-z0-9+/=]{300,}/g, (m) => `[B64 len=${m.length}]`);
fs.writeFileSync("C:/Users/pc/Downloads/NitroChristmas/.temp/sanitized.txt", out);
console.log("orig", src.length, "sanitized", out.length);
