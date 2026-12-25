// With the local server running and Playwright installed, run
// node tools/test-gameplay.cjs [chromium|webkit]
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const origin = "http://127.0.0.1:5252";
const engine = process.argv[2] || "chromium";

async function check(browser) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true,
    serviceWorkers: "block",
  });
  await context.route("**/*", route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  const visit = route => page.goto(origin + "/index.html?view=" + route);
  const click = selector => page.locator(selector).first().click();
  const wait = predicate => page.waitForFunction(predicate);
  const read = fn => page.evaluate(fn);
  await page.clock.install({ time: new Date("2026-12-12T12:00:00Z") });
  await visit("home");
  await read(() => {
    saveProfileStats({ ...loadProfileStats(), runsStarted: 1 });
    localStorage.setItem(TUTORIAL_COMPLETED_KEY, "1");
    saveEffectsPreference("reduced");
  });
  await visit("daily");
  await click("#daily-play-btn");
  await wait(() => typeof state !== "undefined" && state.pendingPowerOptions.length && !state.powerChoiceRevealPending && Date.now() >= state.powerChoiceLockedUntil);
  await click(".power-choice-card");
  await wait(() => state.runMode === "daily" && !!state.dailyDateKey);
  const date = await read(() => state.dailyDateKey);

  // Select a safe first guess without consulting a live leaderboard.
  const first = await read(() => {
    const id = peekNext().id;
    makeGuess(peekNext().value >= getCurrentEffectiveValue() ? "higher" : "lower");
    return id;
  });
  await wait(() => !state.pendingRevealAnimation);
  const hand = () => read(() => [
    state.runSeed, state.current.id, state.index, state.deck.map(c => c.id),
    state.powers, state.nudgeUpCharges, state.nudgeDownCharges, state.streak,
    [...state.seenCardIds], state.cheats.map(c => c.id), loadProfileStats().runsStarted,
  ]);
  const original = await hand();
  assert.equal(original[1], first);
  await click("#top-home-btn");
  await click("#confirm-exit-confirm");
  await click("#home-daily-btn");
  await page.locator("#daily-play-btn").filter({ hasText: /resume/i }).waitFor();
  await click("#daily-play-btn");
  await wait(() => document.body.dataset.appView === "play" && state.index === 1);
  assert.deepEqual(await hand(), original);
  await page.reload();
  await wait(() => typeof state !== "undefined" && state.index === 1);
  assert.deepEqual(await hand(), original);
  console.log("Daily exit, resume and refresh passed");

  // Deliberately test a third correct reveal interrupted before the picker opens.
  await read(() => {
    state.streak = getCheatRewardThreshold() - 1;
    makeGuess(peekNext().value >= getCurrentEffectiveValue() ? "higher" : "lower");
  });
  await page.reload();
  await wait(() => typeof state !== "undefined" && state.pendingCheatOptions.length);
  assert.equal(await read(() => state.seenCardIds.has(state.current.id)), true);
  const offer = await read(() => state.pendingCheatOptions.map(item => item.id));
  await page.reload();
  await wait(() => typeof state !== "undefined" && state.pendingCheatOptions.length && Date.now() >= state.cheatChoiceLockedUntil);
  assert.deepEqual(await read(() => state.pendingCheatOptions.map(item => item.id)), offer);
  await read(() => pickCheatFromChoice(0));
  assert.equal(await read(() => state.index), 2);
  console.log("Interrupted reward passed");

  // Isolated loss with no rescue powers. Observe reduced motion throughout.
  await read(() => {
    state.powers = [];
    state.insuranceLives = 0;
    state.current = state.deck[state.index] = {id:"hearts_8", rank:"8", suit:"♥", value:8};
    state.deck[state.index + 1] = {id:"clubs_4", rank:"4", suit:"♣", value:4};
    window.flights = [];
    new MutationObserver(records => {
      for (const r of records) for (const el of r.addedNodes) {
        if (el.matches?.(".xp-fly-card,.xp-bonus-fly,.xp-cheat-fly")) flights.push(el.className);
      }
    }).observe(document.body, { childList:true });
    makeGuess("higher");
  });
  await wait(() => state.gameOverMessageReady);
  const checkLoss = () => read(() => {
    const el = document.querySelector("#game-over-detail");
    const box = el.getBoundingClientRect();
    return [el.innerText, box.height > 0 && getComputedStyle(el).opacity === "1",
      box.top >= document.querySelector("#current-card").getBoundingClientRect().bottom - 1,
      box.bottom <= document.querySelector("#restart-btn").getBoundingClientRect().top,
      getComputedStyle(document.querySelector("#face-down-deck")).animationName];
  });
  const loss = await checkLoss();
  assert.match(loss[0], /lower than/i);
  assert.deepEqual(loss.slice(1), [true, true, true, "none"]);
  await page.waitForTimeout(1100);
  assert.deepEqual(await read(() => flights), []);
  assert.equal(await read(() => document.body.dataset.appView), "play");
  await click("#restart-btn");
  await wait(() => document.body.dataset.appView === "daily");
  await visit("play&date=" + date);
  await wait(() => document.body.dataset.appView === "daily");
  assert.equal(await page.locator("#daily-play-btn").isVisible(), false);
  console.log("Reduced motion, visible loss and no replay passed");

  // A stale hand for another date must not unlock a new deal or a false Resume.
  await read(() => {
    const date = getCurrentDailyDateKey();
    const {seed, deck} = buildDailyRun(date, "hard");
    lockDailyAttempt(date, seed, "Test", "hard");
    localStorage.setItem(dailyCheckpointKey("hard"), JSON.stringify({
      runMode:"daily", dailyDateKey:"2026-12-11", dailyVariant:"hard", runSeed:seed, current:deck[0], deck,
    }));
  });
  await visit("play&date=" + date + "&variant=hard");
  await wait(() => document.body.dataset.appView === "daily");
  assert.equal(await page.locator("#daily-play-btn").isDisabled(), true);
  assert.match(await page.locator("#daily-play-status").innerText(), /unavailable/i);
  console.log("Mismatched saved Daily rejected");

  await visit("play&deck=blue&level=1");
  await wait(() => typeof state !== "undefined" && state.openingPreview);
  const trials = await read(() => {
    const outcomes = [];
    for (const variant of ["normal","hard"]) {
      const day = variant === "normal" ? "2026-12-02" : "2026-12-03";
      for (const level of [0,20,21]) {
        const {deck} = buildDailyRun(day,variant);
        Object.assign(state, {deck, index:0, current:deck[0], runMode:"daily", dailyVariant:variant,
          metaProgression:level, gameOver:false});
        const before = deck.map(c => c.id);
        maybeBiasUpcomingCardForNewPlayers();
        outcomes.push(deck.every((c,i) => c.id === before[i]));
      }
    }
    return outcomes;
  });
  assert.ok(trials.every(Boolean));
  console.log("Normal and Hard seeded order passed");

  // Use known cards to check the exact pre-flip and face-up states.
  await read(() => {
    window.testRun = (deckKey = "blue") => {
      appPrepareStandardRun(deckKey,1);
      state.pendingRunDeck = buildRunDeck("TEST-52", deckKey, 1);
      state.pendingRunDeck[0] = { id:"clubs_8", rank:"8", suit:"♣", value:8 };
      state.pendingRunDeck[1] = { id:"hearts_4", rank:"4", suit:"♥", value:4 };
      state.pendingOpeningCardRevealed = true;
      startRunWithPower("balanced_nudges");
      state.metaProgression = 25;
      render();
    };
    saveEffectsPreference("full");
    applyEffectsPreference();
    testRun();
    window.counters = () => ["seen-grid-label", "best-score", "nudge-down-count", "nudge-up-count"]
      .map(id => document.getElementById(id).innerText);
  });
  const counters = await read(() => {
    const before = window.counters();
    makeGuess("lower");
    render();
    return [before, window.counters(), state.pendingRevealAnimation.messageReleased];
  });
  assert.deepEqual(counters[0], counters[1]);
  assert.equal(counters[2],false);
  await wait(() => !state.pendingRevealAnimation);
  assert.match((await read(() => window.counters()))[0], /2\/52/);
  assert.equal(await read(() => state.nudgeDownCharges), 6);
  console.log("Reveal counters passed");

  await read(() => { testRun(); makeGuess("higher"); });
  await wait(() => state.gameOverMessageReady);
  const fullLoss = await checkLoss();
  assert.match(fullLoss[0], /lower than/i);
  assert.deepEqual(fullLoss.slice(1, 4), [true, true, true]);
  assert.equal(await read(() => getDeckCompletionExperienceBonus()), 0);
  console.log("Full motion loss and no clear bonus passed");

  const anchor = await read(() => {
    testRun();
    state.powers = ["insurance", "aces_wild"];
    state.insuranceLives = 1;
    render();
    window.appShellRefreshTopBar();
    const shield = document.querySelector(".top-power-stack-item").getBoundingClientRect();
    const result = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        const token = document.querySelector(".rescue-token");
        if (!token) return;
        observer.disconnect();
        resolve([parseFloat(token.style.left)+14, parseFloat(token.style.top)+14,
          shield.left + shield.width/2, shield.top + shield.height/2]);
      });
      observer.observe(document.body,{childList:true});
      setTimeout(() => resolve([]), 1600);
    });
    makeGuess("higher");
    return result;
  });
  assert.ok(anchor.length && anchor[0] > 0 && anchor[1] > 0, JSON.stringify(anchor));
  assert.ok(Math.abs(anchor[0]-anchor[2]) < 1 && Math.abs(anchor[1]-anchor[3]) < 1);
  await wait(() => !state.pendingRevealAnimation);
  assert.deepEqual(await read(() => [state.gameOver,state.insuranceLives]),[false,0]);
  console.log("Insurance source passed");

  const nudge = await read(() => {
    testRun();
    useNudgeCharge("down");
    const blocked = document.getElementById("lower-btn").disabled;
    makeGuess("lower");
    return [blocked, state.index, getCurrentEffectiveValue()];
  });
  assert.deepEqual(nudge, [true,0,7]);
  await wait(() => !document.getElementById("higher-btn").disabled);
  assert.match(await page.locator("#current-card").getAttribute("aria-label"), /7♣/);
  await wait(() => !state.currentNudgeAnimation);
  await page.emulateMedia({reducedMotion:"reduce"});
  await wait(() => document.body.dataset.effects === "reduced");
  await read(() => useNudgeCharge("down"));
  assert.match(await page.locator("#current-card").getAttribute("aria-label"), /6♣/);
  console.log("Nudge display and input lock passed");

  for (const key of ["yellow","orange"]) {
    for (const lastJoker of [false,true]) {
      const result = await page.evaluate(async ([key,lastJoker]) => {
        testRun(key);
        const joker = createYellowJokerCard(getYellowJokerPool()[0], "test");
        const deck = createDeck("FULL-RUN");
        deck.splice(lastJoker ? 52 : 5, 0, joker);
        Object.assign(state, {deck,index:51,current:deck[51],correctAnswers:lastJoker ? 51 : 50,
          seenCardIds:new Set(deck.slice(0,-1).filter(c => !isJokerCard(c)).map(c=>c.id)),
          victoryPromptShown:true});
        state.gridCardIds = new Set(state.seenCardIds);
        state.experienceMilestonesAwarded = new Set(Array.from({length:53},(_,i)=>String(i)));
        render();
        const xp = loadExperience();
        makeGuess(peekNext().value > state.current.value ? "higher" : "lower");
        await new Promise(resolve => setTimeout(resolve, 200));
        awardExperienceForCurrentRun();
        return [state.deckCleared, state.seenCardIds.size, getCurrentDeckTargetCount(),
          getDeckCompletionExperienceBonus(), loadExperience()-xp, window.counters()[0],
          document.querySelector(".victory-crown")?.getAttribute("aria-label") || null];
      },[key,lastJoker]);
      assert.deepEqual(result.slice(0,5),[true,52,52,100,152],JSON.stringify(result));
      assert.match(result[5], /52\/52/);
      assert.equal(result[6], key === "orange" ? "Orange Crown" : "Yellow Crown");
    }
  }
  console.log("Yellow and Orange clears with playing card or Joker last passed");

  // Black bypasses the Power picker and deals its own first card.
  await read(() => testRun("black"));
  await wait(() => !state.pendingRevealAnimation);
  await read(() => {
    const deck = createDeck("BLACK-CLEAR");
    Object.assign(state, {deck,index:50,current:deck[50],correctAnswers:50,
      seenCardIds:new Set(deck.slice(0,51).map(c=>c.id))});
    state.gridCardIds = new Set(state.seenCardIds);
    render();
    makeGuess(peekNext().value >= state.current.value ? "higher" : "lower");
  });
  await page.locator(".coronation").waitFor();
  assert.deepEqual(await read(() => [state.deckCleared, state.currentDeckKey, state.powers.length,
    getLocalCrownSnapshot().blackCleared, document.querySelector(".victory-crown")?.getAttribute("aria-label")]),
    [true, "black", 0, true, "Black Crown"]);
  await click(".coronation button");
  assert.equal(await page.locator(".coronation, #app-root[inert]").count(), 0);
  console.log("Black Crown victory and return to results passed");

  assert.deepEqual(errors, []);
}
(async () => {
  const browser = await ({ chromium, webkit })[engine].launch();
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
