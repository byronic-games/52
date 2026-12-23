// Browser checks for the complete imported pack, real game choices, missing-file fallback and local gallery.
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const deliveredArtIds=fs.readdirSync(path.join(__dirname,'../images/artist/cheats')).filter(name=>name.endsWith('.png')).map(name=>name.slice(0,-4));
const delay=ms=>new Promise(r=>setTimeout(r,ms));let chrome,ws;
(async()=>{
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9350',`--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(),'52-cheat-pack-'))}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let pages;for(let i=0;i<80;i++){try{pages=await(await fetch('http://127.0.0.1:9350/json')).json();break;}catch{await delay(100);}}
  assert(pages,'Chrome unavailable');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result?.value;};
  const until=async expression=>{for(let i=0;i<160;i++){if(await ev(expression))return;await delay(50);}throw Error('Timed out: '+expression);};
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*']});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('hl_prototype_tutorial_completed_v1','1');window.__cheatArtIds=${JSON.stringify(deliveredArtIds)};`});
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/index.html?view=play&deck=blue&level=1'});
  await until(`typeof renderCheatChoice==='function' && typeof GameArtwork==='object' && document.readyState==='complete'`);
  await delay(1500);
  await ev(`clearPendingRevealTimers();state=createEmptyState();state.devMode=true;state.gameOver=false;state.currentDeckKey='blue';state.deck=createDeck('CHOICE-ART');state.current=state.deck[0];state.powers=[];state.cheats=[];state.message='';true`);
  assert.deepEqual(await ev(`['both_lower','below_5','top_half_bottom_half'].map(id=>CHEATS.find(c=>c.id===id).rarity)`),['common','common','common']);
  const settle=async()=>{await ev(`document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity){try{a.finish();}catch{}}});true`);await delay(40);};
  const artCount=await ev(`CHEATS.filter(c=>c.included!==false&&window.__cheatArtIds.includes(c.id)).length`);
  const activeCount=await ev(`CHEATS.filter(c=>c.included!==false).length`);
  const heldArtCount=artCount-2;
  for(const [width,height] of [[390,844],[320,568],[412,760]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    for(let offset=0;offset<artCount;offset+=3){
      const count=Math.min(3,artCount-offset);
      await ev(`state.pendingCheatOptions=CHEATS.filter(c=>c.included!==false&&window.__cheatArtIds.includes(c.id)).slice(${offset},${offset+3});state.cheatChoicePreviewIndex=-1;state.cheatChoiceLockedUntil=0;render();GameArtwork.refresh();true`);await settle();
      await until(`document.querySelectorAll('#cheat-choice-list .cheat-icon.artist-art-loaded').length===${count}`);
      const result=await ev(`(()=>{const failures=[];for(const b of document.querySelectorAll('#cheat-choice-list .cheat-choice-card')){const icon=b.querySelector('.cheat-icon'),name=b.querySelector('.cheat-name'),i=icon.getBoundingClientRect(),n=name.getBoundingClientRect(),r=b.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(name);const lines=[...range.getClientRects()].filter(x=>x.width);const id=icon.dataset.artwork.slice(7),cheat=state.pendingCheatOptions.find(c=>c.id===id),expected={common:'rgb(248, 250, 252)',uncommon:'rgb(34, 197, 94)',rare:'rgb(59, 130, 246)',legendary:'rgb(139, 92, 246)'}[cheat.rarity];if(getComputedStyle(b).backgroundColor!==expected)failures.push(id+': rarity colour');if(i.bottom>=n.top||Math.abs(n.top-i.bottom-3)>1)failures.push(id+': overlap/gap');if(lines.length>3||lines.some(l=>l.left<r.left||l.right>r.right||l.top<r.top||l.bottom>r.bottom))failures.push(id+': clipped label');for(const word of name.textContent.matchAll(/\\S+/g)){const wr=document.createRange();wr.setStart(name.firstChild,word.index);wr.setEnd(name.firstChild,word.index+word[0].length);if(wr.getClientRects().length>1)failures.push(id+': split word '+word[0]);}if(Math.abs((i.top+n.bottom)/2-(r.top+r.bottom)/2)>1)failures.push(id+': off centre');if(name.textContent!==cheat.name)failures.push(id+': name mismatch');if(!getComputedStyle(icon).backgroundImage.includes('data:image/png'))failures.push(id+': unexpected recolouring');if(!getCheatDescription(cheat))failures.push(id+': missing description');}return failures;})()`);
      assert.deepEqual(result,[]);
    }
    console.log('PASS delivered active PNGs in game choices, colours, names, labels and bounds',width+'x'+height);
    await ev(`state.pendingCheatOptions=[];state.powers=['balanced_nudges'];state.nudgeUpCharges=2;state.nudgeDownCharges=0;true`);
    for(let offset=0;offset<heldArtCount;offset++){
      await ev(`state.cheats=[{...CHEATS.filter(c=>c.included!==false&&window.__cheatArtIds.includes(c.id)&&!['nudge_up','nudge_down'].includes(c.id))[${offset}],entryId:'held-test'}];render();GameArtwork.refresh();true`);await settle();
      await until(`document.querySelector('#cheat-list > .cheat-button:not(.nudge-cheat-button) > .cheat-icon')?.classList.contains('artist-art-loaded')`);
      const held=await ev(`(()=>{const b=document.querySelector('#cheat-list > .cheat-button:not(.nudge-cheat-button)'),icon=b.querySelector('.cheat-icon'),name=b.querySelector('.cheat-name'),r=b.getBoundingClientRect(),i=icon.getBoundingClientRect(),n=name.getBoundingClientRect();return {key:icon.dataset.artwork,cropped:getComputedStyle(icon).backgroundImage.includes('data:image/png'),width:r.width,height:r.height,gap:n.top-i.bottom,iconWidth:i.width,iconHeight:i.height,inside:i.left>=r.left&&i.right<=r.right&&i.top>=r.top&&n.bottom<=r.bottom,centred:Math.abs((i.top+n.bottom)/2-(r.top+r.bottom)/2)<1};})()`);
      assert(held.cropped&&held.inside&&held.centred,JSON.stringify(held));assert(Math.abs(held.gap-3)<1,JSON.stringify(held));
      if(held.key==='cheats/lucky_dip')assert(held.iconWidth>45,JSON.stringify(held));
    }
    console.log('PASS delivered holdable Cheat icons (two immediate nudge grants excluded) use full visible bounds with readable, separate labels',width+'x'+height);
  }
  await ev(`state.cheats=[{...CHEATS.find(c=>c.id==='lucky_dip'),entryId:'lucky-held'}];state.pendingCheatOptions=[];render();GameArtwork.refresh();true`);await settle();
  await until(`document.querySelector('#cheat-list .cheat-icon.artist-art-loaded')!==null`);
  const heldShot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-held-cheat-mobile.png'),Buffer.from(heldShot.data,'base64'));
  await ev(`state.pendingCheatOptions=['above_9','diamond_geezer','ladies_night'].map(id=>CHEATS.find(c=>c.id===id));state.cheatChoicePreviewIndex=-1;render();GameArtwork.refresh();true`);await settle();
  await until(`document.querySelectorAll('#cheat-choice-list .cheat-icon.artist-art-loaded').length===3`);
  const screenshot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-cheat-pack-mobile.png'),Buffer.from(screenshot.data,'base64'));
  await ev(`document.querySelector('#cheat-choice-list button').click();true`);
  assert.equal(await ev('state.cheatChoicePreviewIndex'),0);
  assert(await ev(`document.querySelector('#cheat-choice-list button').classList.contains('is-previewed')`));
  await ev(`document.querySelector('#cheat-choice-list button').click();true`);assert.equal(await ev('state.pendingCheatOptions.length'),3);
  await delay(450);await ev(`document.querySelector('#cheat-choice-list button').click();true`);
  await until(`state.pendingCheatOptions.length===0`);assert(await ev(`state.cheats.some(c=>c.id==='above_9')`));
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*','*images/artist/cheats/above_9.png*']});
  await ev(`state.pendingCheatOptions=[CHEATS.find(c=>c.id==='above_9'),CHEATS.find(c=>c.id==='mid_range')];state.cheatChoicePreviewIndex=-1;render();GameArtwork.retry();true`);await settle();await delay(200);
  assert(await ev(`Array.from(document.querySelectorAll('#cheat-choice-list .cheat-icon')).every(e=>!e.classList.contains('artist-art-loaded')&&e.textContent.trim()&&getComputedStyle(e).color!=='rgba(0, 0, 0, 0)')`));
  await cdp('Network.setBlockedURLs',{urls:['*service-worker.js','*supabase.co/*']});await ev(`GameArtwork.retry();true`);
  await until(`document.querySelector('#cheat-choice-list .cheat-icon').classList.contains('artist-art-loaded')`);
  console.log('PASS preview, tap buffer, selection, missing-file and inactive-Cheat fallbacks, asset recovery.');
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/tools/cheat-gallery.html'});
  await until(`window.galleryReady===true && document.querySelectorAll('.cheat-icon.artist-art-loaded').length===${artCount}`);
  const gallery=await ev(`(async()=>{const failures=[];for(const c of CHEATS.filter(c=>c.included!==false&&window.__cheatArtIds.includes(c.id))){const item=document.querySelector('[data-cheat-id="'+c.id+'"]');if(!item||!item.textContent.includes(c.name)||!item.textContent.includes(getCheatDescription(c)))failures.push(c.id+': missing gallery copy');const img=new Image();img.src='../images/artist/cheats/'+c.id+'.png';await img.decode();if(img.naturalWidth!==512||img.naturalHeight!==512)failures.push(c.id+': dimensions');const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);const pixels=ctx.getImageData(0,0,512,512).data;if(pixels[3]!==0||!pixels.some((v,i)=>i%4===3&&v>0))failures.push(c.id+': alpha/empty');const rect=item.getBoundingClientRect();if(rect.left<0||rect.right>innerWidth)failures.push(c.id+': mobile overflow');}return {failures,groups:[...document.querySelectorAll('main h2')].map(e=>e.textContent),count:document.querySelectorAll('.gallery-item').length};})()`);
  assert.equal(gallery.count,activeCount);assert.deepEqual(gallery.failures,[]);assert.equal(gallery.groups.length,4);
  await ev(`document.querySelector('.cheat-choice-card').click();true`);assert(await ev(`document.querySelector('.cheat-choice-card').classList.contains('is-previewed')`));
  const shot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-cheat-gallery-mobile.png'),Buffer.from(shot.data,'base64'));
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log('PASS delivered gallery images decode, 512x512 RGBA/non-empty alpha, current names/descriptions, four rarity groups, mobile widths and preview highlights:',gallery.groups.join(', '));
  await cdp('Page.navigate',{url:'http://127.0.0.1:5252/tools/cheat-gallery.html?review=refinements'});
  await until(`window.galleryReady===true && document.querySelectorAll('.cheat-icon.artist-art-loaded').length===4`);
  const focused=await ev(`Array.from(document.querySelectorAll('.cheat-choice-card')).map(b=>{const name=b.querySelector('.cheat-name'),icon=b.querySelector('.cheat-icon'),r=b.getBoundingClientRect(),n=name.getBoundingClientRect(),i=icon.getBoundingClientRect(),words=[];for(const word of name.textContent.matchAll(/\\S+/g)){const range=document.createRange();range.setStart(name.firstChild,word.index);range.setEnd(name.firstChild,word.index+word[0].length);words.push(range.getClientRects().length);}return {name:name.textContent,width:r.width,height:r.height,gap:n.top-i.bottom,words,bottom:r.bottom};})`);
  assert.equal(focused.length,4);for(const b of focused){assert.equal(b.width,74);assert.equal(b.height,74);assert(Math.abs(b.gap-3)<1);assert(b.words.every(n=>n===1));assert(b.bottom<=844);}
  const reviewShot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(__dirname,'../artwork/verification-four-cheats-mobile.png'),Buffer.from(reviewShot.data,'base64'));
  console.log('PASS four revised icons in focused gallery at actual 74px mobile size:',focused.map(b=>b.name).join(', '));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();});
