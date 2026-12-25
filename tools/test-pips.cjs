// With the local server running and Playwright installed:
// node tools/test-pips.cjs [chromium|webkit]
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const origin = "http://127.0.0.1:5252";
const engine = process.argv[2] || "chromium";

async function check(browser) {
  const context = await browser.newContext({
    viewport: {width: 320, height: 568}, hasTouch: true, isMobile: true,
    reducedMotion: "no-preference", serviceWorkers: "block",
  });
  await context.route("**/*", route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(7000);
  const read = fn => page.evaluate(fn);
  const wait = fn => page.waitForFunction(fn);
  const click = selector => page.locator(selector).first().click();
  const visit = view => page.goto(origin + "/index.html?view=" + view);
  const step = n => page.waitForFunction(n =>
    document.querySelector("#tutorial-overlay:not(.hidden) #tutorial-progress")?.innerText === "Step " + n + " / 8", n);

  await visit("home");
  await read(() => saveSoundEnabled(false));
  const art = await read(() => {
    const errors = [];
    const faces = new Set();
    const host = document.createElement("div");
    for (const suit of SUITS) {
      for (const {r, v} of RANKS) {
        const markup = Pips.face(r, suit);
        host.innerHTML = markup;
        faces.add(markup);
        const face = host.firstElementChild;
        const indices = Array.from(host.querySelectorAll("text"), el => el.textContent);
        const flipped = face.querySelectorAll('g[transform^="rotate(180"]');
        const spots = face.querySelectorAll(".pip-spot");
        if (face.dataset.suit !== suit || indices.join() !== [r,r].join() || !flipped[0]?.querySelector("text") ||
            (v === 1 && face.querySelectorAll("path").length !== 3) ||
            (v >= 2 && v <= 10 && (spots.length !== v || !face.querySelector('.pip-spot path[transform*="scale(-"]'))) ||
            (v > 10 && flipped.length !== 2)) errors.push(r + suit);
      }
    }
    const backs = getIncludedCardBackCosmetics();
    const items = [...CHEATS, ...POWERS, ...YELLOW_JOKERS].filter(item => item.included !== false);
    const badges = new Set(items.map(item => PipsItem.draw(item.id)));
    return [
      errors, faces.size, backs.length, new Set(backs.map(PipsBack.render)).size,
      backs.filter(item => item.goal).length, items.length, badges.size, badges.has(PipsItem.draw("?")),
    ];
  });
  assert.deepEqual(art, [[], 52, 32, 32, 13, 129, 129, false]);
  console.log("All faces, backs and collectible badges passed");

  await click("#home-play-btn");
  await click("#setup-start-btn");
  await step(1);
  assert.equal(await read(() =>
    [...document.querySelectorAll(".power-choice-card")].every(btn => btn.querySelector(".choice-new") !== null)
  ), true, "first Power offers should be marked New");
  const firstPower = await read(() => state.pendingPowerOptions[0].id);
  await click(".power-choice-card");
  await wait(() => {
    const canvas = document.querySelector("#pip-particles");
    return document.querySelector(".pip-find .pip-item") && !canvas.hidden &&
      canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some(v => v);
  });
  await step(2);
  assert.deepEqual(await page.evaluate(id => {
    const {offered, picked} = getItemUsageStat("power", id);
    return [offered, picked, getCollectedItemIds("power").size];
  }, firstPower), [1, 1, 1]);
  await page.keyboard.press("ArrowUp");
  assert.equal(await read(() => state.index), 0, "tutorial must block early keyboard guesses");
  await click("#tutorial-next-btn");
  await step(3);
  await click("#higher-btn");
  await step(4);
  await click("#tutorial-next-btn");
  await step(5);
  await click("#lower-btn");
  await wait(() => state.index === 2 && !state.pendingRevealAnimation);
  await read(() => {
    window.previewStarts = 0;
    document.addEventListener("animationstart", event => {
      if (event.target.matches(".cheat-feature .pip-item")) window.previewStarts++;
    });
  });
  await click("#higher-btn");
  await step(6);
  await wait(() => document.querySelector("#collect-cheat-btn:enabled"));
  assert.deepEqual(await read(() => {
    const first = document.querySelector(".cheat-feature .pip-item");
    const button = document.querySelector(".cheat-choice-card");
    render();
    renderCheatChoice();
    return [window.previewStarts, first === document.querySelector(".cheat-feature .pip-item"),
      button === document.querySelector(".cheat-choice-card"),
      document.querySelectorAll(".cheat-choice-card .choice-new").length === state.pendingCheatOptions.length];
  }), [1, true, true, true], "unlocking and repainting an offer must leave the same preview in place");
  const picked = await read(() => state.pendingCheatOptions.at(-1).id);
  await click(".cheat-choice-card:last-child");
  await wait(() => window.previewStarts === 2);
  await click("#collect-cheat-btn");
  await step(7);
  await click("#tutorial-next-btn");
  await step(8);
  await click("#tutorial-next-btn");
  await wait(() => !state.cheatChoiceAnimating && document.querySelector("#tutorial-overlay.hidden"));
  assert.equal(await read(() => window.previewStarts), 2, "collecting must not replay the preview");
  assert.deepEqual(await page.evaluate(id => [
    state.index, state.gameOver, loadProfileStats().totalCorrectGuesses, loadOwnedCardBackCosmetics(),
    getItemUsageStat("cheat", id).picked, getCollectedItemIds("cheat").has(id),
  ], picked), [3, false, 3, ["classic", "blush"], 1, true]);
  await page.locator(".pip-back-notice").waitFor();
  console.log("First deal, tutorial, live particles and Blush unlock passed");

  await page.emulateMedia({reducedMotion:"reduce"});
  await wait(() => document.body.dataset.effects === "reduced");
  await click("#top-home-btn");
  await click("#confirm-exit-confirm");
  await click("#home-collection-btn");
  await page.locator(".album-open").waitFor();
  assert.deepEqual(await read(() =>
    [...document.querySelectorAll(".collection-tabs .new-flash")].map(el => el.parentNode.dataset.type)
  ), ["back", "cheat", "power"]);
  const tile = id => click('#collection-body .item-tile[data-id="' + id + '"]');
  await tile("blush");
  assert.equal(await page.locator('.collection-tabs [data-type="back"] .new-flash').count(), 0);
  await click(".album-equip");
  assert.equal(await read(() => loadSelectedCardBackCosmetic()), "blush");
  assert.deepEqual(await read(() => {
    saveExperience(7);
    return [equipCardBack("eclipse"), equipCardBack("daisy"), loadExperience()];
  }), [false, false, 7]);
  await read(() => saveExperience(8));
  await tile("daisy");
  await click(".album-equip");
  assert.deepEqual(await read(() => [equipCardBack("daisy"), loadExperience(), loadSelectedCardBackCosmetic()]), [true, 0, "daisy"]);
  await visit("home");
  assert.equal(await read(() => {
    const expected = document.createElement("div");
    expected.innerHTML = PipsBack.render(getCardBackCosmeticById("daisy"));
    return document.querySelector(".hero-back svg").isEqualNode(expected.firstElementChild);
  }), true);
  await click("#home-play-btn");
  await click("#setup-start-btn");
  await click(".power-choice-card");
  await wait(() => state.current && !state.pendingPowerOptions.length && !state.pendingRevealAnimation);
  assert.deepEqual(await read(() => [
    document.getElementById("face-down-deck").dataset.design, document.getElementById("pip-particles").hidden,
    document.querySelector(".pip-find") === null,
  ]), ["daisy", true, true]);
  console.log("Buying, equipping, reloading and reduced motion passed");

  // A second game in the same tab must ignore the previous deal's input.
  await read(() => { document.getElementById("run-seed-input").value = "PREVIOUS"; });
  await click("#top-home-btn");
  await click("#confirm-exit-confirm");
  await page.locator(".home-view.active").waitFor();
  assert.equal(await page.locator("#run-seed-input").count(), 0);
  await click("#home-play-btn");
  await click("#setup-start-btn");
  await wait(() => typeof state !== "undefined" && state.pendingPowerOptions.length && !state.powerChoiceRevealPending);
  assert.notEqual(await read(() => state.pendingRunSeed), "PREVIOUS");

  // Import a profile from before milestone backs existed.
  await read(() => {
    unlockCardBackCosmetic("midnight_stars");
    saveSelectedCardBackCosmetic("midnight_stars");
    saveDeckWins({blue:1, green:1, yellow:1, orange:1, black:1});
    localStorage.setItem(PROFILE_STATS_KEY, JSON.stringify({
      runsStarted:20, dailyAttempts:7, dailyClears:1, totalCorrectGuesses:520,
    }));
    saveDiscoveredSet(DISCOVERED_CHEATS_KEY, CHEATS.slice(0,10).map(c => c.id));
    saveDiscoveredSet(DISCOVERED_POWERS_KEY, POWERS.slice(0,5).map(p => p.id));
    saveDiscoveredSet(DISCOVERED_JOKERS_KEY, [YELLOW_JOKERS[0].id]);
    saveExperience(1234567);
  });
  await visit("collection");
  await page.locator("#collection-body .back-grid").waitFor();
  assert.deepEqual(await read(() => [
    getIncludedCardBackCosmetics().filter(c => c.goal && !isCardBackCosmeticOwned(c.id)).map(c => c.id),
    grantEarnedCardBacks().length, loadSelectedCardBackCosmetic(), loadExperience(),
  ]), [[], 0, "midnight_stars", 1234567]);
  await click("#top-home-btn");
  await click("#home-play-btn");
  await page.locator("#setup-start-btn").waitFor();
  assert.equal(await read(() => {
    const bar = document.querySelector(".app-topbar");
    return bar.scrollWidth <= bar.clientWidth + 1;
  }), true);
  console.log("Legacy saves, milestone grants and small-screen header passed");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await visit("play&deck=blue&level=1");
  await wait(() => typeof state !== "undefined" && state.openingPreview);
  await read(() => {
    appPrepareStandardRun("blue", 1);
    state.pendingRunDeck = buildRunDeck("P29222", "blue", 1);
    state.pendingOpeningCardRevealed = true;
    startRunWithPower("balanced_nudges");
    state.metaProgression = 100;
    state.cheats = ["one_life_left", "the_river", "swap"].map(id => CHEATS.find(c => c.id === id));
    render();
  });
  assert.deepEqual(await read(() => [
    document.querySelector(".pip-call .call-label")?.textContent,
    state.playerLog[0].detail.includes(state.runSeed),
    state.playerLog[0].detail.includes("nudge_engine"),
  ]), ["Balanced Nudges ready!", true, false]);
  // Sample the composed CSS motion at fixed fractions, independent of the frame rate.
  for (const fast of [true, false]) {
    const distance = await page.evaluate(fast => {
      saveFastRevealEnabled(fast);
      applyEffectsPreference();
      const center = el => {
        const r = el.getBoundingClientRect();
        return r.left + r.width / 2;
      };
      const layer = document.createElement("div");
      layer.className = "reveal-overlay";
      document.querySelector(".play-stack-next .card-slot").appendChild(layer);
      const target = document.getElementById("current-card");
      const start = center(layer), end = center(target);
      setRevealSlideOffset(layer, target);
      layer.classList.add("reveal-slide-over");
      const animations = layer.getAnimations();
      const positions = Array.from({length:21}, (_, i) => {
        for (const anim of animations) anim.currentTime = getRevealTiming().slide * i / 20;
        return (start - center(layer)) / (start - end);
      });
      layer.remove();
      return positions;
    }, fast);
    assert.ok(distance.every((x, i) => !i || x > distance[i - 1]), "slide must never reverse direction");
    assert.ok(distance[9] - distance[7] > .1 && distance[11] - distance[9] > .1, "slide must not brake midway");
    assert.ok(Math.abs(1 - distance[20]) < .001, "slide should finish at the exact card position");
  }
  console.log("Smooth slide at both speeds passed");

  const play = id => click('#cheat-list [data-cheat-entry-id="' + id + '"]');
  await play("one_life_left");
  await wait(() => document.querySelector('.cheat-play[data-effect="guard"] .play-token'));
  assert.equal(await read(() => state.oneLifeLeftLives), 1);
  await wait(() => !document.querySelector(".cheat-play"));
  assert.equal(await page.locator('#current-card [data-badge="one_life_left"]').count(), 1);
  await play("the_river");
  await wait(() => document.querySelectorAll(".pip-call .call-value").length === 5);
  assert.equal(await read(() => {
    const reported = state.message.split(": ")[1].split(", ");
    return [...document.querySelectorAll(".pip-call .call-value")].every((el,i) => el.textContent === reported[i]);
  }), true, "the clue must preserve the shuffled result");
  await click(".pip-call");
  await wait(() => document.querySelector("#game-log-modal:not(.hidden)"));
  const log = await page.locator(".run-log-entry p").first().innerText();
  assert.match(log, /Played The River/);
  assert.equal(log.match(/The River/g).length, 1);
  await click("#log-close-icon-btn");
  await page.emulateMedia({reducedMotion:"reduce"});
  await wait(() => document.body.dataset.effects === "reduced");
  const next = await read(() => peekNext().id);
  await play("swap");
  assert.deepEqual(await read(() => [state.current.id, document.querySelector(".cheat-play"),
    document.querySelectorAll('.pip-call[data-effect="swap"] .call-value').length]), [next, null, 2]);
  console.log("Protection stickers, clues, log and reduced motion swap passed");

  await page.emulateMedia({reducedMotion:"no-preference"});
  await wait(() => document.body.dataset.effects === "full");
  const rescue = await read(() => {
    const correct = peekNext().value > getCurrentEffectiveValue() ? "higher" : "lower";
    makeGuess(correct === "higher" ? "lower" : "higher");
    return !!document.querySelector('#current-card [data-badge="one_life_left"]');
  });
  assert.ok(rescue, "spending a life must not give away the result during the flip");
  await wait(() => document.querySelector(".rescue-token .pip-item"));
  await wait(() => !state.pendingRevealAnimation);
  assert.deepEqual(await read(() => [state.oneLifeLeftLives, state.gameOver,
    document.querySelector('#current-card [data-badge="one_life_left"]'),
    document.querySelector(".pip-call")?.dataset.item]), [0, false, null, "one_life_left"]);
  console.log("Extra life rescue passed");

  assert.deepEqual(await read(() => {
    state.rongActive = true;
    state.cheats = [CHEATS.find(c => c.id === "higher_the_better")];
    render();
    document.querySelector('[data-cheat-entry-id="higher_the_better"]').click();
    const prompt = document.querySelector(".call-label").textContent;
    const index = state.index;
    makeGuess("higher");
    state.rongActive = false;
    return [prompt, index === state.index, document.querySelector(".call-label").textContent];
  }), ["Tap Lower to call Higher", true, "Tap Lower to call Higher"]);

  const offers = await read(() => {
    const items = CHEATS.filter(c => c.included && !getItemUsageStat("cheat", c.id).offered &&
      !getCollectedItemIds("cheat").has(c.id)).slice(0, 3);
    recordItemsOffered("cheat", [items[1]]);
    const pick = getRandomCheatOptions;
    getRandomCheatOptions = () => items;
    const markers = () => Array.from(document.querySelectorAll(".cheat-choice-card"),
      button => !!button.querySelector(".choice-new"));
    offerCheatChoice();
    const first = markers();
    const logged = state.playerLog.some(entry => entry.detail.startsWith("Unlocked: "));
    const hidden = getComputedStyle(document.querySelector("#run-message-row")).visibility;
    offerCheatChoice();
    getRandomCheatOptions = pick;
    return [first, markers(), logged, hidden];
  });
  assert.deepEqual(offers, [[true, false, true], [false, false, false], true, "hidden"]);
  console.log("Mixed offers, repeat offers and unlock list passed");
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await ({chromium, webkit})[engine].launch();
  try { await check(browser); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
