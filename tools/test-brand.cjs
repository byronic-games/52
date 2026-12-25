// Run with node tools/test-brand.cjs. No browser or network required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file));
const site = "https://onelifeleft.com/52/";

function png(data, w, h = w) {
  assert.equal(data.toString("hex", 0, 8), "89504e470d0a1a0a");
  assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [w, h]);
}

const ico = read("favicon.ico");
assert.equal(ico.toString("hex", 0, 6), "000001000400");
[16, 32, 48, 64].forEach((size, i) => {
  const entry = 6 + 16 * i;
  const offset = ico.readUInt32LE(entry + 12);
  const data = ico.subarray(offset, offset + ico.readUInt32LE(entry + 8));
  assert.equal(ico[entry], size);
  png(data, size);
  if (size <= 32) assert.ok(data.equals(read(`images/icons/favicon-${size}.png`)));
});
png(read("images/icons/apple-touch-icon.png"), 180);
const ios = read("ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png");
png(ios, 1024);
assert.equal(ios[25], 2, "iOS artwork must be RGB without an alpha channel");
for (const [density,scale] of Object.entries({mdpi:1, hdpi:1.5, xhdpi:2, xxhdpi:3, xxxhdpi:4})) {
  for (const variant of ["","_round","_foreground","_monochrome"]) {
    const data = read(`android/app/src/main/res/mipmap-${density}/ic_launcher${variant}.png`);
    png(data, (variant === "_foreground" || variant === "_monochrome" ? 108 : 48) * scale);
    assert.equal(data[25], 6, "Android launcher layers need transparent pixels outside the card artwork");
  }
}
for (const card of ["play", "daily"]) png(read(`images/share/${card}.png`), 1200, 630);
assert.ok(!read("images/share/play.png").equals(read("images/share/daily.png")));

function checkPages(dir, base) {
  const text = file => fs.readFileSync(path.join(dir, file), "utf8");
  const version = text("service-worker.js").match(/const GAME_ASSET_VERSION = "(.+?)"/)[1];
  assert.ok(text("js/app-shell.js").includes(`const ASSET_VERSION = "${version}"`));
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith(".html"))) {
    const html = text(file);
    for (const icon of ["favicon.ico","icon.svg","images/icons/favicon-16.png","images/icons/favicon-32.png"]) {
      assert.ok(html.includes(`href="${icon}?v=${version}"`), file + ": " + icon);
    }
    if (!["index.html","game.html","heroes.html","shop.html","daily.html"].includes(file)) continue;
    const daily = file === "daily.html";
    const page = base + (daily ? file : "");
    const image = base + "images/share/" + (daily ? "daily.png" : "play.png");
    const tags = Object.fromEntries(Array.from(html.matchAll(
      /<meta (?:name|property)="([^"]+)" content="([^"]+)"/g), ([,key,value]) => [key,value]));
    assert.ok(html.includes(`rel="canonical" href="${page}"`), file);
    assert.equal(tags["og:url"], page);
    for (const key of ["og:image","og:image:secure_url","twitter:image"]) assert.equal(tags[key], image);
    for (const key of ["title","description","image:alt"]) {
      assert.ok(tags["og:" + key]);
      assert.equal(tags["twitter:" + key], tags["og:" + key]);
    }
    assert.equal(tags["twitter:card"], "summary_large_image");
    assert.deepEqual([tags["og:image:width"], tags["og:image:height"]], ["1200","630"]);
  }
  for (const icon of JSON.parse(text("manifest.webmanifest")).icons) {
    const [file, query] = icon.src.split("?");
    assert.equal(query, "v=" + version);
    const data = fs.readFileSync(path.join(dir, file));
    if (icon.type === "image/png") png(data, Number(icon.sizes.split("x")[0]));
  }
  for (const file of ["js/app-shell.js","js/daily-page.js"]) assert.ok(text(file).includes(base + "daily.html"));
}

checkPages(root, site);
const beta = fs.mkdtempSync(path.join(os.tmpdir(), "52-brand-"));
try {
  execFileSync(process.execPath, [path.join(__dirname, "build-beta.cjs"), beta]);
  checkPages(beta, site + "beta/");
  const native = path.join(beta, "native-test");
  require("./build-beta.cjs").stage(native, true);
  checkPages(native, site + "beta/");
  assert.ok(read("js/constants.js").equals(fs.readFileSync(path.join(native, "js/constants.js"))),
    "TestFlight and the APK must retain their existing save keys");
  assert.match(fs.readFileSync(path.join(beta, "js/constants.js"), "utf8"), /beta52:/);
  for (const name of ["ios","node_modules","www","tools","shop-index.html","js/text-index.js"]) {
    assert.ok(!fs.existsSync(path.join(beta, name)), "Unexpected beta file " + name);
  }
} finally {
  fs.rmSync(beta, { recursive: true, force: true });
}
console.log("Favicon, Android and iOS icons, share cards and native save compatibility passed.");
