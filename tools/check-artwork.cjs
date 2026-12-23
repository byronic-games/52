// Windows Chrome smoke test + original CSS-pixel measurements. Local server required (npm start).
// Uses an isolated browser profile and intercepts all artist/backend requests; never writes test art.
const {spawn} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artwork');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const manifest = JSON.parse(fs.readFileSync(path.join(out, 'asset-manifest.json')));
const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHHsAAAAASUVORK5CYII=';
let chrome, ws;
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), '52-artwork-'));
  chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new','--disable-gpu','--no-first-run','--disable-background-timer-throttling',
    '--remote-debugging-port=9343',`--user-data-dir=${profile}`,'about:blank',
  ], {windowsHide:true,stdio:'ignore'});
  let pages;
  for(let i=0;i<80;i++){try{pages=await(await fetch('http://127.0.0.1:9343/json')).json();break;}catch{await delay(100);}}
  assert(pages,'Chrome did not expose its local debugging port.');
  ws = new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise(resolve=>ws.onopen=resolve);
  let id=0; const waiting=new Map(), errors=[], fixtures=new Set(), imageRequests=[];
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{waiting.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  ws.onmessage = event => {
    const message=JSON.parse(event.data);
    if(message.id){const p=waiting.get(message.id);waiting.delete(message.id);message.error?p.reject(message.error):p.resolve(message.result);}
    else if(message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    else if(message.method==='Fetch.requestPaused') {
      const params=message.params;
      const key=decodeURIComponent(new URL(params.request.url).pathname.split('/images/artist/')[1]||'').replace(/\.png$/,'');
      imageRequests.push(key);
      cdp('Fetch.fulfillRequest',{
        requestId:params.requestId,responseCode:fixtures.has(key)||key==='cheats/below_5'?200:404,
        responseHeaders:[{name:'Content-Type',value:'image/png'}],
        body:fixtures.has(key)?pixel:Buffer.from('missing').toString('base64'),
      });
    }
  };
  const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result?.value;};
  const until=async expression=>{for(let i=0;i<120;i++){if(await ev(expression))return;await delay(50);}throw Error('Timed out: '+expression);};
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*']});
  await cdp('Fetch.enable',{patterns:[{urlPattern:'*images/artist/*.png*'}]});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('hl_prototype_tutorial_completed_v1','1');`});
  const measures=[], seenMeasures=new Set();
  const collect=async (viewport,state)=>{
    await ev(`document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity){try{a.finish();}catch{}}});true`);
    await delay(80);
    const values=await ev(`Array.from(document.querySelectorAll('[data-artwork]')).map(el=>{const r=el.getBoundingClientRect();return {key:el.dataset.artwork,width:Math.round(r.width*100)/100,height:Math.round(r.height*100)/100};}).filter(v=>v.width>0&&v.height>0)`);
    const unique=new Set();
    for(const value of values){const stamp=viewport+':'+state+':'+value.key+':'+value.width+':'+value.height;if(unique.has(stamp)||seenMeasures.has(stamp))continue;unique.add(stamp);seenMeasures.add(stamp);measures.push({...value,viewport,state,width_height:value.width+' x '+value.height});}
  };
  const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name),Buffer.from(r.data,'base64'));};
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/game.html'});
  await until(`typeof runSelfTests==='function' && typeof GameArtwork==='object' && document.readyState==='complete'`);
  for(const [width,height] of [[390,844],[320,568],[1280,800]]) {
    const viewport=width+'x'+height;
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
    await ev(`clearPendingRevealTimers();state=createEmptyState();state.devMode=true;state.gameOver=false;state.currentDeckKey='blue';state.deck=createDeck('ARTWORK');state.current=state.deck[0];state.powers=POWERS.map(p=>p.id);state.cheats=CHEATS.map((c,i)=>({...c,entryId:'art-'+i}));state.nudgeUpCharges=5;state.nudgeDownCharges=5;state.streak=1;render();GameArtwork.refresh();true`);
    await collect(viewport,'Gameplay / inventory / standalone header');
    assert.equal(await ev(`document.querySelectorAll('.artist-art-loaded').length`),0,'Missing images changed fallback');
    if(width===390){await ev(`state.powers=['insurance'];render();true`);await delay(80);await shot('reference-game-390x844.png');}
    for(let offset=0;offset<21;offset+=2){await ev(`state.pendingPowerOptions=POWERS.slice(${offset},${offset+2});state.powerChoiceRevealPending=false;render();GameArtwork.refresh();true`);await collect(viewport,'Power choices');if(width===390&&offset===0)await shot('reference-powers-390x844.png');}
    await ev(`state.pendingPowerOptions=[];state.pendingCheatOptions=CHEATS.slice(0,3);render();GameArtwork.refresh();true`);
    await collect(viewport,'Cheat choices');if(width===390)await shot('reference-cheats-390x844.png');
    await ev(`state.pendingCheatOptions=[];render();document.getElementById('current-card').innerHTML += '<span class="card-shield-badge">shield</span><span class="card-life-badge"><span>heart</span><span class="card-life-count">2</span></span><span class="card-insurance-badge"><span>!</span><span class="card-life-count">1</span></span><span class="tear-mark-face"></span><span class="card-enchant-sparkles"><span></span></span>';GameArtwork.refresh();true`);
    await collect(viewport,'Card badges / tear / enchantment');
    for(let offset=0;offset<7;offset++){
      await ev(`document.getElementById('current-card').innerHTML=renderCardFaceMarkup(createYellowJokerCard(YELLOW_JOKERS[${offset}]),0,false,false);GameArtwork.refresh();true`);
      await collect(viewport,'Joker face');
    }
  }
  // Rare/procedural cases, measured in the real game CSS at the reference viewport.
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await ev(`state.pendingCheatOptions=[];state.pendingPowerOptions=[{...POWERS[0],rarity:'uncommon'},{...POWERS[1],rarity:'legendary'}];render();true`);
  await collect('390x844','Isolated rarity variants in real Power choice layout');
  await ev(`state.pendingPowerOptions=[];state.cheats=[];state.currentDeckKey='orange';render();document.getElementById('current-card').innerHTML=renderBlankSpaceFaceMarkup(8);document.getElementById('face-down-deck').insertAdjacentHTML('beforeend','<span class="tear-mark-back"></span>');const sample=document.createElement('div');sample.className='confetti-piece';document.getElementById('victory-confetti').appendChild(sample);const secondary=document.createElement('button');secondary.className='secondary-btn';secondary.textContent='Secondary';document.body.appendChild(secondary);true`);
  await collect('390x844','Isolated Blank Space / Energy / empty slot / tear / particle / secondary-control samples');
  await ev(`document.getElementById('game-howto-modal').classList.remove('hidden');true`);
  await collect('390x844','How-to dialog / close control');
  await ev(`document.getElementById('game-howto-modal').classList.add('hidden');const rect=document.getElementById('current-card').getBoundingClientRect();for(const [kind,glyph] of [['shield','shield'],['queen','queen'],['magic','star']]){const badge=createGameplayAccent('rescue-accent rescue-'+kind,rect);badge.innerHTML='<span class="rescue-glyph">'+glyph+'</span>';}for(const suit of SUITS){const token=createGameplayAccent('grid-suit-trail', {left:0,top:0,width:24,height:24},suit);token.dataset.suit=suit;}true`);
  await collect('390x844','Isolated rescue and grid-flight elements (animation not running)');
  await ev(`document.querySelectorAll('.gameplay-accent').forEach(el=>el.remove());true`);
  for(const id of ['midnight_stars','neon_table','royal_felt']){
    await ev(`unlockCardBackCosmetic('${id}');saveSelectedCardBackCosmetic('${id}');render();true`);await collect('390x844','Card-back cosmetic '+id);
  }
  await ev(`saveSelectedCardBackCosmetic('classic');state.currentDeckKey='black';render();true`);await collect('390x844','Black Deck background');
  // Supply selected raster fixtures without touching real files, then retry optional images.
  await ev(`state.currentDeckKey='blue';state.pendingPowerOptions=[];state.pendingCheatOptions=[];state.current=state.deck[0];state.powers=['insurance'];state.cheats=CHEATS.filter(c=>['above_9','below_5'].includes(c.id)).map((c,i)=>({...c,entryId:'test-'+i}));render();true`);
  await delay(120);
  const before=await ev(`(()=>{const e=document.querySelector('[data-artwork="cheats/above_9"]'),r=e.getBoundingClientRect();return {w:r.width,h:r.height,text:e.textContent};})()`);
  for(const key of ['cheats/above_9','powers/insurance','skins/power-shield-common','skins/cheat-coin-common','card-backs/midnight_stars'])fixtures.add(key);
  await ev(`state.pendingPowerOptions=[POWERS.find(p=>p.id==='insurance')];render();true`);
  await ev(`GameArtwork.retry();true`);
  await until(`document.querySelector('[data-artwork="cheats/above_9"]')?.classList.contains('artist-art-loaded')`);
  const after=await ev(`(()=>{const e=document.querySelector('[data-artwork="cheats/above_9"]'),r=e.getBoundingClientRect();return {w:r.width,h:r.height,text:e.textContent};})()`);
  assert.deepEqual(after,before,'Symbol override changed geometry or fallback text');
  await until(`document.querySelector('.power-shield-svg.artist-art-loaded')!==null`);
  assert(await ev(`!document.querySelector('[data-artwork="cheats/below_5"]').classList.contains('artist-art-loaded')`),'Missing image replaced fallback');
  assert(await ev(`document.querySelector('[data-artwork="cheats/above_9"]').parentElement.textContent.includes('Above 9?')`),'Live name lost');
  await ev(`const t=document.createElement('div');t.id='cosmetic-test';t.className='card-back-cosmetic-midnight-stars';t.style.cssText='width:100px;height:145px';document.body.appendChild(t);GameArtwork.refresh();true`);
  await until(`document.getElementById('cosmetic-test').classList.contains('artist-art-loaded')`);
  await ev(`document.getElementById('cosmetic-test').className='card-back-cosmetic-classic';GameArtwork.refresh();true`);
  await until(`!document.getElementById('cosmetic-test').dataset.artwork`);
  // Main menu, deck selection, known/unknown collection, and card-state repair views.
  fixtures.clear();
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/index.html'});
  await until(`typeof appShellNavigate==='function' && typeof GameArtwork==='object' && document.readyState==='complete'`);
  for(const [width,height] of [[390,844],[320,568],[1280,800]]){
    const viewport=width+'x'+height;
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
    await ev(`appShellNavigate('home');true`);await delay(120);await collect(viewport,'Home toolbar');
    await ev(`appShellNavigate('setup');true`);await delay(140);await collect(viewport,'Deck selection');
    await ev(`window.getItemUsageStat=()=>({});appShellNavigate('collection',{type:'cheat'});true`);await delay(140);await collect(viewport,'Unknown collection');
    assert.equal(await ev(`document.querySelector('#collection-body [data-artwork^="cheats/"]')!==null`),false,'Locked collection leaked art');
    for(const type of ['cheat','power','joker']){
      await ev(`window.getItemUsageStat=()=>({used:1,picked:1});appShellNavigate('collection',{type:'${type}'});true`);await delay(140);await collect(viewport,'Known '+type+' collection');
    }
    await ev(`appShellNavigate('deck');true`);await delay(160);await collect(viewport,'Deck state / repair');
  }
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/profile.html'});
  await until(`typeof getCrownBadgesHtml==='function' && typeof GameArtwork==='object' && document.readyState==='complete'`);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await ev(`document.getElementById('profile-crown-strip').innerHTML=getCrownBadgesHtml({blueCleared:true,greenCleared:true,redCleared:true,dailyCleared:true});GameArtwork.refresh();true`);
  await collect('390x844','Isolated full crown strip and profile achievement stamp');
  assert.equal(errors.length,0,JSON.stringify(errors));
  const allKeys=new Set(manifest.assets.map(a=>a.key));
  for(const m of measures)assert(allKeys.has(m.key),'Uninventoried key '+m.key);
  fs.writeFileSync(path.join(out,'display-measurements.json'),JSON.stringify(measures,null,2)+'\n');
  console.log(`PASS: missing/corrupt image fallback; loaded symbols/skins; unchanged symbol geometry and labels; cosmetic switching; undiscovered-item privacy; no runtime exceptions. Recorded ${measures.length} measurements covering ${new Set(measures.map(m=>m.key)).size}/${manifest.assets.length} slots across 3 viewports. Unseen assets retain explicit CSS sizing rules.`);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();});
