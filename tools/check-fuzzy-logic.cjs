// Use the local 52! server and an isolated Playwright profile.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;
(async () => {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport:{width:390, height:844}, isMobile:true, hasTouch:true });
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const cdp = (method, params = {}) => session.send(method, params);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const ev = expression => page.evaluate(expression);
  const until = expression => page.waitForFunction(expression, null, {timeout:10000});
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['*service-worker.js', '*supabase.co/*'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('hl_prototype_tutorial_completed_v1','1');` });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:5252/index.html?view=play&deck=blue&level=1' });
  await until(`typeof makeGuess === 'function' && document.readyState === 'complete'`);
  // The shell finishes mounting the game after its scripts become available.
  await until('document.body.dataset.appView === "play"');
  const reset = async (extra = '') => ev(`
    clearPendingRevealTimers(); clearPendingCheatChoiceTimer(); clearPendingPowerChoiceTimer();
    state = createEmptyState(); Object.assign(state, {
      devMode: true, gameOver: false, currentDeckKey: 'blue', currentLevelNumber: 1,
      metaProgression: 1000, runSeed: 'FUZZY-TEST', powers: [], cheats: [], message: '',
      deck: createDeck('FUZZY-TEST'),
    }); state.current = state.deck[0]; ${extra}; true`);

  const prepareCards = (values, extra = '') => reset(`
    state.deck=[${values.join(',')}].map((value,i)=>({id:'fuzzy_'+i,suit:SUITS[i%4],rank:String(value),value}));
    state.current=state.deck[0]; ${extra}`);
  const activate = `CHEATS.find(c=>c.id==='fuzzy_logic').use()`;
  const finishReveal = `clearPendingRevealTimers(); if(state.pendingRevealAnimation) finalizePendingReveal(state.pendingRevealAnimation); true`;

  // The real selection and use controls must discover, consume and activate it.
  await prepareCards([8,7,8,5,10], `state.devMode=false; state.pendingCheatOptions=[CHEATS.find(c=>c.id==='fuzzy_logic')]; state.cheatChoiceLockedUntil=0; render()`);
  await delay(150);
  assert.equal(await ev(`document.querySelector('#cheat-choice-list .pip-item text')?.textContent`), '±1');
  assert(await ev(`getLegendaryCheatOptions(100,'FUZZY-OFFER',true).some(c=>c.id==='fuzzy_logic')`));
  // Fuzzy Logic is still available before picking it.
  assert(await ev(`getEligibleCheatPool().some(c=>c.id==='fuzzy_logic')`));
  await ev(`recordItemsOffered('cheat',state.pendingCheatOptions); pickCheatFromChoice(0); render(); true`);
  assert(await ev(`hasCheatBeenDiscovered('fuzzy_logic')`));
  assert(await ev(`!getEligibleCheatPool(true).some(c=>c.id==='fuzzy_logic')`));
  await ev(`document.querySelector('#cheat-list [data-cheat-entry-id="fuzzy_logic"]').click(); true`);
  await until(`state.fuzzyLogicActive && !state.cheats.some(c=>c.id==='fuzzy_logic')`);
  const stats = await ev(`getItemUsageStat('cheat','fuzzy_logic')`);
  assert.equal(stats.offered, 1); assert.equal(stats.picked, 1); assert.equal(stats.used, 1);
  assert(await ev(`!getEligibleCheatPool(true).some(c=>c.id==='fuzzy_logic')`));
  assert(await ev(`getActiveEffectsTooltipPayload().description.includes('Fuzzy Logic')`));
  assert.equal(await ev(`shouldConsumeCheatAfterUse(CHEATS.find(c=>c.id==='fuzzy_logic'),${activate})`), false);

  for (const type of ['higher','lower']) {
    await ev(`makeGuess('${type}'); true`);
    assert.equal(await ev(`state.gameOver`), false);
    assert.equal(await ev(`state.pendingRevealAnimation.rescue.label`), 'Fuzzy Logic');
    assert.equal(await ev(`state.runDebugLog.filter(e=>e.type==='guess_resolved').at(-1)?.reason || ''`), 'fuzzy_logic');
    await ev(finishReveal);
  }
  assert.equal(await ev(`state.playerLog.filter(e=>e.detail.startsWith('Fuzzy Logic (Cheat) saved an incorrect')).length`), 2);
  assert.equal(await ev('state.fuzzyLogicActive'), true);
  console.log('PASS real offer/pick/use, usage stats, repeated ±1 saves, rescue animation, player/debug logs and active status.');

  // Effective comparisons, equal cards and gaps outside ±1.
  for (const [values, direction, extra, loss, saved] of [
    [[8,6,5,4], 'higher', '', true, false],
    [[8,10,5,4], 'lower', '', true, false],
    [[8,8,5,4], 'higher', '', false, false],
    [[8,9,5,4], 'higher', '', false, false],
    [[8,6,5,4], 'higher', 'state.currentValueModifier=-1', false, true],
    [[8,6,5,4], 'higher', 'state.nextCardValueModifier=1', false, true],
    [[1,13,5,4], 'lower', '', true, false],
  ]) {
    await prepareCards(values, `state.fuzzyLogicActive=true; ${extra}`);
    await ev(`makeGuess('${direction}'); true`);
    assert.equal(await ev('state.gameOver'), loss, JSON.stringify([values,extra]));
    assert.equal(await ev(`state.pendingRevealAnimation?.rescue?.label==='Fuzzy Logic'`), saved);
  }
  // A permanent save must preserve every finite fallback, including Queen->King.
  await prepareCards([12,13,5,4], `state.fuzzyLogicActive=true; state.cursedShieldArmed=true; state.cursedShieldCharges=2; state.insuranceLives=2; state.oneLifeLeftLives=2; state.killerQueenLives=2`);
  await ev(`makeGuess('lower'); true`);
  assert.deepEqual(await ev(`[state.cursedShieldCharges,state.insuranceLives,state.oneLifeLeftLives,state.killerQueenLives]`), [2,2,2,2]);
  console.log('PASS gap boundaries, equal/correct guesses, modified values, no Ace/King wrapping, and finite save priority.');

  await prepareCards([8,7,6,5], `state.fuzzyLogicActive=true; activateSaveScumCheckpoint()`);
  await ev(`state.fuzzyLogicActive=false; restoreSaveScumCheckpoint(); saveGameStateSnapshot(state); state=loadGameStateSnapshot(); true`);
  assert.equal(await ev('state.fuzzyLogicActive'), true);
  await ev(`clearArmedPowerEffects(); true`);
  assert.equal(await ev('state.fuzzyLogicActive'), false);
  assert(await ev(`getEligibleCheatPool().some(c=>c.id==='fuzzy_logic')`));
  await ev(`state.fuzzyLogicActive=true; startRunWithPower('balanced_nudges'); true`);
  assert.equal(await ev('state.fuzzyLogicActive'), false);
  console.log('PASS session snapshot, Save Scum, stripped-effects reset and fresh-run reset.');

  await ev(`window.appShellNavigate('collection',{type:'cheat'}); true`);
  await page.locator('#collection-body [data-id="fuzzy_logic"]').click();
  assert.equal(await page.locator('.collection-info h2').innerText(), 'Fuzzy Logic');
  assert.match(await page.locator('.collection-info .info-meta').innerText(), /legendary/i);
  assert.match(await page.locator('.collection-info .info-desc').innerText(), /rest of this run/);
  assert.equal(await page.locator('.collection-info .pip-item text').textContent(), '±1');
  console.log('PASS in-game collection name, Legendary rarity, rules and shield.');

  await cdp('Page.navigate', {url:'http://127.0.0.1:5252/cheat-index.html'});
  await until(`!!document.querySelector('[data-id="fuzzy_logic"][data-field="name"]')`);
  assert.equal(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="name"]').value`), 'Fuzzy Logic');
  assert.equal(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="rarity"]').value`), 'legendary');
  assert(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="description"]').value.includes('exactly 1')`));
  assert(await ev(`(async()=>{const csv=await(await fetch('cheat-catalog.csv')).text();return csv.includes('"fuzzy_logic","Fuzzy Logic","legendary"')})()`));
  console.log('PASS web catalog manager and canonical CSV.');
  assert.deepEqual(errors, []);
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => browser?.close());
