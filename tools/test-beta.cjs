// Node + Playwright. Run directly, without the dev server or a web connection.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { chromium, webkit } = require("playwright");

const mime = {
  ".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".woff2":"font/woff2",
  ".svg":"image/svg+xml", ".png":"image/png", ".ico":"image/x-icon", ".webmanifest":"application/manifest+json",
};

async function test(engine, dir) {
  let connected = true;
  const server = http.createServer((req, res) => {
    if (!connected) return res.destroy();
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("Cache-Control", "no-store");
    if (url.pathname === "/52/") {
      res.setHeader("Content-Type", "text/html");
      return res.end("<!doctype html><title>Existing game</title>");
    }
    if (url.pathname === "/52/service-worker.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end('self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));');
    }
    const prefix = "/52/beta/";
    if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
    const file = path.join(dir, url.pathname.slice(prefix.length) || "index.html");
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return res.writeHead(404).end();
    }
    // Reproduce the live host. Without this header, an offline regression
    // can pass locally even when none of the scripts load on the site.
    res.setHeader("Vary", "Accept-Encoding, User-Agent");
    res.setHeader("Content-Type", mime[path.extname(file)] || "text/plain");
    res.end(fs.readFileSync(file));
  });
  const browser = await engine.launch();
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    const ctx = await browser.newContext({
      viewport: {width:390, height:844}, isMobile:true, hasTouch:true, reducedMotion:"reduce",
    });
    await ctx.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.goto(origin + "/52/");
    await page.evaluate(async () => {
      await caches.open("byronic-52-prior");
      await navigator.serviceWorker.register("./service-worker.js");
      await navigator.serviceWorker.ready;
      localStorage.setItem("hl_prototype_experience", "876");
      localStorage.setItem("hl_prototype_tutorial_completed_v1", "1");
      localStorage.setItem("hl_prototype_deck_wins", JSON.stringify({yellow:1, black:1}));
      sessionStorage.setItem("hl_prototype_game_state_snapshot", "original hand");
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith("/52/service-worker.js"));
    await page.goto(origin + "/52/beta/");
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith("/52/beta/service-worker.js"));
    assert.ok(await page.evaluate(() => caches.has("byronic-52-prior")));
    assert.equal(await page.evaluate(() => loadExperience()), 876);
    await page.evaluate(() => saveExperience(321));
    await page.locator("#home-collection-btn").click();
    await page.locator(".collection-tabs [data-type=crown]").click();
    for (const id of ["yellow","black"]) await page.locator(`.crown-grid [data-id=${id}] .new-flash`).waitFor();

    connected = false;
    await page.goto(origin + "/52/beta/index.html?view=collection");
    await page.locator(".back-grid .item-tile").first().waitFor();
    assert.equal(await page.evaluate(() => loadExperience()), 321);
    await page.locator("#top-home-btn").click();
    await page.locator("#home-play-btn").click();
    await page.locator("#setup-start-btn").click();
    await page.locator(".power-choice-card").first().click();
    await page.locator("#current-card svg.pip-face").waitFor();
    await page.locator("#face-down-deck svg.pip-back").waitFor();
    assert.deepEqual(await page.evaluate(() => [
      localStorage.getItem("hl_prototype_experience"), sessionStorage.getItem("hl_prototype_game_state_snapshot"),
    ]), ["876","original hand"]);
    await page.goto(origin + "/52/beta/repair.html");
    await page.locator("#repair-game").click();
    await page.waitForFunction(() => document.getElementById("repair-status")?.textContent.includes("Could not refresh"));
    assert.equal(await page.evaluate(async () => (await caches.keys()).some(n => n.startsWith("pips-52-beta-"))), true);
    const backup = await page.evaluate(async () => {
      let json;
      const create = URL.createObjectURL;
      URL.createObjectURL = blob => { json = blob.text(); return create(blob); };
      document.getElementById("backup-progress").click();
      return JSON.parse(await json).progress;
    });
    assert.equal(backup["beta52:hl_prototype_experience"], "321");
    assert.ok(Object.keys(backup).every(key => key.startsWith("beta52:")));
    connected = true;
    await page.evaluate(() => caches.open("pips-52-beta-previous").then(() => true));
    await page.locator("#repair-game").click();
    await page.waitForURL("**/52/beta/index.html?refreshed=*");
    await page.locator("#home-play-btn").waitFor();
    assert.deepEqual(await page.evaluate(async () => [
      await caches.has("byronic-52-prior"), await caches.has("pips-52-beta-previous"),
      localStorage.getItem("hl_prototype_experience"), loadExperience(),
      sessionStorage.getItem("hl_prototype_game_state_snapshot"),
    ]), [true,false,"876",321,"original hand"]);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "passed isolated saves, offline play, backup and beta-only repair.");
  } finally {
    await browser.close();
    server.close();
  }
}

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "52-offline-"));
  try {
    execFileSync(process.execPath, [path.join(__dirname, "build-beta.cjs"), dir]);
    for (const engine of [chromium, webkit]) await test(engine, dir);
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
