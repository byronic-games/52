// With the local server running and Playwright installed:
// node tools/test-collection.cjs [chromium|webkit]
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const engine = process.argv[2] || "chromium";
const origin = "http://127.0.0.1:5252";

async function check(browser) {
  const context = await browser.newContext({
    viewport:{width:320, height:568}, isMobile:true, hasTouch:true,
    serviceWorkers:"block", reducedMotion:"reduce",
  });
  await context.route("**/*", route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const read = fn => page.evaluate(fn);
  const click = selector => page.locator(selector).first().click();
  const visit = (view = "home") => page.goto(origin + "/index.html?view=" + view);
  const settled = view => page.waitForFunction(key => document.body.dataset.appView === key, view);
  const home = () => page.locator(".home-intro").innerText();
  const badges = () => read(() => [
    !!document.querySelector("#home-collection-btn .new-flash"),
    Array.from(document.querySelectorAll(".collection-tabs .new-flash"), el => el.parentNode.dataset.type),
    Array.from(document.querySelectorAll("#collection-body .item-tile .new-flash"), el => el.parentNode.dataset.id),
  ]);
  await page.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  await visit();
  assert.equal(await home(), "Take on the Blue deck!");
  assert.deepEqual(await badges(), [false, [], []]);
  await click(".home-intro");
  await settled("setup");
  assert.equal(await page.locator(".setup-deck-card.active").getAttribute("data-deck"), "blue");
  const other = await context.newPage();
  other.setDefaultTimeout(5000);
  other.on("pageerror", error => errors.push(error.message));
  await other.goto(origin + "/index.html");
  assert.ok(await other.locator("#home-daily-btn").isDisabled());
  await read(() => {
    recordRunStarted("blue");
    recordItemsOffered("cheat", [{id:"one_life_left"}]);
    recordItemsOffered("power", [{id:"insurance"}]);
    saveCheatUnlocks({swap:{discovered:true, discoverySource:"meta"}});
  });
  await other.waitForFunction(() => !document.querySelector("#home-daily-btn").disabled);
  assert.equal(await other.locator(".home-intro").innerText(), "Beat the Daily!");
  await visit();
  assert.equal(await home(), "Beat the Daily!");
  assert.deepEqual(await badges(), [false, [], []], "offers and pool unlocks are not finds");
  await click(".home-intro");
  await settled("daily");
  assert.ok(await page.locator("#daily-play-btn").isEnabled());
  assert.equal(await read(() => getLocalDailyAttempt(getCurrentDailyDateKey())), null,
    "following a suggestion does not spend an attempt");

  await read(() => {
    for (const deck of ["blue","green"]) {
      saveBestScore(52, deck, 1);
      recordDeckLevelClear(deck, 1);
    }
  });
  await visit();
  assert.equal(await home(), "Take on the Yellow deck!");
  await click(".home-intro");
  await settled("setup");
  assert.equal(await page.locator(".setup-deck-card.active").getAttribute("data-deck"), "yellow");
  await read(() => {
    const day = getCurrentDailyDateKey();
    const attempt = lockDailyAttempt(day, "DEMO", "Pips");
    localStorage.setItem(dailyCheckpointKey("normal"), JSON.stringify({
      runMode:"daily", dailyDateKey:day, dailyVariant:"normal", runSeed:attempt.seed,
      current:{id:"demo"}, deck:[{id:"demo"}],
    }));
  });
  await visit();
  assert.equal(await home(), "Resume the Daily!");
  await click(".home-intro");
  await settled("daily");
  assert.match(await page.locator("#daily-play-btn").innerText(), /Resume/);
  await read(() => {
    const day = getCurrentDailyDateKey();
    recordRunStarted("yellow");
    localStorage.removeItem(dailyCheckpointKey("normal"));
    saveLocalDailyAttempt({...getLocalDailyAttempt(day), completed:true});
  });
  await visit();
  assert.equal(await home(), "Beat the Hard Daily!");
  await click(".home-intro");
  await settled("daily");
  assert.equal(await page.locator(".active[data-daily-variant]").getAttribute("data-daily-variant"), "hard");
  await read(() => saveLocalDailyAttempt({dateKey:getCurrentDailyDateKey(), variant:"hard", completed:true}));
  await visit();
  assert.equal(await home(), "Take on the Yellow deck!");
  console.log("Home goals, deck routing and playable Daily variants passed");

  // Keep category and home alerts until every new item was explicitly opened.
  await read(() => {
    recordItemUsageStat("cheat", "one_life_left", "picked");
    recordItemUsageStat("cheat", "the_river", "picked");
    recordDiscoveredPowers("insurance");
  });
  const otherSticker = other.locator("#home-collection-btn .new-flash");
  await otherSticker.waitFor();
  await visit();
  await click("#home-collection-btn");
  await settled("collection");
  assert.deepEqual(await badges(), [true, ["cheat","power"], ["the_river","one_life_left"]]);
  assert.equal(await page.locator(".collection-info .pip-gift").count(), 1);
  await click(".item-tile[data-id=one_life_left]");
  assert.deepEqual(await badges(), [true, ["cheat","power"], ["the_river"]]);
  await click(".collection-tabs [data-type=power]");
  await page.reload();
  assert.deepEqual(await badges(), [true, ["cheat","power"], ["insurance"]]);
  await click(".album-open");
  assert.deepEqual(await badges(), [true, ["cheat"], []]);
  await click(".collection-tabs [data-type=cheat]");
  await click(".album-open");
  assert.deepEqual(await badges(), [false, [], []]);
  await otherSticker.waitFor({state:"hidden"});
  await other.close();
  await read(() => {
    recordItemUsageStat("cheat", "the_river", "picked");
    recordDiscoveredPowers("insurance");
  });
  await visit();
  assert.deepEqual(await badges(), [false, [], []]);
  console.log("Individual NEW stickers, reload and repeat picks passed");

  await read(() => {
    recordDiscoveredJokers(YELLOW_JOKERS[0].id);
    recordItemUsageStat("joker", YELLOW_JOKERS[0].id, "used");
    saveDeckWins({blue:1,green:1,yellow:1,red:1,black:1});
    recordDailyClearProgress();
  });
  await visit();
  assert.deepEqual(await read(() => {
    const crowns = [...document.querySelectorAll("#top-crowns .pip-crown")];
    return [crowns.length, new Set(crowns.map(el => el.innerHTML)).size,
      getCrownBadgesHtml({crown_summary:"🔴👑"}).includes("crown-orange")];
  }), [6,6,true]);
  assert.deepEqual(await read(() => {
    const legacy = getEntryCrownSnapshot({crown_summary:"🟡👑"});
    const hero = buildHeroEntry("Pips", "sample");
    const daily = buildDailyEntry({dateKey:getCurrentDailyDateKey(), seed:"sample", playerName:"Pips"});
    const payload = buildDailyRemotePayload(daily);
    const remote = normalizeDailyEntry(payload);
    return [legacy.dailyCleared, legacy.yellowCleared, hero.yellowCleared, hero.blackCleared,
      remote.yellowCleared, remote.blackCleared, remote.dailyCleared,
      "yellow_cleared" in payload, "black_cleared" in payload,
      getEntryCrownSnapshot({crown_summary:CROWN_YELLOW}).dailyCleared];
  }), [true,false,true,true,true,true,true,false,false,false], "both new awards should round trip without schema changes");
  await click("#top-crowns .crown-link");
  await settled("collection");
  assert.deepEqual(await badges(), [true, ["back","joker","crown"], ["blue","green","yellow","orange","gold","black"]]);
  assert.ok(await read(() => {
    const bounds = document.querySelector(".item-grid").getBoundingClientRect();
    const tiles = document.querySelectorAll(".crown-grid .item-tile");
    return tiles.length === 6 && [...tiles].every(tile => {
      const art = tile.querySelector("svg").getBoundingClientRect();
      return art.top >= bounds.top && art.bottom < bounds.bottom && art.width > 40 && art.height > 40;
    });
  }), "all six crowns should fit even on a short phone");
  for (const id of ["green","orange","gold","blue","yellow","black"]) await click(`.item-tile[data-id="${id}"]`);
  await click(".album-replay");
  assert.equal(await page.locator(".coronation .pip-black-crown").count(), 1);
  assert.equal(await page.locator("#pip-particles").isVisible(), false);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".coronation, #app-root[inert]").count(), 0);
  assert.deepEqual(await badges(), [true, ["back","joker"], []]);
  await click(".collection-tabs [data-type=joker]");
  await click(".album-open");
  await click(".collection-tabs [data-type=back]");
  assert.deepEqual(await badges(), [true, ["back"], ["boo","crowned","eclipse"]]);
  await click(".album-open");
  await click(".album-equip");
  assert.equal(await read(() => loadSelectedCardBackCosmetic()), "boo");
  assert.deepEqual(await badges(), [true, ["back"], ["crowned","eclipse"]]);
  await click(".item-tile[data-id=crowned]");
  await click(".item-tile[data-id=eclipse]");
  assert.deepEqual(await badges(), [false, [], []]);
  await visit();
  assert.deepEqual(await badges(), [false, [], []]);
  console.log("Crown art, legacy awards, Jokers and milestone backs passed");

  await read(() => {
    saveDiscoveredPowers(["aces_wild"]);
    localStorage.removeItem(COLLECTION_VIEWED_KEY);
  });
  await visit();
  await click("#home-collection-btn");
  await settled("collection");
  assert.deepEqual(await badges(), [true, ["crown"], ["yellow","black"]],
    "old saves should receive only the two newly introduced awards");
  await click(".item-tile[data-id=black]");
  await click(".item-tile[data-id=yellow]");
  await visit();
  assert.deepEqual(await badges(), [false, [], []]);

  // With both Daily attempts used, recommend levels the player can actually start.
  await read(() => {
    for (const deck of ["yellow", "orange"]) {
      saveBestScore(52, deck, 1);
      recordDeckLevelClear(deck, 1);
    }
  });
  await visit();
  assert.equal(await home(), "Beat Blue level 2!");
  await click(".home-intro");
  await settled("setup");
  assert.equal(await page.locator(".setup-level-card.active").getAttribute("data-level"), "2");
  await read(() => {
    for (const deck of ["blue", "green", "yellow", "orange"]) {
      for (const level of [2, 3, 4]) {
        saveBestScore(52, deck, level);
        recordDeckLevelClear(deck, level);
      }
    }
  });
  await visit();
  assert.equal(await home(), "Take on the Black deck!");
  await click(".home-intro");
  await settled("setup");
  assert.equal(await page.locator(".setup-deck-card.active").getAttribute("data-deck"), "black");
  assert.ok(await page.locator("#setup-start-btn").isEnabled());
  await read(() => recordRunStarted("black"));
  await visit();
  await page.clock.setFixedTime(new Date("2026-12-21T00:00:00Z"));
  await page.waitForFunction(() => document.querySelector(".home-intro").innerText === "Beat the Daily!");
  console.log("Old saves, higher levels, final deck and Daily rollover passed");
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await ({chromium, webkit})[engine].launch();
  try { await check(browser); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
