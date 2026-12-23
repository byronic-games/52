// Real mobile touch regression: ending a live run must load a clean, usable Home document.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms));let chrome,ws;
(async()=>{
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9352',`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'52-touch-home-'))}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let pages;for(let i=0;i<80;i++){try{pages=await(await fetch('http://127.0.0.1:9352/json')).json();break;}catch{await delay(100);}}
  assert(pages,'Chrome unavailable');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result?.value;};
  const until=async expression=>{for(let i=0;i<160;i++){if(await ev(expression))return;await delay(50);}throw Error('Timed out: '+expression);};
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*']});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('hl_prototype_tutorial_completed_v1','1');`});
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/index.html?view=play&deck=blue&level=1'});
  await until(`typeof renderCheatChoice==='function' && typeof GameArtwork==='object' && document.readyState==='complete'`);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await until(`document.body.dataset.appView==='play'`);
  const tap=async selector=>{
    const r=await ev(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`);
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
    await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(220);
  };
  const homeDetails=()=>ev(`(()=>{const copy=document.querySelector('.home-intro'),logo=document.querySelector('.home-logo img'),play=document.getElementById('home-play-btn'),r=play.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {view:document.body.dataset.appView,oldDocument:window.beforeExitLiveGame===true,gamePresent:!!document.getElementById('game-shell'),snapshot:loadGameStateSnapshot(),xp:loadExperience(),copyVisible:copy.getBoundingClientRect().height>0&&copy.getBoundingClientRect().top>=document.querySelector('.app-topbar').getBoundingClientRect().bottom,logoVisible:logo.complete&&logo.naturalWidth>0&&logo.getBoundingClientRect().height>0,playClickable:hit?.closest('button')===play,opacity:getComputedStyle(document.querySelector('.app-views')).opacity};})()`);
  for(const [width,height] of [[390,844],[320,568],[412,760]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await delay(200);
    for(const trigger of ['menu-exit-btn','top-home-btn']){
      if(await ev(`document.body.dataset.appView!=='play'`)){
        await tap('#home-play-btn');await until(`document.body.dataset.appView==='setup'`);
        await tap('#setup-start-btn');await until(`document.body.dataset.appView==='play' && typeof startRunWithPower==='function'`);
      }
      await ev(`saveUnlockAll(true);saveUnlockDecks(true);startRunWithPower(POWERS[0].id);saveExperience(19600);saveGameStateSnapshot(state);window.beforeExitLiveGame=true;true`);
      if(trigger==='menu-exit-btn')await tap('#top-menu-btn');
      await tap('#'+trigger);await until(`!!document.getElementById('confirm-exit-confirm')`);
      await tap('#confirm-exit-cancel');await until(`document.getElementById('shell-modal').classList.contains('hidden')`);
      assert(await ev(`document.body.dataset.appView==='play' && window.beforeExitLiveGame && !state.gameOver`));
      if(trigger==='menu-exit-btn')await tap('#top-menu-btn');
      await tap('#'+trigger);await until(`!!document.getElementById('confirm-exit-confirm')`);
      await tap('#confirm-exit-confirm');
      await until(`document.body.dataset.appView==='home' && window.beforeExitLiveGame!==true && document.readyState==='complete'`);await delay(120);
      const home=await homeDetails();assert.equal(home.view,'home');assert(!home.oldDocument&&!home.gamePresent,JSON.stringify(home));assert(home.copyVisible&&home.logoVisible&&home.playClickable,JSON.stringify(home));assert.equal(home.snapshot,null);assert.equal(home.xp,19600);assert.equal(home.opacity,'1');
      await tap('#top-menu-btn');assert.equal((await homeDetails()).opacity,'1');await tap('#top-menu-btn');
      console.log('PASS real touch: stay / confirm / clean Home / visible intro / clickable Play / XP preserved',trigger,width+'x'+height);
    }
  }
  const shot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-end-run-home-mobile.png'),Buffer.from(shot.data,'base64'));
  await tap('#top-menu-btn');const menuShot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-end-run-home-menu-mobile.png'),Buffer.from(menuShot.data,'base64'));await tap('#top-menu-btn');
  // Keep the earlier SPA transition regression as well: ordinary navigation still uses it.
  await ev(`appShellNavigate('play',{deck:'blue',level:1});true`);await until(`document.body.dataset.appView==='play'`);
  await ev(`appShellNavigate('home');appShellNavigate('play');true`);await delay(200);
  assert(await ev(`getComputedStyle(document.querySelector('.app-views')).opacity==='1'`));
  await ev(`appShellNavigate('home');history.back();true`);await delay(220);
  assert.equal(await ev(`document.body.dataset.appView`),'play');assert(await ev(`!document.querySelector('.app-views').classList.contains('is-fading-out')`));
  await ev(`window.beforeExitLiveGame=true;appShellExitRun();true`);
  await until(`document.body.dataset.appView==='home' && !window.beforeExitLiveGame && document.readyState==='complete'`);
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log('PASS interrupted SPA navigation, browser Back, shared Exit handler and no browser exceptions.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();});
