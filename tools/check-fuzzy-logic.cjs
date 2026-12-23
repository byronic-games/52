// Run with the local server on port 5252. Uses the real game in Chrome.
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let chrome, ws;
(async () => {
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--no-first-run', '--remote-debugging-port=9355',
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), '52-fuzzy-'))}`, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let browserError = '';
  chrome.stderr.on('data', data => { browserError += data; });
  let pages;
  for (let i = 0; i < 80; i++) {
    try { pages = await (await fetch('http://127.0.0.1:9355/json')).json(); break; }
    catch { await delay(100); }
  }
  assert(pages, 'Chrome unavailable: ' + browserError);
  ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => ws.onopen = resolve);
  let id = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id); pending.delete(message.id);
      message.error ? request.reject(message.error) : request.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result?.value;
  };
  const until = async expression => {
    for (let i = 0; i < 160; i++) { if (await ev(expression)) return; await delay(30); }
    throw Error('Timed out: ' + expression + '\n' + JSON.stringify(await ev(`({animation:state.cheatChoiceAnimating,options:state.pendingCheatOptions.map(c=>c?.id),flyout:document.getElementById('cheat-choice-flyout')?.outerHTML,held:state.cheats.map(c=>c.id)})`)));
  };
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['*service-worker.js', '*supabase.co/*'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('hl_prototype_tutorial_completed_v1','1');` });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:5252/index.html?view=play&deck=blue&level=1' });
  await until(`typeof makeGuess === 'function' && document.readyState === 'complete'`);
  // The shell finishes mounting the game after its scripts become available.
  await delay(1500);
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
  assert(await ev(`(()=>{const icon=document.querySelector('#cheat-choice-list [data-artwork="cheats/fuzzy_logic"]');return icon.textContent==='\u00b11'&&!icon.classList.contains('artist-art-loaded')&&getComputedStyle(icon).color!=='rgba(0, 0, 0, 0)'})()`));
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

  // Collection entries are paginated; locate and select the new Legendary.
  await ev(`window.appShellNavigate('collection',{type:'cheat'}); true`);
  await until(`document.querySelector('#collection-body .item-grid')`);
  for (let i=0;i<30;i++) {
    if(await ev(`!!document.querySelector('#collection-body [data-id="fuzzy_logic"]')`)) break;
    await ev(`document.getElementById('collection-next-page').click(); true`);
  }
  await ev(`document.querySelector('#collection-body [data-id="fuzzy_logic"]').click(); true`);
  assert.equal(await ev(`document.querySelector('.collection-info .info-title').textContent`), 'Fuzzy Logic');
  assert(await ev(`document.querySelector('.collection-info .info-meta').textContent.toLowerCase().includes('legendary')`));
  assert(await ev(`document.querySelector('.collection-info .info-desc').textContent.includes('rest of this run')`));
  await delay(200);
  assert(await ev(`(()=>{const el=document.querySelector('.collection-info .info-symbol');return el.textContent.trim()&&!el.classList.contains('artist-art-loaded')})()`));
  console.log('PASS in-game collection name, Legendary rarity, rules, usage and missing-art fallback.');

  await cdp('Page.navigate', {url:'http://127.0.0.1:5252/cheat-index.html'});
  await until(`!!document.querySelector('[data-id="fuzzy_logic"][data-field="name"]')`);
  assert.equal(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="name"]').value`), 'Fuzzy Logic');
  assert.equal(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="rarity"]').value`), 'legendary');
  assert(await ev(`document.querySelector('[data-id="fuzzy_logic"][data-field="description"]').value.includes('exactly 1')`));
  assert(await ev(`(async()=>{const csv=await(await fetch('cheat-catalog.csv')).text();return csv.includes('"fuzzy_logic","Fuzzy Logic","legendary"')})()`));
  console.log('PASS web catalog manager and canonical CSV.');
  assert.deepEqual(errors, []);
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { ws?.close(); chrome?.kill(); });
