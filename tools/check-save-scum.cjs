// Run with the local server on port 5252. Uses the real game in Chrome.
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let chrome, ws;
(async () => {
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--no-first-run', '--remote-debugging-port=9353',
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), '52-rewind-'))}`, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let browserError = '';
  chrome.stderr.on('data', data => { browserError += data; });
  let pages;
  for (let i = 0; i < 80; i++) {
    try { pages = await (await fetch('http://127.0.0.1:9353/json')).json(); break; }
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
      metaProgression: 1000, runSeed: 'REWIND-TEST', powers: [], cheats: [], message: '',
      deck: createDeck('REWIND-TEST'),
    }); state.current = state.deck[0]; ${extra}; true`);

  // Exercise the actual offer paths and chance effects on both sides of a reload.
  for (const deck of ['blue', 'green']) {
    await reset(`state.currentDeckKey='${deck}'; ${deck === 'green' ? 'Array.from({length:17},()=>getRunRandom());' : ''} activateSaveScumCheckpoint()`);
    const branch = `(()=>{
      const offers=[];
      for(let i=0;i<8;i++) {
        offerCheatChoice(); offers.push(state.pendingCheatOptions.map(c=>c.id));
        state.pendingCheatOptions=[];
      }
      return {offers, powers:getRandomPowerOptions(3).map(p=>p.id),
        rolls:Array.from({length:24},()=>rollErraticNudgeAmount()),
        state:state.runRandomState, deck:state.deck.map(c=>c.id)};
    })()`;
    const before = await ev(branch);
    await ev(`state.gameOver=true; armSaveScumReload(); restoreSaveScumCheckpoint(); true`);
    // Rendering randomness must have no effect on replayed gameplay.
    await ev(`Array.from({length:100},()=>Math.random()); true`);
    const after = await ev(branch);
    assert.deepEqual(after, before, deck + ' reload replay');
    assert.equal(await ev('state.saveScumArmed'), false);
  }
  console.log('PASS checkpoint replay: repeated Blue/Green cheat offers, power options, chance rolls and deck; Save Scum consumed.');

  await reset(`state.runMode='daily'`);
  assert(await ev(`(()=>{
    const cursor=state.runRandomState;
    const first=getRandomCheatOptions(3,'DAILY-FIXED',true).map(c=>c.id);
    const second=getRandomCheatOptions(3,'DAILY-FIXED',true).map(c=>c.id);
    return JSON.stringify(first)===JSON.stringify(second)&&state.runRandomState===cursor;
  })()`));

  await reset(`state.deck=[{id:'spades_8',suit:SUITS[3],rank:'8',value:8},{id:'hearts_3',suit:SUITS[2],rank:'3',value:3},...state.deck.filter(c=>c.value!==8&&c.value!==3)]; state.current=state.deck[0]; activateSaveScumCheckpoint()`);
  const expectedOffer = await ev(`getRandomCheatOptions(3).map(c=>c.id)`);
  await ev(`makeGuess('higher'); true`);
  assert.equal(await ev(`state.gameOver && state.saveScumPendingContinue`), true);
  await ev(`restoreSaveScumCheckpoint(); true`);
  assert.deepEqual(await ev(`getRandomCheatOptions(3).map(c=>c.id)`), expectedOffer);
  console.log('PASS actual Game Over/reload replays the next offer; explicit Daily seeds do not advance gameplay randomness.');

  // A losing Higher comparison saved by a cheat, a power, and automatic protection.
  for (const [setup, label, kind] of [
    ['state.cursedShieldArmed=true; state.cursedShieldCharges=1', 'Cursed Shield', 'Cheat'],
    ['state.insuranceLives=1', 'Insurance', 'Power'],
    ['state.lucky7Armed=true', 'Lucky 7', 'Cheat'],
    ['state.konamiAutoCorrectRemaining=4', 'Konami Code', 'Cheat'],
  ]) {
    await reset(`state.deck=[{id:'spades_8',suit:SUITS[3],rank:'8',value:8},{id:'hearts_3',suit:SUITS[2],rank:'3',value:3},...state.deck.filter(c=>c.value!==8&&c.value!==3)]; state.current=state.deck[0]; ${setup}`);
    await ev(`makeGuess('higher'); true`);
    const saved = await ev(`state.playerLog.filter(e=>e.detail.includes('saved an incorrect'))`);
    assert.equal(saved.length, 1, label);
    assert(saved[0].detail.includes(`${label} (${kind}) saved an incorrect Higher guess.`), JSON.stringify(saved));
    assert.equal(await ev('state.gameOver'), false);
  }
  await reset(`state.deck=[{id:'spades_8',suit:SUITS[3],rank:'8',value:8},{id:'hearts_3',suit:SUITS[2],rank:'3',value:3},...state.deck.filter(c=>c.value!==8&&c.value!==3)]; state.current=state.deck[0]; state.cursedShieldArmed=true; state.cursedShieldCharges=1`);
  await ev(`makeGuess('lower'); true`);
  assert.equal(await ev(`state.playerLog.filter(e=>e.detail.includes('saved an incorrect')).length`), 0);
  console.log('PASS dedicated saved-guess logs name the Cheat/Power; naturally correct guesses do not produce save entries.');

  for (const [width, height] of [[390,844], [1280,900]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await reset(`state.pendingCheatOptions=['above_9','below_5','mid_range'].map(id=>CHEATS.find(c=>c.id===id)).filter(Boolean); state.cheatChoiceLockedUntil=0; render()`);
    await delay(500);
    await ev(`beginCheatChoiceSelection(0,document.querySelector('#cheat-choice-list button')); true`);
    await until(`document.getElementById('cheat-choice-flyout').classList.contains('is-moving')`);
    const flight = await ev(`(()=>{const f=document.getElementById('cheat-choice-flyout'); return {left:f.style.left,top:f.style.top,transform:f.style.transform,properties:getComputedStyle(f).transitionProperty,animations:f.getAnimations().map(a=>a.transitionProperty)};})()`);
    assert(flight.transform.includes('translate3d'), JSON.stringify(flight));
    assert(!/left|top/.test(flight.properties), JSON.stringify(flight));
    assert(flight.animations.every(p=>p==='transform'||p==='opacity'), JSON.stringify(flight));
    await until(`state.cheatChoiceAnimating===null`);
    assert(await ev(`state.cheats.some(c=>c.id==='above_9')`));
    assert(await ev(`document.getElementById('cheat-choice-flyout').classList.contains('hidden')`));
    console.log('PASS compositor flight and selection completion at', width + 'x' + height);
  }
  assert.deepEqual(errors, []);
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { ws?.close(); chrome?.kill(); });
