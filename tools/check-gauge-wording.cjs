// With tools/local-server.cjs running, check the Pips meter and saved Cheat text by stable ID.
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
  for (const route of ["game.html","index.html?view=play&deck=yellow&level=4"]) {
    await page.goto(origin + route);
    await page.waitForFunction(() => document.body.dataset.appView === "play" && typeof renderCheatChoiceInfo === "function");
    await page.evaluate(() => {
      clearPendingRevealTimers(); clearPendingCheatChoiceTimer(); clearPendingPowerChoiceTimer();
      state = createEmptyState();
      Object.assign(state,{
        devMode:true, gameOver:false, currentDeckKey:"yellow", currentLevelNumber:4, deck:createDeck("GAUGE"),
        powers:["balanced_nudges"], nudgeUpCharges:5, nudgeDownCharges:5, streak:1, cheats:[], message:"",
      });
      state.current = state.deck[0];
      render();
    });
    for (const [width,height] of [[390,844],[412,760],[320,568]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const bounds = await page.evaluate(() => {
        const rect = id => document.getElementById(id).getBoundingClientRect().toJSON();
        const meter = document.getElementById("cheat-progress");
        return {
          gauge:rect("cheat-progress"), panel:rect("run-progress"), cards:rect("card-row"),
          grid:rect("seen-grid"), label:rect("seen-grid-label"), parent:meter.parentElement.id,
          stars:meter.childElementCount, filled:meter.querySelectorAll(".is-filled").length,
          max:Number(meter.getAttribute("aria-valuemax")), now:Number(meter.getAttribute("aria-valuenow")),
        };
      });
      const {gauge,panel,cards,grid,label} = bounds;
      assert.equal(bounds.parent,"run-progress");
      assert.ok(gauge.height > 0 && gauge.bottom < cards.top && gauge.top >= 0, JSON.stringify(bounds));
      assert.ok(gauge.left > label.right && gauge.left > width / 2 && Math.abs(gauge.right - panel.right) <= 1, JSON.stringify(bounds));
      assert.ok(grid.bottom <= height + 1, JSON.stringify(bounds));
      assert.equal(bounds.stars,bounds.max);
      assert.equal(bounds.now,1);
      assert.equal(bounds.filled,1);
      console.log("PASS",engine,route,width,height,"right-hand stars and card grid");
    }
    const counts = await page.evaluate(() => {
      const info = document.getElementById("cheat-choice-info");
      const overrides = window.CHEAT_BALANCE_OVERRIDES;
      const checked = [];
      for (const cheat of CHEATS) {
        const expected = overrides[cheat.id]?.description;
        if (!expected) continue;
        const saved = {...cheat, name:"Old name",description:"Old saved wording"};
        renderCheatChoiceInfo(info,saved);
        if (getCheatDescription(saved) !== expected || info.querySelector(".cheat-choice-info-copy").textContent !== expected) {
          throw Error(cheat.id);
        }
        checked.push(cheat.id);
      }
      return {checked:checked.sort(), expected:Object.keys(overrides).filter(id=>overrides[id].description).sort()};
    });
    assert.ok(counts.checked.includes("fuzzy_logic"));
    assert.deepEqual(counts.checked,counts.expected);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(() => {
      state.pendingCheatOptions = ["cheat_a_cheater","ladies_night","corporate_icebreaker"].map(id=>CHEATS.find(c=>c.id===id)).filter(Boolean);
      state.cheatChoicePreviewIndex = state.pendingCheatOptions.findIndex(c=>c.id==="ladies_night");
      render();
    });
    const preview = page.locator("#cheat-choice-info .cheat-choice-info-copy");
    await preview.waitFor();
    assert.equal(await preview.textContent(),"Pulls all remaining Queens to the top of the deck.");
    if (process.argv.includes("--screenshots") && route.startsWith("index")) {
      await page.screenshot({path:"artwork/verification-gauge-wording.png",animations:"disabled"});
    }
    console.log("PASS", engine, route, counts.checked.length, "current descriptions, stale saved copy and offer preview");
  }
  assert.deepEqual(errors,[]);
  // Optional read-only check of the original deployment, outside the local suite.
  if (process.argv.includes("--live")) {
    const root = "https://byronicman.com/52/";
    const site = await browser.newContext({serviceWorkers:"block"});
    try {
      const read = async url => (await site.request.get(new URL(url, root).href)).text();
      const index = await read("index.html");
      const script = index.match(/src=["']([^"']*cheat-balance-overrides[^"']*)["']/)?.[1];
      const game = await read("game.html");
      const overrides = script ? await read(script) : "";
      console.log("LIVE READ-ONLY AUDIT", {
        url:root, script, expectedWording:overrides.includes("Pulls all remaining Queens to the top of the deck."),
        fuzzyLogic:overrides.includes('"fuzzy_logic"'), gameStyles:game.match(/styles\.css\?v=[^"\s]+/)?.[0],
        headerMeter:game.includes('id="run-progress"') && game.indexOf('id="cheat-progress"') > game.indexOf('id="run-progress"')
          && game.indexOf('id="cheat-progress"') < game.indexOf('id="card-row"'),
      });
    } finally { await site.close(); }
  }
}

(async () => {
  const exe = engine === "chromium" && process.env.CHROME_PATH;
  const browser = await ({chromium,webkit})[engine].launch(exe ? {executablePath:exe} : {});
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
