// Run against tools/local-server.cjs. No real saves or online scores.
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const engine = process.argv[2] || "chromium";
const origin = "http://127.0.0.1:5252/";

async function check(browser) {
  const ctx = await browser.newContext({
    viewport: {width:320, height:568}, isMobile:true, hasTouch:true,
    serviceWorkers:"block", reducedMotion:"no-preference",
  });
  await ctx.route("**/*", route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(9000);
  const click = selector => page.locator(selector).click();
  const read = fn => page.evaluate(fn);
  const wait = fn => page.waitForFunction(fn);
  const openSettings = async () => {
    await click("#top-menu-btn");
    await click("#menu-settings-btn");
    await page.locator("#shell-settings-animated-backs").waitFor();
  };
  const closeSettings = async () => {
    await click("#shell-modal-close");
    await page.locator("#shell-modal").waitFor({state:"hidden"});
  };
  const toggle = "#shell-settings-animated-backs";
  const running = () => read(() => document.getAnimations().filter(a => a.id === "pip-idle").length);
  const preview = ".collection-info .album-art.is-back .pip-back";

  await page.goto(origin + "index.html?view=collection");
  await page.locator(preview).waitFor();
  await read(() => {
    localStorage.setItem(TUTORIAL_COMPLETED_KEY, "1");
    saveSoundEnabled(false);
  });
  const cards = await read(() => getIncludedCardBackCosmetics().map(item => item.id));
  assert.equal(cards.length, 32);
  // Use each real tile, including unowned backs. A preview must never spend XP,
  // unlock a design, or leave animations running on detached previews.
  for (const id of cards) {
    await click(`.back-grid [data-id="${id}"]`);
    const result = await page.locator(preview).evaluate(async el => {
      const image = el.querySelector("img");
      if (image) await image.decode();
      // The preview stamps in before its gesture. Measure only idle movement.
      el.getAnimations().filter(a => a.animationName === "stamp").forEach(a => a.finish());
      const moves = el.getAnimations({subtree:true}).filter(a => a.id === "pip-idle");
      const before = el.getBoundingClientRect();
      const changed = moves.some(a => {
        const part = a.effect.target;
        const style = () => getComputedStyle(part).transform + ":" + getComputedStyle(part).opacity;
        const normal = style();
        a.pause();
        const {delay,duration} = a.effect.getTiming();
        a.currentTime = delay + .39 * duration;
        return style() !== normal;
      });
      const after = el.getBoundingClientRect();
      return [
        changed, moves.every(a=>a.effect.target !== el && el.contains(a.effect.target)),
        before.width > 0 && before.width === after.width && before.height === after.height,
        loadExperience(), loadSelectedCardBackCosmetic(),
      ];
    });
    assert.deepEqual(result, [true,true,true,0,"classic"], id);
  }
  const hidden = await read(() => {
    const sample = document.createElement("div");
    sample.innerHTML = PipsBack.render(getCardBackCosmeticById("rocco_birthday"));
    document.body.append(sample);
    PipsFX.animateBack(sample);
    const count = sample.getAnimations({subtree:true}).filter(a=>a.id==="pip-idle").length;
    sample.remove();
    return count;
  });
  assert.ok(hidden > 0);
  console.log(engine, "all 32 shop previews and the hidden birthday back move.");
  await openSettings();
  assert.ok(await page.isChecked(toggle));
  await click(toggle);
  assert.equal(await running(), 0);
  assert.equal(await read(() => loadAnimatedBacks()), false);
  assert.equal(await read(() => PipsFX.reduced()), false);
  await closeSettings();
  await click('.back-grid [data-id="small_fry"]');
  assert.equal(await running(), 0);
  await page.goto(origin + "index.html");
  assert.equal(await read(() => loadAnimatedBacks()), false);
  await page.mouse.move(300,170);
  assert.equal(await read(() => document.querySelector(".hero-back .pip-look").style.transform), "");
  await read(() => PipsFX.animateBack(document.querySelector(".hero-back")));
  assert.equal(await running(), 0);
  await openSettings();
  assert.equal(await page.isChecked(toggle), false);
  await click(toggle);
  await click("#shell-settings-reduced-effects");
  assert.ok(await page.isChecked(toggle));
  assert.ok(await page.locator(".shell-settings-row .back-motion-hint").isVisible());
  await read(() => PipsFX.animateBack(document.querySelector(".hero-back")));
  assert.equal(await running(), 0);
  await click("#shell-settings-reduced-effects");
  await closeSettings();

  await read(() => {
    unlockCardBackCosmetic("small_fry");
    saveSelectedCardBackCosmetic("small_fry");
  });
  await page.reload();
  await wait(() => document.querySelector('.hero-back [data-gesture="tail"]')?.getAnimations().some(a=>a.id==="pip-idle"));
  await page.emulateMedia({reducedMotion:"reduce"});
  await wait(() => document.body.dataset.effects === "reduced");
  assert.equal(await running(), 0);
  assert.equal(await read(() => loadAnimatedBacks()), true);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await wait(() => document.body.dataset.effects === "full");
  console.log(engine, "off, reload, pointer tracking, independent reduced motion and home idle passed.");

  await click("#home-play-btn");
  await click("#setup-start-btn");
  await page.locator(".power-choice-card").first().click();
  await wait(() => state.current && !state.pendingRevealAnimation && !state.pendingPowerOptions.length && !state.powerChoiceAnimating);
  const continuity = await read(() => {
    const deck = document.getElementById("face-down-deck");
    const back = deck.firstElementChild;
    const random = state.runRandomState;
    PipsFX.animateBack(back);
    renderFaceDownDeck();
    const same = back === deck.firstElementChild;
    const rng = random === state.runRandomState;
    const active = back.getAnimations({subtree:true}).some(a=>a.id==="pip-idle");
    makeGuess(peekNext().value >= getCurrentEffectiveValue() ? "higher" : "lower");
    const flip = document.getElementById("reveal-overlay");
    return [same, rng, active, flip.firstElementChild === back,
      deck.firstElementChild !== back, deck.childElementCount];
  });
  assert.deepEqual(continuity,[true,true,true,true,true,1]);
  await wait(() => !state.pendingRevealAnimation);
  await openSettings();
  await click(toggle);
  await closeSettings();
  await read(() => PipsFX.animateBack(document.getElementById("face-down-deck")));
  assert.equal(await running(),0);
  await page.goto(origin+"settings.html");
  assert.equal(await page.isChecked("#settings-animated-backs"),false);
  await click("#settings-animated-backs");
  await page.goto(origin+"shop.html");
  await wait(() => document.querySelector(".shop-card-preview .pip-back")?.getAnimations({subtree:true}).some(a=>a.id==="pip-idle"));
  assert.deepEqual(errors,[]);
  console.log(engine, "deck gesture continuity, unaltered RNG, in-game switch and standalone shop passed.");
}

(async()=>{
  const browser = await ({chromium,webkit})[engine].launch();
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
