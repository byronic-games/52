// One transparent, event-driven layer for the whole app. No per-particle DOM
// or idle animation loop. This never draws from the seeded gameplay RNG.
const PipsFX = (() => {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => media.matches || loadEffectsPreference() === "reduced";
  if (document.body.classList.contains("standalone")) document.body.dataset.effects = reduced() ? "reduced" : "full";
  const colors = ["#ffc32c", "#ff596a", "#3974f1", "#ffffff", "#21cba2", "#fb8ebb"];
  const palettes = {
    guard:["#f54464","#ff90ac","#fff","#ffcc36"], charge:["#2874f3","#fe445a","#fff","#ffcc36"],
    magic:["#aa67f3","#fad13c","#48bdf7","#fff"], fire:["#fa3641","#fe7627","#ffd234","#fff4c2"],
    miss:["#f56272","#ff998b","#aabcc9"], gold:["#ffbd12","#ffe863","#ff973b","#fff"],
    blue:["#316ee2","#58b9f2","#fff","#ffe06f"], joker:["#9d60ed","#ffcc2b","#cf85fe","#fff"],
    eclipse:["#ffe786","#ffb52b","#a295ff","#73f1ff","#fff","#ff8bd9"],
  };
  const canvas = document.createElement("canvas");
  canvas.id = "pip-particles";
  canvas.setAttribute("aria-hidden","true");
  canvas.hidden=true;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const shapes = [
    new Path2D("M0-1.26 .36-.4 1.25-.36 .59.23 .78 1.08 0 .65-.78 1.08-.59.23-1.25-.36-.36-.4Z"),
    new Path2D("M0-.56C-.47-1.45-1.7-.42 0 1.04C1.7-.42.47-1.45 0-.56"),
    new Path2D("M0-1.5Q.13-.12 1.24 0Q.12.13 0 1.5Q-.13.13-1.24 0Q-.13-.13 0-1.5"),
    new Path2D("M0-1.25 1 0 0 1.25-1 0Z"),
    new Path2D("M-.47-1.3h.94v2.6h-.94Z"),
  ];
  const particles = [];
  let frame = 0, width = 0, height = 0;
  const tau = Math.PI * 2;
  const jitter = (a,b) => a + Math.random()*(b-a);
  function resize() {
    width = innerWidth;
    height = innerHeight;
    const density = Math.min(2, devicePixelRatio || 1, 2200/Math.max(width,height));
    canvas.width = Math.ceil(width*density);
    canvas.height = Math.ceil(height*density);
    ctx.setTransform(density,0,0,density,0,0);
  }
  function clear() {
    cancelAnimationFrame(frame);
    frame=0;
    particles.length=0;
    ctx?.clearRect(0,0,width,height);
    canvas.hidden=true;
  }
  function step(now) {
    if (media.matches || document.hidden || document.body.dataset.effects === "reduced") { clear(); return; }
    ctx.clearRect(0,0,width,height);
    let live=0;
    for (const p of particles) {
      const t=(now-p.start)/1000;
      if (t>=p.life) continue;
      particles[live++]=p;
      if (t<0) continue;
      const age=t/p.life;
      const travel=(1-Math.exp(-p.drag*t))/p.drag;
      const x=p.x+p.vx*travel+Math.sin(p.phase+t*8)*t*p.sway;
      const y=p.y+p.vy*travel+p.fall*t*t;
      if (x<-12 || x>width+12 || y<-12 || y>height+12) continue;
      // The burst expands beyond the object, leaving its face legible.
      if (p.guard && x>p.guard.left && x<p.guard.right && y>p.guard.top && y<p.guard.bottom) continue;
      if (p.labels?.some(box => x > box.left && x < box.right && y > box.top && y < box.bottom)) continue;
      const fade=Math.min(1, (1-age)*3.5);
      const s=p.size*(.4+.6*fade);
      ctx.save();
      ctx.globalAlpha=fade;
      ctx.translate(x,y);
      ctx.rotate(p.phase+p.spin*t);
      ctx.scale(s*(p.type===4 ? Math.abs(Math.cos(t*13)) : 1), s);
      ctx.fillStyle=p.color;
      if (p.type<shapes.length) ctx.fill(shapes[p.type]);
      else { ctx.beginPath();ctx.arc(0,0,.8,0,tau);ctx.fill(); }
      ctx.restore();
    }
    particles.length=live;
    if (live) frame=requestAnimationFrame(step);
    else clear();
  }

  function burst(source, kind="tap", palette="") {
    if (!ctx || reduced() || document.hidden || !source) return;
    const b=source.getBoundingClientRect?.() || source;
    if (!(b.width>0 && b.height>0)) return;
    if (width!==innerWidth || height!==innerHeight) resize();
    const x=b.left+b.width*.5, y=b.top+b.height*.5;
    const fountain=kind==="fountain";
    const [count, speed, life, size] = {
      tap:[12,150,.36,3.8], nudge:[27,225,.5,4.7], hit:[58,285,.69,5.2],
      streak:[115,397,1.05,6], find:[146,488,1.17,7], miss:[18,157,.44,4],
      fountain:[155,760,2.2,7.6], ping:[22,168,.48,4.5],
    }[kind];
    const paint=palettes[palette || kind] || colors;
    const labels = (kind !== "tap" && kind !== "ping") ?
      Array.from(document.querySelectorAll(".pip-find p, .pip-find strong, .pip-call, .collection-info .info-copy, .collection-tabs, .coronation-copy, .coronation button, .coronation-jewel"), el => {
        const r = el.getBoundingClientRect();
        // Measure the full label even on frame one of the scale animation.
        const center = (r.left + r.right) / 2, pad = el.offsetWidth / 2 + 12;
        return {left:center - pad, right:center + pad, top:r.top - 10, bottom:r.bottom + 10};
      }) : null;
    const now=performance.now();
    const free=kind==="tap"||kind==="ping"||kind==="nudge"||fountain;
    const guard=free ? null : {left:b.left+4,right:b.right-4,top:b.top+4,bottom:b.bottom-4};
    for (let i=0;i<count;i++){
      const a=tau*(i+Math.random())/count;
      const theta=fountain ? -Math.PI*.5 + jitter(-.52,.52) + (x < width/2 ? .26 : -.26) : a;
      const launch=jitter(.5,1.35)*speed;
      const radius=free ? Math.min(b.width,b.height)*.31 :
        Math.min((b.width*.52)/Math.max(.01,Math.abs(Math.cos(a))), (b.height*.52)/Math.max(.01,Math.abs(Math.sin(a))));
      particles.push({
        x:x+Math.cos(a)*radius, y:y+Math.sin(a)*radius,
        vx:launch*Math.cos(theta), vy:launch*Math.sin(theta)-(fountain?80:speed*.32),
        drag: fountain ? .93 : 2.7, fall: fountain ? 348 : Math.min(338,speed*.78), sway: fountain ? 29 : 9,
        phase:jitter(0,tau), spin:jitter(-7,7), size:size*jitter(.46,1.23),
        life:life*jitter(.61,1.18), start:now+jitter(0,life*118),
        color:paint[i%paint.length], type:palette==="guard"&&i%3===0 ? 1 : i%7, guard, labels,
      });
    }
    if(particles.length>640) particles.splice(0, particles.length-640);
    if(!frame){canvas.hidden=false;frame=requestAnimationFrame(step)}
  }

  let victoryTimer, coronation;
  function endVictory() {
    clearTimeout(victoryTimer);
    if (!coronation) return;
    const {sheet, previous} = coronation;
    coronation = null;
    sheet.remove();
    document.getElementById("app-root").removeAttribute("inert");
    clear();
    previous?.focus({preventScroll:true});
  }

  function showBlackCrown() {
    if (coronation) return;
    const sheet = document.createElement("section");
    sheet.className = "coronation";
    sheet.setAttribute("role","dialog");
    sheet.setAttribute("aria-modal","true");
    sheet.setAttribute("aria-labelledby","coronation-title");
    sheet.innerHTML = `<div class="coronation-prize">
      <div class="coronation-sky">
        <div class="coronation-jewel">${Pips.crown("black")}</div>
        ${Array.from({length:8}, () => Pips.icon("sparkle")).join("")}
      </div>
      <div class="coronation-copy">
        <p>Black deck cleared!</p>
        <h2 id="coronation-title">Black Crown</h2>
        <p>All 52 cards. Just you.</p>
      </div>
      <button type="button" class="primary-btn">Continue ${Pips.icon("right")}</button>
    </div>`;
    coronation = {sheet, previous:document.activeElement};
    document.getElementById("app-root").setAttribute("inert","");
    document.body.append(sheet);
    const button = sheet.querySelector("button");
    button.addEventListener("click",endVictory);
    sheet.addEventListener("keydown",e=>{
      e.stopPropagation();
      if (e.key === "Escape") endVictory();
      if (e.key === "Tab") e.preventDefault();
    });
    button.focus({preventScroll:true});
    if (reduced()) return;
    const jewel = sheet.querySelector(".coronation-jewel");
    for (const delay of [260,820,1520]) {
      setTimeout(()=>{
        if (!sheet.isConnected) return;
        const box = jewel.getBoundingClientRect();
        if (delay === 260) burst(box,"find","eclipse");
        else for (const x of [box.left,box.right]) {
          burst({left:x,top:box.bottom,width:2,height:2},"fountain","eclipse");
        }
      },delay);
    }
  }

  function victory(crown) {
    const game=document.getElementById("game");
    if (!game) return;
    if (crown?.id === "black") {
      victoryTimer = setTimeout(() => {
        if (document.body.dataset.appView === "play" && game.classList.contains("victory-effect-active")) showBlackCrown();
      }, reduced() ? 350 : 950);
      return;
    }
    if (reduced()) return;
    const rect=game.getBoundingClientRect();
    for (const wave of [0,410,820]) {
      setTimeout(()=>{
        if (!game.classList.contains("victory-effect-active") || document.body.dataset.appView!=="play") return;
        for (const left of [rect.left+16,rect.right-16]) {
          burst({left,top:rect.top+rect.height*.84,width:2,height:2},"fountain");
        }
      },wave);
    }
  }

  function find(source,item,type,fresh) {
    if (!source || reduced()) return null;
    const rare = item.rarity==="legendary";
    if (!fresh && !rare) { burst(source,"hit"); return null; }
    // Briefly put a find front and centre, then pass its location to the
    // existing in-game flight into the inventory. No extra confirmation.
    const host=document.createElement("div");
    host.className="pip-find";
    host.setAttribute("role","status");
    const content=document.createElement("div");
    const coin=document.createElement("div");
    coin.className="pip-prize "+(item.rarity || "common");
    coin.innerHTML=PipsItem.draw(item.id);
    const heading=document.createElement("p");
    heading.textContent = rare ? "Legendary!" : `New ${type}!`;
    const label=document.createElement("strong");
    label.textContent=item.name;
    content.append(heading,coin,label);
    host.append(content);
    document.getElementById("game").append(host);
    const placement=coin.getBoundingClientRect();
    const duration=rare?1150:800;
    burst(placement,"find",rare?"gold":"");
    if (rare) setTimeout(()=>{if(host.isConnected) burst(placement,"streak")},285);
    setTimeout(()=>host.remove(),duration);
    return {duration,placement};
  }

  // Back unlocks wait for the table. A new design never blocks a choice.
  let waiting=[], noticeTimer=0;
  function showBack() {
    clearTimeout(noticeTimer);
    if (!waiting.length) return;
    if (document.hidden || coronation || document.querySelector(".pip-find, .pip-back-notice, .shell-modal:not(.hidden)") ||
        (document.body.dataset.appView==="play" && (document.body.classList.contains("choice-modal-open") ||
          document.querySelector("#tutorial-overlay:not(.hidden),#victory-modal:not(.hidden)") ||
          (typeof state !== "undefined" && (state.pendingRevealAnimation || state.pauseForCheat ||
            state.powerChoiceAnimating || state.cheatChoiceAnimating || state.pendingCheatOptions?.length))))) {
      noticeTimer=setTimeout(showBack,550);
      return;
    }
    const card=waiting.at(-1), n=waiting.length;
    waiting=[];
    const note=document.createElement("div");
    note.className="pip-back-notice";
    note.setAttribute("role","status");
    note.innerHTML=`<div class="pip-notice-art">${PipsBack.render(card)}</div><div><small>${n===1?"New card back":n+" new card backs"}</small><strong></strong></div>`;
    note.querySelector("strong").textContent=n===1?card.name:"See your collection";
    document.body.appendChild(note);
    animateBack(note, 385);
    setTimeout(() => { if (note.isConnected) burst(note, "streak"); }, 295);
    setTimeout(()=>note.remove(),2460);
  }
  window.addEventListener("pips:earned",e=>{
    waiting.push(...e.detail);
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(showBack,1200);
  });
  // One clock for whichever back is on show, independent of game renders.
  // The enlarged preview responds to taps. Only one album tile stirs at a time.
  let idleTimer;
  const idleAllowed = () => !document.hidden && !reduced() && loadAnimatedBacks();
  function animateBack(host, delay=0) {
    if (!host || !idleAllowed()) return;
    const back = host.matches(".pip-back") ? host : host.querySelector(".pip-back");
    if (back) PipsBack.animate(back, delay);
    const eyes = host.matches(".pip-blink") ? host : host.querySelector(".pip-blink");
    if (!eyes) return;
    const blink = ms => eyes.animate?.([
      {transform:"scaleY(1)"}, {transform:"scaleY(.05)", offset:.39}, {transform:"scaleY(1)"},
    ], {id:"pip-idle", duration:jitter(135,205), delay:ms, easing:"ease-in-out"});
    const when = delay + (back?.querySelector('[data-gesture="hop"]') ? 580 : 0);
    blink(when);
    if (Math.random() < .11) blink(when + jitter(250,370));
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth || r.right <= 0) return false;
    const grid = el.closest(".item-grid")?.getBoundingClientRect();
    return (!grid || (r.top >= grid.top-1 && r.bottom <= grid.bottom+1)) && getComputedStyle(el).visibility === "visible";
  }
  function scheduleIdle(first=false) {
    clearTimeout(idleTimer);
    if (!idleAllowed()) return;
    idleTimer = setTimeout(() => {
      if (idleAllowed() && !document.body.classList.contains("choice-modal-open")) {
        const scope = document.querySelector(".shell-modal:not(.hidden)") || document;
        const focus = Array.from(scope.querySelectorAll(
          ".hero-back, .album-art.is-back, .shop-card-preview, #face-down-deck.card-back"
        )).find(visible);
        const tile = !focus || (focus.matches(".album-art") && Math.random() < .34);
        if (tile) {
          const options = Array.from(scope.querySelectorAll(".back-grid .pip-back, .setup-deck-picker .pip-blink")).filter(visible);
          const pick = options[Math.floor(Math.random()*options.length)];
          animateBack(pick || focus);
        } else if (!focus.querySelector(".pip-back")?.getAnimations?.({subtree:true}).some(a=>a.id==="pip-idle")) {
          animateBack(focus);
        }
      }
      scheduleIdle();
    }, first ? jitter(1400,3000) : jitter(3100,8600));
  }
  function syncBackMotion() {
    const enabled = loadAnimatedBacks();
    document.body.dataset.backMotion = enabled ? "on" : "off";
    document.querySelectorAll("[data-animate-backs]").forEach(toggle => { toggle.checked = enabled; });
    if (!idleAllowed()) {
      for (const animation of document.getAnimations?.() || []) {
        if (animation.id === "pip-idle") animation.cancel();
      }
      document.querySelectorAll(".pip-look").forEach(el => el.style.removeProperty("transform"));
    }
    scheduleIdle(true);
  }
  document.addEventListener("change", event => {
    if (event.target.matches("[data-animate-backs]")) {
      saveAnimatedBacks(event.target.checked);
      syncBackMotion();
    }
  });
  window.addEventListener("storage", event => {
    if (event.key === ANIMATED_BACKS_KEY || event.key === EFFECTS_PREFERENCE_KEY) syncBackMotion();
  });
  syncBackMotion();
  document.addEventListener("visibilitychange",()=>{if(document.hidden){clear(); endPlay();} syncBackMotion()});
  media.addEventListener?.("change", () => {
    if (document.body.classList.contains("standalone")) document.body.dataset.effects = reduced() ? "reduced" : "full";
    clear(); endPlay(); syncBackMotion();
  });
  document.addEventListener("pointerdown",e=>{
    const button=e.target.closest("button:not(:disabled),a[href]");
    if (!button||e.button!==0||reduced()) return;
    // Album actions already burst from the illustration. A tap here would
    // scatter a second set of sparks across the description that replaces it.
    if (!button.closest(".collection-info")) {
      const {left,top,width:w,height:h}=button.getBoundingClientRect();
      const x=Math.max(left,Math.min(e.clientX,left+w));
      const y=Math.max(top,Math.min(e.clientY,top+h));
      burst({left:x-16,top:y-16,width:32,height:32},"tap");
    }
    // Use individual scale so translations, rotations and existing flight
    // animations on the same button can continue independently.
    button.animate?.([{scale:"1"},{scale:".94",offset:.32},{scale:"1.03",offset:.73},{scale:"1"}],
      {duration:225,easing:"ease-out"});
  },true);
  document.addEventListener("click",e=>{
    const button=e.target.closest("button:not(:disabled)");
    if (!e.detail && button && !button.closest(".collection-info")) burst(button);
  },true);
  document.addEventListener("pointermove",e=>{
    if(e.pointerType!=="mouse" || media.matches || document.body.dataset.effects==="reduced" ||
        document.body.dataset.backMotion==="off" || document.body.classList.contains("shell-modal-open")) return;
    const el=document.querySelector(".app-view.active :is(.hero-back,.album-art,#face-down-deck,.setup-deck-card.active) .pip-look");
    if(!el) return;
    const rect=el.ownerSVGElement.getBoundingClientRect();
    const dx=(e.clientX-rect.left-rect.width/2)/Math.max(rect.width,1);
    const dy=(e.clientY-rect.top-rect.height/2)/Math.max(rect.height,1);
    el.style.transform=`translate(${4+Math.max(-5,Math.min(5,dx*6))}px,${Math.max(-6,Math.min(3,dy*4))}px)`;
  },{passive:true});
  // A play lives on a separate, non-interactive layer. Nothing here drives
  // game state. A quick guess can interrupt it, even in the middle of a swap.
  let finishPlay;
  function endPlay() {
    finishPlay?.();
    finishPlay = null;
  }

  function trail(from, to, ms, palette) {
    if (!ctx || !frame) return;
    const paint = palettes[palette] || colors;
    const now = performance.now();
    for (let i = 0; i < 35; ++i) {
      const t = i / 35;
      const f = 1 - (1 - t) ** 2;
      particles.push({
        x:from.x + (to.x - from.x)*f, y:from.y + (to.y - from.y)*f,
        vx:jitter(-78,78), vy:jitter(-46,60), fall:180, drag:1.4, sway:6,
        phase:jitter(0,tau), spin:jitter(-5,5), size:jitter(2.4,6),
        life:jitter(.23,.42), start:now + ms*t, color:paint[i%paint.length],
        type:palette==="guard" && i%3===0 ? 1 : i%2 ? 2 : 5,
      });
    }
  }

  function playCheat(cheat, before, cue, bonus) {
    endPlay();
    if (reduced() || document.hidden || !before.source.width) return;
    const {effect} = cue;
    const game = document.getElementById("game");
    const card = document.getElementById("current-card");
    const deck = document.getElementById("face-down-deck");
    const call = game.querySelector(".pip-call");
    const hand = game.querySelector(`[data-cheat-entry-id="${CSS.escape(cheat.id)}"]`);
    if (effect === "blocked") {
      const shake = hand || call;
      shake?.animate([{translate:"0"}, {translate:"-5px"}, {translate:"4px"}, {translate:"-2px"}, {translate:"0"}],
        {duration:245});
      burst(before.source, "miss");
      return;
    }

    const right = ["peek","stack","burn","deck"].includes(effect);
    const target = effect === "energy" ? document.getElementById("header-energy-metric") :
      effect === "pick" ? document.getElementById("cheat-progress") : right ? deck : card;
    const palette = ({guard:"guard", charge:"charge", burn:"fire", peek:"blue", goal:"gold",
      stack:"magic", swap:"charge", deck:"magic", energy:"gold"})[effect] || "gold";
    const fast = document.body.dataset.fastReveal === "true";
    const timing = fast ? .7 : 1;
    const flight = (effect === "change" ? 162 : 245) * timing;
    const layer = document.createElement("div");
    layer.className = "cheat-play";
    layer.dataset.effect = effect;
    layer.setAttribute("aria-hidden", "true");
    game.appendChild(layer);
    const animations = [], timers = [];
    const after = (delay, action) => timers.push(setTimeout(action, delay));
    finishPlay = () => {
      timers.forEach(clearTimeout);
      animations.forEach(animation => animation.cancel());
      layer.remove();
    };
    after(1100 * timing, endPlay);
    const move = (el, frames, duration, delay = 0, easing = "ease-out") => {
      if (el) animations.push(el.animate(frames, { duration:duration * timing, delay, easing, fill:"both" }));
    };
    const place = (el, rect) => {
      Object.assign(el.style, { position:"absolute", left:rect.left + "px", top:rect.top + "px",
        width:rect.width + "px", height:rect.height + "px" });
      layer.appendChild(el);
      return el;
    };
    const center = r => ({ x:r.left + r.width/2, y:r.top + r.height/2 });
    const shift = (a,b) => `${b.x - a.x}px ${b.y - a.y}px`;
    const leftBox = card.parentElement.getBoundingClientRect();
    const rightBox = deck.parentElement.getBoundingClientRect();
    const from = center(before.source);
    const bounds = target === deck ? rightBox : target === card ? leftBox : target.getBoundingClientRect();
    const to = center(bounds);
    const size = Math.min(86, leftBox.width * .5);
    const coin = place(document.createElement("div"), {
      left:from.x - size/2, top:from.y - size/2, width:size, height:size,
    });
    coin.className = "play-token";
    coin.innerHTML = PipsItem.draw(cheat.id);
    if (effect === "charge" || effect === "swap") {
      to.x = (center(leftBox).x + center(rightBox).x)/2;
      to.y = leftBox.bottom - leftBox.height*.24;
    }
    if (effect === "peek") to.y += rightBox.height * .23;
    if (call) call.style.animationDelay = Math.round(flight * .68) + "ms";
    burst(before.source, "ping", palette);
    const badge = card.querySelector(`[data-badge="${CSS.escape(cheat.id)}"]`);
    const arrive = shift(from, to);
    // A lasting effect lands as a sticker on the card. Short-lived ones
    // dissolve at the point of impact.
    const total = flight/timing + 300;
    const travel = [
      {translate:"0 0", easing:"cubic-bezier(.22,.45,.49,1)"},
      {translate:arrive, offset:flight/(total*timing)},
    ];
    if (badge) {
      travel.push({translate:arrive, offset:.62, easing:"ease-in-out"},
        {translate:shift(from, center(badge.getBoundingClientRect()))});
    } else {
      travel.push({translate:arrive});
    }
    move(coin, travel, total, 0, "linear");
    move(coin, [
      {transform:`rotate(-16deg) scale(${before.source.width/size})`},
      {transform:"rotate(8deg) scale(1.17)",offset:.37},
      {transform:"rotate(-4deg) scale(.95)",offset:.49},
      {transform:"rotate(0deg) scale(1.03)",offset:.64,opacity:1},
      {transform:badge ? "rotate(-6deg) scale(.43)" : "rotate(12deg) scale(.68)",opacity:0},
    ], total, 0, "linear");
    trail(from, to, flight, palette);
    const pulse = el => move(el, [
      {scale:"1"}, {scale:"1.17",offset:.27}, {scale:".95",offset:.62}, {scale:"1"},
    ], 360, flight);
    const pop = (el, kind = "hit", paint = palette) => after(flight, () => {
      if (game.offsetWidth && !reduced()) burst(el, kind, paint);
    });
    const nudges = () => {
      for (const dir of ["up", "down"]) {
        const button = document.getElementById(`nudge-${dir}-btn`);
        const landing = center(button.getBoundingClientRect());
        const token = place(document.createElement("div"), {
          left:to.x - 19, top:to.y - 19, width:38, height:38,
        });
        token.className = "play-token";
        token.innerHTML = PipsItem.draw("nudge_" + dir);
        move(token, [{translate:"0 0", scale:".2", opacity:0}, {opacity:1,scale:"1.15",offset:.3},
          {translate:shift(to, landing), scale:".7",opacity:0}], 270, flight*.68, "ease-in-out");
        move(button, [{scale:"1"}, {scale:"1.18",offset:.32}, {scale:"1"}], 290, flight+100*timing);
        after(flight+148*timing, () => burst(button,"hit","charge"));
      }
    };
    if (effect === "charge" || bonus) nudges();
    if (effect === "charge") return;
    if (effect === "energy" || effect === "pick") {
      pulse(target);
      pop(target, "streak");
      return;
    }
    if (effect === "swap") {
      const old = place(before.outgoing, leftBox);
      const across = shift(center(leftBox), center(rightBox));
      move(old, [{translate:"0 0"}, {translate:across}], 360, 0, "ease-in-out");
      move(old, [
        {transform:"perspective(690px) rotateY(0deg)"},
        {transform:"perspective(690px) translateY(11%) rotate(8deg) scale(.87)",offset:.45},
        {transform:"perspective(690px) rotateY(-90deg) scale(.81)",opacity:0},
      ], 360, 0, "ease-in");
      move(card, [{translate:across}, {translate:"0 0"}], 370, 30*timing, "cubic-bezier(.4,0,.4,1)");
      move(card, [
        {transform:"perspective(690px) rotateY(90deg)"},
        {transform:"perspective(690px) translateY(-7%) rotate(-7deg)",offset:.57},
        {transform:"none"},
      ], 370, 30*timing, "ease-in-out");
      pop(rightBox, "hit", "blue");
      after(365 * timing, () => burst(leftBox, "hit", "guard"));
      return;
    }

    if (effect === "stack") {
      // Fan anonymous backs so the effect never gives away a hidden card.
      for (const sign of [-1, 1]) {
        const copy = place(document.createElement("div"), rightBox);
        copy.className = "card-back play-stack-copy";
        copy.dataset.design = deck.dataset.design;
        copy.style.setProperty("--back", deck.style.getPropertyValue("--back"));
        copy.innerHTML = PipsBack.render(getSelectedCardBackCosmetic());
        move(copy, [
          {transform:"none",opacity:0}, {opacity:1,offset:.14},
          {transform:`translate(${sign*10}%, -5%) rotate(${sign*10}deg)`,offset:.48},
          {transform:"none",opacity:1,offset:.93}, {opacity:0},
        ], 415, flight*.55, "ease-in-out");
      }
    } else if (effect === "burn") {
      const top = place(before.outgoing, rightBox);
      move(top, [
        {transform:"none"}, {transform:"translateY(-8%) rotate(5deg)",offset:.38},
        {transform:"rotate(-17deg) scale(.25)",opacity:0},
      ], 356, 35*timing, "ease-in");
    } else if (effect === "peek") {
      if (loadAnimatedBacks()) move(deck.querySelector(".pip-look"), [
        {transform:"translate(0,0)"}, {transform:"translate(3px,-6px)",offset:.23},
        {transform:"translate(3px,-6px)",offset:.72}, {transform:"translate(0,0)"},
      ], 765, flight*.62);
      for (const [i, value] of Array.from(call?.querySelectorAll(".call-value") || []).entries()) {
        move(value, [
          {scale:".55",opacity:0}, {scale:"1.15",opacity:1,offset:.6}, {scale:"1"},
        ], 210, flight + i*45*timing);
      }
    }
    if (badge) move(badge, [
      {transform:"scale(.1)",opacity:0},
      {transform:"scale(1.28) rotate(-8deg)",opacity:1,offset:.41},
      {transform:"none"},
    ], 262, flight + 192*timing);
    if (effect !== "change") move(target, [
      {transform:"none"},
      {transform:"translateY(2%) scale(1.04,.93)",offset:.18},
      {transform:`translateY(-3%) rotate(${right ? 3 : -3}deg) scale(.99,1.04)`,offset:.5},
      {transform:"none"},
    ], 386, flight*.72, "ease-in-out");

    const ring = place(document.createElement("div"), bounds);
    ring.className = "play-ring";
    ring.style.borderColor = palettes[palette][0];
    move(ring, [{scale:".96",opacity:0}, {scale:"1.04",opacity:1,offset:.23},
      {scale:"1.18",opacity:0}], 345, flight*.76);
    pop(bounds, cheat.rarity === "legendary" ? "streak" : "hit");
    if (badge) after(flight + 283*timing, () => burst(badge, "ping", palette));
  }
  return { reduced, burst, animateBack, syncBackMotion, victory, showBlackCrown, endVictory, find, clear, playCheat, endPlay };
})();
