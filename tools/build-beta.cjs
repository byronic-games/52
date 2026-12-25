// Stage only the player-facing web game for https://onelifeleft.com/52/beta/.
// Node 18+. Pass an empty destination directory. Native apps have their own
// origins and keep the original keys so an update preserves existing progress.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const base = "https://onelifeleft.com/52/";
const prefix = "beta52:";
const keys = new Set();

// Copy this game's previous progress once. A beta reset, shop purchase or
// checkpoint must never write to the original save, even on the same origin.
function importProgress(keys, prefix) {
  const marker = prefix + "initialized";
  if (localStorage.getItem(marker)) return;
  for (const key of keys) {
    const previous = localStorage.getItem(key);
    if (previous !== null && localStorage.getItem(prefix + key) === null) {
      localStorage.setItem(prefix + key, previous);
    }
  }
  localStorage.setItem(marker, "1");
}

function stage(directory, native = false) {
  if (!directory) throw Error("Usage: node tools/build-beta.cjs <empty output directory>");
  const out = path.resolve(directory);
  fs.mkdirSync(out, { recursive: true });
  if (fs.readdirSync(out).length) throw Error("Choose an empty staging folder.");

  const files = [
    "index.html", "game.html", "daily.html", "heroes.html", "profile.html", "settings.html", "shop.html",
    "app-shell.css", "styles.css", "daily.css", "heroes.css", "profile.css", "settings.css", "shop.css",
    "manifest.webmanifest", "icon.svg", "favicon.ico", "service-worker.js",
    "images/fonts/fredoka.woff2", "images/fonts/Fredoka-OFL.txt",
  ];
  if (!native) files.push("repair.html");
  for (const folder of ["js", "images/card_backs", "images/icons", "images/share"]) {
    for (const file of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      if (!file.isFile() || file.name.startsWith(".") || file.name.endsWith("-index.js") || file.name === "artwork.js") continue;
      if (folder === "js" ? file.name.endsWith(".js") : /\.(png|svg|webp|jpg)$/.test(file.name)) {
        files.push(folder + "/" + file.name);
      }
    }
  }

  for (const file of files) {
    const src = path.join(root, file);
    const dest = path.join(out, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!/\.(html|js|webmanifest)$/.test(file)) {
      fs.copyFileSync(src, dest);
      continue;
    }
    let content = fs.readFileSync(src, "utf8").replaceAll(base, base + "beta/");
    if (!native && file.startsWith("js/")) {
      content = content.replace(/\b(?:hl_prototype_|oll_52_)\w+/g, key => {
        if (!/debug|unlock_all|unlock_decks|game_state_snapshot|settings_return_url|last_seed|tutorial_force/.test(key)) keys.add(key);
        return prefix + key;
      });
    }
    if (!native && file === "manifest.webmanifest") {
      const manifest = JSON.parse(content);
      manifest.name += " Beta";
      manifest.short_name = "52! Beta";
      content = JSON.stringify(manifest, null, 2) + "\n";
    }
    fs.writeFileSync(dest, content);
  }
  if (!native) {
    const file = path.join(out, "js/constants.js");
    const prelude = `(${importProgress})(${JSON.stringify([...keys].sort())}, ${JSON.stringify(prefix)});\n`;
    fs.writeFileSync(file, prelude + fs.readFileSync(file, "utf8"));
  }
  console.log(`Staged ${files.length} player files in ${out}`);
}
if (require.main === module) stage(process.argv[2]);
module.exports = { stage };
