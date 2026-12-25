// Test real touch events in a temporary profile with the local server running.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const engine = process.argv.slice(2).find(x => !x.startsWith("--")) || "chromium";
const origin = "http://127.0.0.1:5252/";

async function check(browser) {
  const ctx = await browser.newContext({
    viewport: { width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:"block",
  });
  await ctx.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  await ctx.addInitScript(() => localStorage.setItem("hl_prototype_tutorial_completed_v1","1"));
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  const tap = id => page.locator("#" + id).tap();
  const view = value => page.waitForFunction(value => document.body.dataset.appView === value &&
    !document.querySelector(".app-views").classList.contains("is-fading-out") &&
    getComputedStyle(document.querySelector(".app-views")).opacity === "1", value);
  const home = async () => {
    await view("home");
    await page.waitForFunction(() => !window.beforeExitLiveGame && document.readyState === "complete");
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const details = await page.evaluate(() => {
      const copy = document.querySelector(".home-intro");
      const logo = document.querySelector(".home-logo");
      const play = document.getElementById("home-play-btn");
      const r = play.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
      return {
        gamePresent: !!document.getElementById("game-shell"),
        snapshot: loadGameStateSnapshot(), xp: loadExperience(),
        copyVisible: !!copy.innerText && copy.getBoundingClientRect().top >= document.querySelector(".app-topbar").getBoundingClientRect().bottom,
        logoVisible: logo.textContent === "52!" && logo.getBoundingClientRect().height > 0,
        playClickable: hit?.closest("button") === play,
      };
    });
    assert.deepEqual(details,{gamePresent:false,snapshot:null,xp:19600,copyVisible:true,logoVisible:true,playClickable:true});
  };
  await page.goto(origin + "index.html?view=play&deck=blue&level=1");
  await view("play");
  for (const [width,height] of [[390,844],[320,568],[412,760]]) {
    await page.setViewportSize({width,height});
    for (const trigger of ["menu-exit-btn","top-home-btn"]) {
      if (await page.evaluate(() => document.body.dataset.appView !== "play")) {
        await tap("home-play-btn");
        await view("setup");
        await tap("setup-start-btn");
        await view("play");
      }
      await page.waitForFunction(() => typeof startRunWithPower === "function" && typeof PipsBack === "object");
      await page.evaluate(() => {
        saveUnlockAll(true); saveUnlockDecks(true); startRunWithPower(POWERS[0].id);
        saveExperience(19600); saveGameStateSnapshot(state);
        window.beforeExitLiveGame = true;
      });
      const requestExit = async () => {
        if (trigger === "menu-exit-btn") await tap("top-menu-btn");
        await tap(trigger);
        await page.locator("#confirm-exit-confirm").waitFor();
      };
      await requestExit();
      await tap("confirm-exit-cancel");
      await page.locator("#shell-modal").waitFor({state:"hidden"});
      assert.ok(await page.evaluate(() => document.body.dataset.appView === "play" && window.beforeExitLiveGame && !state.gameOver));
      await requestExit();
      await tap("confirm-exit-confirm");
      await home();
      await tap("top-menu-btn");
      assert.equal(await page.locator(".app-views").evaluate(el => getComputedStyle(el).opacity), "1");
      await tap("top-menu-btn");
      console.log("PASS", engine, trigger, width, height, "Stay, End Run, clean Home, Play and XP");
    }
  }
  if (process.argv.includes("--screenshots")) {
    await page.screenshot({path:"artwork/verification-end-run-home-mobile.png"});
    await tap("top-menu-btn");
    await page.screenshot({path:"artwork/verification-end-run-home-menu-mobile.png"});
    await tap("top-menu-btn");
  }
  await page.evaluate(() => appShellNavigate("play",{deck:"blue",level:1}));
  await view("play");
  await page.evaluate(() => { appShellNavigate("home"); appShellNavigate("play"); });
  await view("play");
  await page.evaluate(() => { appShellNavigate("home"); history.back(); });
  await page.waitForFunction(() => location.search.includes("view=play"));
  await view("play");
  await page.evaluate(() => { window.beforeExitLiveGame = true; appShellExitRun(); });
  await home();
  assert.deepEqual(errors,[]);
  console.log("PASS",engine,"interrupted navigation, browser Back, shared exit and no page errors");
}

(async () => {
  const exe = engine === "chromium" && process.env.CHROME_PATH;
  const browser = await ({chromium,webkit})[engine].launch(exe ? {executablePath:exe} : {});
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
