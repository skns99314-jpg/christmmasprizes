const fs = require("fs");
let s = fs.readFileSync(".temp/e2e.cjs", "utf8");
s = s.replace("questHidden: document.querySelector(\"#quest-view\").hidden,\n    refreshShown: getComputedStyle(document.querySelector(\"#quest-refresh\")).display,\n    hasAdBlue: typeof window.AdBlueMedia === \"object\"",
  "questHidden: document.querySelector(\"#quest-view\").hidden,\n    refreshShown: getComputedStyle(document.querySelector(\"#quest-refresh\")).display,\n    chatDisabled: document.querySelector(\"#chatText\").disabled,\n    chatPlaceholder: document.querySelector(\"#chatText\").placeholder,\n    sendButton: !!document.querySelector(\"#send\"),\n    lockIcons: document.querySelectorAll(\".locked-icon, .locked-lock\").length,\n    hasAdBlue: typeof window.AdBlueMedia === \"object\"");
s = s.replace("chatEnabled: !document.querySelector(\"#chatText\").disabled,", "chatDisabled: document.querySelector(\"#chatText\").disabled, chatPlaceholder: document.querySelector(\"#chatText\").placeholder, lockedPlaceholder: document.querySelector(\"#chatText\").placeholder,");
fs.writeFileSync(".temp/e2e.cjs", s);
console.log("patched", s.includes("chatDisabled"));
