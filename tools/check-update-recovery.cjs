// Run with the local server on port 5252. Uses the real game in Chrome.
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let chrome, ws;
(async () => {
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--no-first-run', '--remote-debugging-port=9357',
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), '52-recovery-'))}`, 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let browserError = '';
  chrome.stderr.on('data', data => { browserError += data; });
  let pages;
  for (let i = 0; i < 80; i++) {
    try { pages = await (await fetch('http://127.0.0.1:9357/json')).json(); break; }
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
    for (let i = 0; i < 400; i++) { if (await ev(expression)) return; await delay(50); }
    throw Error('Timed out: ' + expression);
  };
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
  const base = 'http://127.0.0.1:5252/';
  const offline = enabled => cdp('Network.emulateNetworkConditions', {offline:enabled,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  const block = patterns => cdp('Network.setBlockedURLs', {urls:['*supabase.co/*',...patterns]});
  const go = page => cdp('Page.navigate', {url:base+page});
  const seeded = {
    hl_prototype_experience:'75539', hl_prototype_meta_progression:'1000',
    hl_prototype_profile_stats:JSON.stringify({runsStarted:12,dailyAttempts:4}),
    hl_prototype_daily_player_id:'EXISTING-PLAYER', hl_prototype_hero_name:'Existing Player',
    hl_prototype_daily_attempts_local:JSON.stringify({'2026-10-20':{dateKey:'2026-10-20',playerId:'EXISTING-PLAYER',completed:true,cardsCleared:43,score:4300}}),
    hl_prototype_deck_level_clears:JSON.stringify({'blue|1':1,'green|1':1}),
    hl_prototype_card_back_status:JSON.stringify({'spades_A':{tornCorner:true}}),
    hl_prototype_cheat_unlocks:JSON.stringify({save_scum:{discovered:true}}),
    hl_prototype_card_back_cosmetics:JSON.stringify(['classic','rocco_birthday']),
    hl_prototype_selected_card_back_cosmetic:'rocco_birthday',
    hl_prototype_tutorial_completed_v1:'1', oll_52_sound_enabled_v1:'false',
    unrelated_application_key:'KEEP THIS TOO',
  };
  await cdp('Page.addScriptToEvaluateOnNewDocument', {source:`
    if(!localStorage.getItem('__recovery_fixture')) {
      for(const [k,v] of Object.entries(${JSON.stringify(seeded)})) localStorage.setItem(k,v);
      localStorage.setItem('__recovery_fixture','1');
      sessionStorage.setItem('preserve_session','existing snapshot/session data');
    }`});
  const checkProgress = async () => {
    for (const [key,value] of Object.entries(seeded)) {
      assert.equal(await ev(`localStorage.getItem(${JSON.stringify(key)})`), value, key);
    }
    assert.equal(await ev(`sessionStorage.getItem('preserve_session')`), 'existing snapshot/session data');
  };

  await block(['*service-worker.js']);
  await go('index.html');
  await until(`document.querySelector('.home-view.active') && typeof appShellNavigate==='function'`);
  await ev(`window.__realPlayerId=getOrCreateDailyPlayerId; getOrCreateDailyPlayerId=()=>{throw Error('fixture: incompatible Daily dependency')}; appShellNavigate('daily'); true`);
  await until(`!!document.getElementById('game-load-recovery')`);
  const screenshot=await cdp('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(__dirname,'../artwork/verification-update-recovery-mobile.png'),Buffer.from(screenshot.data,'base64'));
  assert.equal(await ev(`document.querySelector('.app-views').classList.contains('is-fading-out')`), false);
  assert(await ev(`document.getElementById('game-repair-link').href.endsWith('/repair.html')`));
  await ev(`getOrCreateDailyPlayerId=window.__realPlayerId;appShellNavigate('home');true`);
  await until(`document.querySelector('.home-view.active')&&!document.getElementById('game-load-recovery')`);
  await ev(`window.__realBoard=fetchDailyLeaderboard;fetchDailyLeaderboard=()=>new Promise(()=>{});appShellNavigate('daily');true`);
  await until(`document.querySelector('[data-view="daily"].active')&&document.getElementById('daily-play-btn')&&!document.querySelector('.app-views.is-fading-out')`);
  assert.equal(await ev(`document.querySelector('.app-views').classList.contains('is-fading-out')`), false);
  await ev(`fetchDailyLeaderboard=window.__realBoard;appShellNavigate('home');true`);
  await block(['*service-worker.js','*game.html*']);
  await ev(`appShellNavigate('play',{date:getCurrentDailyDateKey()});true`);
  await until(`!!document.getElementById('game-load-recovery')`);
  assert.equal(await ev(`document.querySelector('.app-views').classList.contains('is-fading-out')`), false);
  await checkProgress();
  console.log('PASS incompatible Daily dependency and failed game fetch show recovery; stalled leaderboard does not hide Daily; progress kept.');

  await block(['*service-worker.js','*js/app-shell.js*']);
  await go('index.html');
  await until(`!!document.getElementById('game-load-recovery')`);
  await checkProgress();
  console.log('PASS recovery still opens when the shell script itself fails.');

  // Install the actual worker. A missing image must not block the code update.
  await block(['*images/SmallCards/Joker2.png*']);
  await go('index.html');
  await until(`!!document.querySelector('.home-view.active')`);
  await ev(`window.__firstInstallMarker=true;true`);
  await until(`!!navigator.serviceWorker.controller`);
  assert.equal(await ev('window.__firstInstallMarker'), true, 'first install must not force-reload the page');
  await ev(`(async()=>{
    const names=await caches.keys(); const name=names.find(n=>n.startsWith('byronic-52-'));
    window.__releaseCache=name;
    const cache=await caches.open(name);
    await cache.put('js/daily.js?v=20261021c',new Response('throw Error("STALE CODE FIXTURE")',{headers:{'Content-Type':'text/javascript'}}));
    const old=await caches.open('byronic-52-obsolete-fixture');
    await old.put('js/daily.js?v=old',new Response('OLD RELEASE'));
    const other=await caches.open('unrelated-app-cache');
    await other.put('keep-me',new Response('unrelated cache'));
    return true;
  })()`);
  const fresh = await ev(`fetch('js/daily.js?v=20261021c').then(r=>r.text())`);
  assert(fresh.includes('function isDailyUnlocked') && !fresh.includes('STALE CODE FIXTURE'));
  await until(`(async()=>{const c=await caches.open(window.__releaseCache);const r=await c.match('js/daily.js?v=20261021c');return r&&!(await r.text()).includes('STALE CODE FIXTURE')})()`);
  await offline(true);
  assert(await ev(`fetch('js/daily.js?v=offline-alias').then(r=>r.text()).then(s=>s.includes('function isDailyUnlocked'))`));
  await go('not-previously-cached.html?offline=1');
  await until(`!!document.querySelector('.home-view.active')`);
  await checkProgress();
  console.log('PASS actual worker refreshes stale cached code, tolerates a missing image, handles offline version aliases and falls back to the home document.');

  await offline(false);
  await go('repair.html');
  await until(`!!document.getElementById('repair-game')`);
  await ev(`window.__createURL=URL.createObjectURL;URL.createObjectURL=blob=>{window.__backup=blob.text();return window.__createURL(blob)};document.getElementById('backup-progress').click();true`);
  const backup = await ev(`window.__backup.then(JSON.parse)`);
  assert.equal(backup.progress.hl_prototype_experience,'75539');
  assert.equal(backup.progress.oll_52_sound_enabled_v1,'false');
  assert(!('unrelated_application_key' in backup.progress));
  await offline(true);
  await ev(`document.getElementById('repair-game').click();true`);
  await until(`document.getElementById('repair-status').textContent.includes('Connect to the internet')`);
  assert(await ev(`caches.has('byronic-52-obsolete-fixture')`));
  await offline(false);
  await block(['*repair.html?connection-check=*']);
  await ev(`document.getElementById('repair-game').click();true`);
  await until(`document.getElementById('repair-status').textContent.includes('Could not refresh')`);
  assert(await ev(`caches.has('byronic-52-obsolete-fixture')`));
  await checkProgress();
  console.log('PASS progress backup and offline/unreachable-server safeguards leave data and existing caches intact.');

  // The real app normally reinstalls a clean worker immediately after repair.
  // Suppress only that registration call to inspect the cleanup before reinstall.
  await cdp('Page.addScriptToEvaluateOnNewDocument', {source:`
    if(new URLSearchParams(location.search).has('refreshed')) {
      navigator.serviceWorker.register=()=>Promise.reject(new Error('fixture: inspect before reinstall'));
    }`});
  await block(['*service-worker.js']);
  await ev(`document.getElementById('repair-game').click();true`);
  await until(`location.pathname.endsWith('/index.html')&&!!document.querySelector('.home-view.active')`);
  await checkProgress();
  assert.equal(await ev(`caches.has('byronic-52-obsolete-fixture')`), false);
  assert.equal(await ev(`caches.has('unrelated-app-cache')`), true);
  assert.equal(await ev(`navigator.serviceWorker.getRegistrations().then(rs=>rs.some(r=>r.scope===new URL('./',location.href).href))`), false);
  console.log('PASS real repair removes only game asset caches/registration, returns home, and preserves XP, unlocks, Daily history, card changes, settings, unrelated data and session data.');
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { ws?.close(); chrome?.kill(); });
