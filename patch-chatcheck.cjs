const fs = require("fs");
let s = fs.readFileSync(".temp/chatcheck.cjs", "utf8");
if (!s.includes("claimed lines:")) {
  s = s.replace("const styleLines", "const styleLines");
  s = s.replace("console.log(\"style lines seen:\", say.length);", "console.log(\"style lines seen:\", say.length);\n  console.log(\"claimed lines:\", b.texts.filter((t) => /just claimed/.test(t)).length, \"of\", b.count);\n  console.log(\"turkish chars in chat:\", b.texts.filter((t) => /[???????]/.test(t)).length);");
  fs.writeFileSync(".temp/chatcheck.cjs", s);
}
console.log("patched");
