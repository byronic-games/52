// Each back has a distinct silhouette. Draw the same artwork at every scale,
// from the small album thumbnails to the card turning over on the table.
const PipsBack = (() => {
  const { ink, red, milk, gold, blue, eyes, suit, smile } = Pips;
  const sky = "#8eddf9", peach = "#ff906e", leaf = "#15975e", lemon = "#ffdf60";
  const palette = {
    classic: blue, blush: "#ff879b", daisy: "#6fc79b", cheddar: "#ff9866",
    small_fry: "#3f96db", puddle: "#65cbe8", dozy: "#9582d9", hop: "#9ad9ce",
    sunny: "#599def", cookie: "#efabb0", sprout: "#79c5b2", little_planet: "#423d87",
    wild_berry: "#ffc3c7", honeybee: "#85b9ef", lemon: "#27b8a0", panda: "#f89990",
    boo: "#8054b5", egg: "#ffa554", seal: "#7aa4ed", yarn: "#f6c367",
    rocket: "#2954a7", checker: "#58489d", crowned: "#a03155", lucky: "#08775c",
    shooting_star: "#453785", eclipse: "#142442", midnight_stars: "#22356d",
    neon_table: "#362661", royal_felt: "#146444",
  };
  const group = (x,y,content,rotation=0) => `<g transform="translate(${x} ${y}) rotate(${rotation})">${content}</g>`;
  const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const oval = (x,y,rx,ry,c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const path = (d,c) => `<path d="${d}" fill="${c}"/>`;
  const line = (d,c,w=4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const round = (n, draw) => Array.from({length:n},(_,i) => group(0,0,draw(i),360*i/n)).join("");
  // Keep the artwork in its resting pose. Only wrappers around moving parts
  // animate, so an ear can flick without moving the card or its hit area.
  const part = (action, content, origin="center", delay=0) =>
    `<g data-gesture="${action}" data-delay="${delay}" style="transform-origin:${origin}"${moves[action].hidden ? ' opacity="0"' : ""}>${content}</g>`;
  const twinkle = (x,y,s,c=milk,delay=0) => group(x,y,part("glint",
    `<path d="M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10" fill="${c}" transform="scale(${s})"/>`,"center",delay));
  const whiskers = (x,y,n) =>
    part("twitch",line(`M-${x} ${y}l-${n}-3m${n} 9l-${n-2} 5`,ink,2.8),"right center")
    +part("flick",line(`M${x} ${y}l${n}-3m-${n} 9l${n-2} 5`,ink,2.8),"left center",65);
  const star = (c=lemon) => path("M-6-38Q0-50 6-38L16-19 38-16Q49-14 41-6L24 10 29 33Q30 45 19 39L0 28-19 39Q-30 45-29 33L-24 10-41-6Q-49-14-38-16L-16-19Z",c);
  const blush = () => oval(-23,5,6,4,"#ff948c")+oval(23,5,6,4,"#ff948c");
  const crown = path("M-40-20Q-41-27-35-23L-18-9-4-31Q0-37 4-31L18-9 35-23Q41-27 40-20L32 22H-32Z",lemon)
    + line("M-30 29H30",gold,7);
  const art = {
    classic: () => eyes(0,0,1.26),
    blush: () => path("M-43-5-41-34Q-40-42-32-36L-15-24Q0-28 15-24L32-36Q40-42 41-34L43-5C57 50-57 50-43-5",milk)
      + line("M-9-23v7M0-24v11M9-23v7","#ffa763",5) + blush() + smile(0,3,1.18,ink,true)
      + whiskers(32,8,21),
    daisy: () => part("petals",round(7,()=>oval(0,-30,15,20,milk)))+dot(0,0,25,lemon)+smile(0,1),
    cheddar: () => part("jiggle",path("M-41-10 8-39Q29-35 41-8V26Q41 33 34 33H-36Q-42 33-42 27Z",lemon)
      + path("M-42-8 8-39Q29-35 41-8Z","#fff08c")+dot(-30,22,7,gold)+dot(34,1,5,gold)+dot(17,-19,6,gold)+smile(0,10,1.23),"center bottom"),
    small_fry: () => part("swim",part("tail",path("M18 0 49-20Q55-24 54-17L54 17Q55 24 49 20Z",peach),"left center")
      +path("M-22-14Q-16-44 13-34L9-10M-13 13Q-6 41 12 33L8 10",peach)
      +oval(-8,0,38,28,"#ffb353")+smile(-15,1,1.08))
      +part("bubble",dot(-50,-24,5,sky),"center",210)+part("bubble",dot(-41,-43,8,sky)),
    puddle: () => part("bob",path("M-29 1Q-12 9 6 6Q24 3 37-6Q46-12 44 0C42 43-27 50-33 11Z",lemon)
      +dot(-13,-12,28,lemon)+oval(-38,-8,14,7,"#ff7639")+dot(-24,-15,4,ink)
      +part("wave",oval(10,17,15,8,gold),"left center",230))
      +part("ripples",line("M-46 35H32 M-20 45H49",milk,3)),
    dozy: () => part("inhale",path("M-39-12C-39-47 27-47 36-15L45 22Q46 30 38 30H-31Q-42 30-42 21Z",milk)
      +line("M-22-3q7 10 14 0m11 0q7 10 14 0",ink,3.7)+oval(-2,10,4,5,ink),"center bottom")
      +part("snore",line("M28-31h12l-12 13h12",milk,4),"center",420)
      +part("snore",line("M40-56h17L40-39h17",milk,4),"center",160),
    hop: () => part("hop",dot(-23,-17,19,leaf)+dot(23,-17,19,leaf)+oval(0,7,42,30,leaf)
      +eyes(0,-14,1.23)+line("M-12 12q12 11 24 0",ink,4)+oval(-25,11,5,3,peach)+oval(25,11,5,3,peach),"center bottom"),
    sunny: () => part("rays",round(10,()=>line("M0-41v-9",lemon,6)))+dot(0,0,34,lemon)+blush()+smile(0,1,1.18),
    cookie: () => part("nibble",dot(0,0,42,"#e5a05b")+dot(0,-3,39,"#ffd08b")
      +[[-26,13,6],[8,-26,6],[-20,-19,7],[18,21,5],[1,27,4],[29,1,5]].map(([x,y,r])=>dot(x,y,r,"#8c5035")).join("")
      +dot(33,-30,14,palette.cookie)+dot(23,-36,9,palette.cookie)+smile(0,1,1.2))
      +part("crumb",dot(42,-20,3.5,"#ffd08b"))+part("crumb",dot(46,-28,2.5,"#8c5035"),"center",120),
    sprout: () => path("M-27 3Q-28-6-21-6H21Q28-6 27 3L21 35H-21Z","#ffb980")
      +part("sway",line("M0-10v-22",leaf,5)+path("M0-25Q-33-20-39-50Q-5-54 0-25M0-15Q4-51 38-43Q36-16 0-15",leaf),"center bottom")
      +line("M-29-6H29","#f7735e",11)+smile(0,16),
    little_planet: () => group(0,0,dot(0,0,35,"#ef98ba")
      +part("orbit",line("M-34-9C-78-4-58 11 1 11S77-5 34-9",lemon,6))+smile(0,-10,.98),-18)
      +twinkle(41,-43,.95)+twinkle(-46,40,.6,milk,530),
    wild_berry: () => part("swing",path("M-33 7C-56-46 57-46 33 7Q0 78-33 7",red)
      +[[-25,-3],[24,-3],[-14,17],[13,17],[0,28]].map(([x,y])=>oval(x,y,2,3,"#ffb1a1")).join("")+smile(0,3,.9,ink),"center top")
      +path("M0-26q-21-22-31-8l17 9-12 10q17 4 26-7 9 11 26 7L15-25 31-34Q21-48 0-26",leaf),
    honeybee: () => part("hover",part("flutter",oval(-14,-25,12,21,milk),"right bottom")
      +part("flutter",oval(12,-25,12,21,milk),"left bottom",42)
      +oval(0,4,38,26,lemon)+path("M12-21Q27 3 12 29L22 26Q36 2 22-18ZM-4-22Q8 3-4 30L4 30Q18 3 4-22Z",ink)
      +smile(-19,5,.76)+line("M41 7q15 3 16-12",milk,2.7)),
    lemon: () => path("M-39 9C-50-25 12-51 36-23Q50-22 44-9C51 29-8 49-35 22Q-55 26-39 9",lemon)
      +part("wave",path("M29-25Q22-55 54-49Q50-24 29-25",leaf),"left bottom")+smile(0,1,1.12,ink,true)+part("flush",blush(),"center",185),
    panda: () => part("tilt",dot(-28,-25,16,ink)+dot(28,-25,16,ink)+oval(0,0,42,37,milk)
      +oval(-18,-2,10,13,ink)+oval(18,-2,10,13,ink)+part("glance",dot(-16,-5,3,milk)+dot(20,-5,3,milk))
      +oval(0,7,6,4,ink)+line("M-5 14q5 6 10 0",ink,2.8)),
    boo: () => part("float",path("M-37-8C-37-57 37-57 37-8V34Q37 43 29 37L19 30 8 38Q0 44-8 38L-20 30-30 37Q-37 41-37 33Z",milk)
      +oval(-14,-6,5,7,ink)+oval(14,-6,5,7,ink)+part("ooh",oval(0,9,5,7,ink))+blush())+twinkle(47,-33,.9,lemon,510),
    egg: () => path("M-42-18Q-34-45 0-41Q28-37 30-17C32-4 54-9 48 20Q39 48 14 40C-14 30-53 46-48 13Q-47 0-42-18",milk)
      +part("wobble",dot(0,2,24,"#ffbf23")+smile(0,3,.96)),
    seal: () => oval(0,0,45,38,milk)+oval(0,9,17,12,"#d8ecf6")
      +part("sniff",oval(0,3,6,4,ink))+dot(-20,-6,4,ink)+dot(20,-6,4,ink)
      +line("M0 6q-2 9-9 6m9-6q2 9 9 6",ink,2.8)+whiskers(23,8,28),
    yarn: () => part("slack",line("M2 36Q21 62 33 40T57 41","#d54770",5),"right center")
      +part("roll",dot(0,0,39,"#e95884")
      +line("M-32-10Q-8-26 27-19M-20-25Q-2-33 23-26M-29 18Q-6 27 28 14M-20 28Q8 36 25 25","#ffb4cb",4)+smile(0,1,1,ink,true)),
    rocket: () => group(0,0,part("launch",part("flame",path("M-12 27Q-10 52 0 58Q10 52 12 27",lemon),"center top")
      +path("M-13 0Q-34 8-35 37L0 26 35 37Q33 9 13 0",red)
      +path("M-17 30Q-35-23 0-54Q35-23 17 30Z",milk)+path("M-18-28Q-11-48 0-54Q11-47 18-28",red)+dot(0,-1,15,sky)+smile(0,-1,.65)),32)
      +twinkle(-33,-36,1,milk,390)+twinkle(35,29,.7),
    checker: () => Array.from({length:9},(_,i)=>{
      const x=i%3, y=Math.floor(i/3);
      const tile=`<rect x="${x*30-45}" y="${y*30-45}" width="30" height="30" rx="5" fill="${i%2 ? "#a397fc" : milk}"/>`;
      return i===4 ? tile : part("tile",tile,"center",(x+y)*130);
    }).join("")+smile(0,0,.84),
    crowned: () => part("bow",crown+smile(0,5,1.22))+twinkle(-24,-46,.8,milk,250)+twinkle(30,-39,.56,milk,610),
    lucky: () => round(4,i=>part("leaf",suit("♥",0,-23,39,"#93e98c"),"center bottom",i*150))+dot(0,0,17,lemon)+smile(0,1,.75),
    shooting_star: () => part("wish",line("M-51 32 10-5","#f381a5",10)+line("M-42 44 10 9",sky,8)
      +group(8,-9,star()+smile(0,2,1.18,ink,true),10))+twinkle(-46,-40,.75,milk,270),
    eclipse: () => dot(0,0,46,"#fa8639")+dot(0,0,43,lemon)+part("transit",dot(-3,0,39,palette.eclipse)
      +eyes(-2,0,.94))+twinkle(37,-25,1.32)+twinkle(-40,39,.68,milk,1170),
    midnight_stars: () => part("cradle",dot(0,0,38,lemon)+dot(18,-13,34,palette.midnight_stars))
      +twinkle(19,-12,1.7,milk,340)+twinkle(-28,-40,.7)+twinkle(41,27,.85,milk,950),
    neon_table: () => part("neon",line("M0-46 39 0 0 46-39 0Z","#ff8bd1",6),"center",240)
      +part("neon",line("M0-27 22 0 0 27-22 0Z","#63f6fd",5)),
    royal_felt: () => round(4,i=>part("spade",suit("♠",0,-30,27,lemon),"center",i*175))+dot(0,0,8,milk),
  };
  // Poses are local to the part, in the 160 × 224 drawing. Ease between
  // poses and return to rest. No idle drawing loop and no gameplay RNG.
  const pose = (duration, ...steps) => ({duration, frames:["none",...steps,"none"]});
  const drift = (duration, frames, opacity, hidden=false) => ({duration,frames,opacity,hidden});
  const moves = {
    twitch: pose(590,"rotate(10deg)","rotate(-6deg)","rotate(3deg)"),
    flick: pose(590,"rotate(-10deg)","rotate(6deg)","rotate(-3deg)"),
    petals: pose(1980,"rotate(18deg) scale(1.06)","rotate(-5deg)"),
    jiggle: pose(930,"skewX(-5deg) scale(1.04,.93)","skewX(3deg) scale(.97,1.04)","skewX(-1deg)"),
    swim: pose(1710,"translate(-5px,-2px) rotate(4deg)","translate(-3px,2px)"),
    tail: pose(880,"scaleX(.69) rotate(8deg)","rotate(-6deg)","scaleX(.77) rotate(6deg)"),
    bubble: drift(1510,["none","translate(3px,-8px)","translate(-1px,-18px) scale(.6)","scale(.25)","none"],[1,1,0,0,1]),
    bob: pose(1790,"translate(-2px,-4px) rotate(-4deg)","translate(1px,1px) rotate(2deg)"),
    wave: pose(1020,"rotate(-15deg)","rotate(4deg)","rotate(-5deg)"),
    ripples: pose(1910,"translateX(4px) scaleX(1.07)","translateX(-3px) scaleX(.95)"),
    inhale: pose(2430,"scale(1.035,1.085)"),
    snore: drift(1990,["none","translate(3px,-6px)","translate(6px,-12px) scale(.7)","scale(.5)","none"],[1,1,0,0,1]),
    hop: pose(880,"scale(1.07,.91)","translateY(-9px) scale(.96,1.03)","scale(1.05,.95)"),
    rays: drift(2300,["none","rotate(18deg) scale(1.13)","rotate(36deg)"],[1,.85,1]),
    nibble: pose(790,"rotate(-5deg)","rotate(2deg)","rotate(-2deg)"),
    crumb: drift(970,["scale(.2)","translate(6px,-5px)","translate(10px,5px)","translate(13px,31px) scale(.6)"],[0,1,1,0],true),
    sway: pose(2040,"rotate(-10deg)","rotate(7deg)","rotate(-2deg)"),
    orbit: pose(2470,"rotate(6deg) scaleY(.85)","rotate(-3deg) scaleY(1.15)"),
    swing: pose(1720,"rotate(8deg)","rotate(-5deg)","rotate(2deg)"),
    hover: pose(1650,"translate(-3px,-6px) rotate(4deg)","translate(3px,-4px) rotate(-2deg)"),
    flutter: pose(940,"scaleY(.66)","scaleY(1.06)","scaleY(.6)","scaleY(1.04)","scaleY(.73)"),
    flush: pose(1190,"scale(1.035,1.38)"),
    tilt: pose(1730,"rotate(-8deg)","rotate(-7deg)"),
    glance: pose(1340,"translate(-4px,1px)","translate(-4px,1px)"),
    float: pose(2090,"translate(4px,-7px) rotate(4deg)","translate(-3px,-5px) rotate(-3deg)"),
    ooh: pose(1410,"scale(1.35,1.25)"),
    wobble: pose(1130,"translateX(3px) scale(1.1,.89)","translateX(-2px) scale(.91,1.08)","scale(1.05,.95)"),
    sniff: pose(650,"translateY(-2px) scale(1.1)","none","translateY(-2px)"),
    roll: pose(1590,"translateX(-6px) rotate(-9deg)","translateX(3px) rotate(4deg)"),
    slack: pose(1590,"scale(1.11,.84)","scale(.95,1.08)"),
    launch: pose(1720,"translateY(2px)","translateY(-7px)","translateY(-5px)"),
    flame: pose(1430,"scaleY(.72)","scaleY(1.21)","scaleY(.87)","scaleY(1.15)","scaleY(.91)"),
    tile: pose(680,"scale(.77) rotate(7deg)"),
    bow: pose(1380,"translateY(4px) rotate(-6deg)","translateY(-2px) rotate(3deg)"),
    leaf: pose(780,"scale(1.1,1.14) rotate(7deg)"),
    wish: pose(1610,"translate(-3px,2px)","translate(7px,-6px) rotate(-4deg)"),
    transit: pose(2600,"translateX(6px)"),
    cradle: pose(2540,"rotate(-9deg)","rotate(5deg)"),
    glint: drift(1040,["none","scale(.65) rotate(-9deg)","scale(1.22) rotate(11deg)","none"],[1,.55,1,1]),
    neon: drift(1540,["none","scale(.95)","scale(1.1)","none"],[1,.73,1,1]),
    spade: pose(800,"translateY(-5px) scale(1.08)"),
    heart: drift(1570,["scale(.3)","translateY(-6px) scale(1.1)","translateY(-10px)","translateY(-16px) scale(.7)"],[0,1,1,0],true),
    sound: drift(1120,["scaleY(.1)","scaleY(1)","scaleY(.45)","scaleY(.78)","scaleY(.1)"],[0,1,1,1,0],true),
    note: drift(1590,["scale(.4)","translate(2px,-5px) rotate(-7deg)","translate(4px,-11px)","translate(8px,-18px) rotate(9deg)"],[0,1,1,0],true),
    sparkle: drift(1270,["scale(.1)","scale(1.1) rotate(9deg)","scale(.1) rotate(32deg)"],[0,1,0],true),
  };

  function animate(back, delay=0) {
    if (!back?.animate) return;
    for (const el of back.querySelectorAll("[data-gesture]")) {
      const {frames, duration, opacity} = moves[el.dataset.gesture];
      el.animate(frames.map((transform,i) => ({
        transform, ...(opacity ? {opacity:opacity[i]} : {}), easing:"ease-in-out",
      })), {id:"pip-idle", duration, delay:delay + Number(el.dataset.delay)});
    }
  }

  // Printed backs get accents in open space. Never distort the source image.
  function printDetails(id) {
    if (id === "oll_logo") return part("heart",suit("♥",137,179,22,"#ef0030"));
    if (id === "muse_logo") return [6,12,17,10,7].map((h,i)=>
      part("sound",line(`M${64+i*8} 150v-${h}`,"#111",4),"center bottom",i*87)).join("");
    if (id === "maraoke") return part("note",group(81,88,
      dot(0,0,6,"#dc117e")+line("M4 0v-17l8 3","#dc117e",4),-14));
    return part("sparkle",twinkle(33,47,1.35,milk))
      +part("sparkle",twinkle(124,165,1,gold),"center",570);
  }

  const backCache = new Map();
  function render(cosmetic) {
    if (cosmetic.image) {
      const src = String(cosmetic.image).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
      return `<span class="pip-back pip-print" aria-hidden="true"><img alt="" draggable="false" class="pip-custom-back" src="${src}">
        <svg viewBox="0 0 160 224" stroke-linecap="round">${printDetails(cosmetic.id)}</svg></span>`;
    }
    const id = Object.hasOwn(art,cosmetic.id) ? cosmetic.id : "classic";
    if (!backCache.has(id)) {
      backCache.set(id, `<svg class="pip-back" aria-hidden="true" viewBox="0 0 160 224" stroke-linecap="round" stroke-linejoin="round" style="background:${palette[id]}">${group(80,112,art[id]())}</svg>`);
    }
    return backCache.get(id);
  }

  return { render, palette, animate };
})();
