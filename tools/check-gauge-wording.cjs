// Local Chrome check for the right-hand gauge position and current Cheat wording.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const delay=ms=>new Promise(r=>setTimeout(r,ms));let chrome,ws;
(async()=>{
  chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9344',
    `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'52-gauge-wording-'))}`,'about:blank',
  ],{windowsHide:true,stdio:'ignore'});
  let pages;for(let i=0;i<80;i++){try{pages=await(await fetch('http://127.0.0.1:9344/json')).json();break;}catch{await delay(100);}}
  ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map(),errors=[];
  ws.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result?.value;};
  const until=async expression=>{for(let i=0;i<140;i++){if(await ev(expression))return;await delay(50);}throw Error('Timed out: '+expression);};
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*','*images/artist/*']});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('hl_prototype_tutorial_completed_v1','1');`});
  for(const route of ['game.html','index.html?view=play&deck=yellow&level=4']){
    await cdp('Page.navigate',{url:'http://127.0.0.1:5252/'+route});
    await until(`typeof renderCheatChoiceInfo==='function' && typeof runSelfTests==='function' && document.readyState==='complete'`);
    await ev(`clearPendingRevealTimers();state=createEmptyState();state.devMode=true;state.gameOver=false;state.currentDeckKey='yellow';state.currentLevelNumber=4;state.deck=createDeck('GAUGE');state.current=state.deck[0];state.powers=['balanced_nudges'];state.nudgeUpCharges=5;state.nudgeDownCharges=5;state.streak=1;state.cheats=[];state.message='';render();true`);
    for(const [width,height] of [[390,844],[412,760],[320,568]]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await delay(100);
      const bounds=await ev(`(()=>{const rect=id=>document.getElementById(id).getBoundingClientRect().toJSON();return {gauge:rect('cheat-progress'),panel:rect('cheats-panel'),cards:rect('card-row'),scroll:document.querySelector('.cheat-scroll-window').getBoundingClientRect().toJSON(),grid:rect('seen-grid'),parent:document.getElementById('cheat-progress').parentElement.id}})()`);
      assert.equal(bounds.parent,'cheats-panel');assert(bounds.gauge.bottom<bounds.panel.top,JSON.stringify(bounds));
      assert(bounds.gauge.top>bounds.cards.bottom,JSON.stringify(bounds));
      assert(bounds.gauge.left>=bounds.scroll.left,JSON.stringify(bounds));assert(bounds.gauge.right<=bounds.panel.right+1,JSON.stringify(bounds));
      assert(bounds.grid.bottom<=height+1,JSON.stringify(bounds));
      console.log('PASS gauge',route,width+'x'+height,JSON.stringify(bounds.gauge));
    }
    assert.equal(await ev(`getCheatDescription({...CHEATS.find(c=>c.id==='ladies_night'),name:'Old name',description:'Old wording'})`),'Pulls all remaining Queens to the top of the deck.');
    const checked=await ev(`(()=>{const info=document.getElementById('cheat-choice-info');let count=0;for(const cheat of CHEATS){const expected=window.CHEAT_BALANCE_OVERRIDES[cheat.id]?.description;if(!expected)continue;renderCheatChoiceInfo(info,{...cheat,description:'Old saved wording'});if(info.querySelector('.cheat-choice-info-copy').textContent!==expected)throw Error(cheat.id);count++;}return count;})()`);
    assert.equal(checked,111);
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await ev(`state.pendingCheatOptions=['cheat_a_cheater','ladies_night','corporate_icebreaker'].map(id=>CHEATS.find(c=>c.id===id)).filter(Boolean);state.cheatChoicePreviewIndex=state.pendingCheatOptions.findIndex(c=>c.id==='ladies_night');render();document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity){try{a.finish();}catch{}}});true`);
    await delay(80);
    assert.equal(await ev(`document.querySelector('#cheat-choice-info .cheat-choice-info-copy').textContent`),'Pulls all remaining Queens to the top of the deck.');
    if(route.startsWith('index')){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      fs.mkdirSync(path.join(root,'artwork'),{recursive:true});
      fs.writeFileSync(path.join(root,'artwork','verification-gauge-wording.png'),Buffer.from(shot.data,'base64'));
    }
  }
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log('PASS: all 111 descriptions in the rendered choice information panel; old saved wording overridden by stable ID; right-hand gauge gap in both routes and 3 mobile sizes; no exceptions.');
  if(process.argv.includes('--live')){
    await cdp('Page.navigate',{url:'https://byronicman.com/52/'});
    try{
      await until(`location.hostname==='byronicman.com' && !!document.querySelector('script[src*="cheat-balance-overrides"]')`);
      const live=await ev(`(async()=>{const script=document.querySelector('script[src*="cheat-balance-overrides"]');const response=await fetch(script.src,{cache:'no-store'});const text=await response.text();const game=await(await fetch('game.html',{cache:'no-store'})).text();const i=text.indexOf('"ladies_night"');return {url:location.href,overrideScript:script.src,overrideStatus:response.status,expectedWordingInServedData:text.includes('Pulls all remaining Queens to the top of the deck.'),ladiesNightServedData:i>=0?text.slice(i,i+500):'entry not found',gameStyles:game.match(/styles\\.css\\?v=[^"\\s]+/)?.[0],gaugeInCheatPanel:game.indexOf('id="cheat-progress"')>game.indexOf('id="cheats-panel"')};})()`);
      console.log('LIVE READ-ONLY AUDIT',JSON.stringify(live));
    }catch(error){console.log('Live audit unavailable:',error.message);}
  }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();});
