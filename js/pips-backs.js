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
  const twinkle = (x,y,s,c=milk) => group(x,y,`<path d="M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10" fill="${c}" transform="scale(${s})"/>`);
  const star = (c=lemon) => path("M-6-38Q0-50 6-38L16-19 38-16Q49-14 41-6L24 10 29 33Q30 45 19 39L0 28-19 39Q-30 45-29 33L-24 10-41-6Q-49-14-38-16L-16-19Z",c);
  const blush = () => oval(-23,5,6,4,"#ff948c")+oval(23,5,6,4,"#ff948c");
  const crown = path("M-40-20Q-41-27-35-23L-18-9-4-31Q0-37 4-31L18-9 35-23Q41-27 40-20L32 22H-32Z",lemon)
    + line("M-30 29H30",gold,7);
  const art = {
    classic: () => eyes(0,0,1.26),
    blush: () => path("M-43-5-41-34Q-40-42-32-36L-15-24Q0-28 15-24L32-36Q40-42 41-34L43-5C57 50-57 50-43-5",milk)
      + line("M-9-23v7M0-24v11M9-23v7","#ffa763",5) + blush() + smile(0,3,1.18,ink,true)
      + line("M-32 8l-21-3 M-33 14l-18 4 M32 8l21-3 M33 14l18 4",ink,2.8),
    daisy: () => round(7,()=>oval(0,-30,15,20,milk))+dot(0,0,25,lemon)+smile(0,1),
    cheddar: () => path("M-41-10 8-39Q29-35 41-8V26Q41 33 34 33H-36Q-42 33-42 27Z",lemon)
      + path("M-42-8 8-39Q29-35 41-8Z","#fff08c")+dot(-30,22,7,gold)+dot(34,1,5,gold)+dot(17,-19,6,gold)+smile(0,10,1.23),
    small_fry: () => path("M18 0 49-20Q55-24 54-17L54 17Q55 24 49 20Z",peach)
      +path("M-22-14Q-16-44 13-34L9-10M-13 13Q-6 41 12 33L8 10",peach)
      +oval(-8,0,38,28,"#ffb353")+smile(-15,1,1.08)+dot(-50,-24,5,sky)+dot(-41,-43,8,sky),
    puddle: () => path("M-29 1Q-12 9 6 6Q24 3 37-6Q46-12 44 0C42 43-27 50-33 11Z",lemon)
      +dot(-13,-12,28,lemon)+oval(-38,-8,14,7,"#ff7639")+dot(-24,-15,4,ink)
      +oval(10,17,15,8,gold)+line("M-46 35H32 M-20 45H49",milk,3),
    dozy: () => path("M-39-12C-39-47 27-47 36-15L45 22Q46 30 38 30H-31Q-42 30-42 21Z",milk)
      + line("M-22-3q7 10 14 0m11 0q7 10 14 0",ink,3.7)+oval(-2,10,4,5,ink)
      +line("M28-31h12l-12 13h12M40-56h17L40-39h17",milk,4),
    hop: () => dot(-23,-17,19,leaf)+dot(23,-17,19,leaf)+oval(0,7,42,30,leaf)
      +eyes(0,-14,1.23)+line("M-12 12q12 11 24 0",ink,4)+oval(-25,11,5,3,peach)+oval(25,11,5,3,peach),
    sunny: () => round(10,()=>line("M0-41v-9",lemon,6))+dot(0,0,34,lemon)+blush()+smile(0,1,1.18),
    cookie: () => dot(0,0,42,"#e5a05b")+dot(0,-3,39,"#ffd08b")
      +[[-26,13,6],[8,-26,6],[-20,-19,7],[18,21,5],[1,27,4],[29,1,5]].map(([x,y,r])=>dot(x,y,r,"#8c5035")).join("")
      +dot(33,-30,14,palette.cookie)+dot(23,-36,9,palette.cookie)+smile(0,1,1.2),
    sprout: () => path("M-27 3Q-28-6-21-6H21Q28-6 27 3L21 35H-21Z","#ffb980")
      +line("M0-10v-22",leaf,5)+path("M0-25Q-33-20-39-50Q-5-54 0-25M0-15Q4-51 38-43Q36-16 0-15",leaf)
      +line("M-29-6H29","#f7735e",11)+smile(0,16),
    little_planet: () => group(0,0,dot(0,0,35,"#ef98ba")
      +line("M-34-9C-78-4-58 11 1 11S77-5 34-9",lemon,6)+smile(0,-10,.98),-18)
      +twinkle(41,-43,.95)+twinkle(-46,40,.6),
    wild_berry: () => path("M-33 7C-56-46 57-46 33 7Q0 78-33 7",red)
      +path("M0-26q-21-22-31-8l17 9-12 10q17 4 26-7 9 11 26 7L15-25 31-34Q21-48 0-26",leaf)
      +[[-25,-3],[24,-3],[-14,17],[13,17],[0,28]].map(([x,y])=>oval(x,y,2,3,"#ffb1a1")).join("")+smile(0,3,.9,ink),
    honeybee: () => oval(-14,-25,12,21,milk)+oval(12,-25,12,21,milk)
      +oval(0,4,38,26,lemon)+path("M12-21Q27 3 12 29L22 26Q36 2 22-18ZM-4-22Q8 3-4 30L4 30Q18 3 4-22Z",ink)
      +smile(-19,5,.76)+line("M41 7q15 3 16-12",milk,2.7),
    lemon: () => path("M-39 9C-50-25 12-51 36-23Q50-22 44-9C51 29-8 49-35 22Q-55 26-39 9",lemon)
      +path("M29-25Q22-55 54-49Q50-24 29-25",leaf)+smile(0,1,1.12,ink,true)+blush(),
    panda: () => dot(-28,-25,16,ink)+dot(28,-25,16,ink)+oval(0,0,42,37,milk)
      +oval(-18,-2,10,13,ink)+oval(18,-2,10,13,ink)+dot(-16,-5,3,milk)+dot(20,-5,3,milk)
      +oval(0,7,6,4,ink)+line("M-5 14q5 6 10 0",ink,2.8),
    boo: () => path("M-37-8C-37-57 37-57 37-8V34Q37 43 29 37L19 30 8 38Q0 44-8 38L-20 30-30 37Q-37 41-37 33Z",milk)
      +oval(-14,-6,5,7,ink)+oval(14,-6,5,7,ink)+oval(0,9,5,7,ink)+blush()+twinkle(47,-33,.9,lemon),
    egg: () => path("M-42-18Q-34-45 0-41Q28-37 30-17C32-4 54-9 48 20Q39 48 14 40C-14 30-53 46-48 13Q-47 0-42-18",milk)
      +dot(0,2,24,"#ffbf23")+smile(0,3,.96),
    seal: () => oval(0,0,45,38,milk)+oval(0,9,17,12,"#d8ecf6")
      +oval(0,3,6,4,ink)+dot(-20,-6,4,ink)+dot(20,-6,4,ink)
      +line("M0 6q-2 9-9 6m9-6q2 9 9 6M-23 8l-28-1M-23 14l-25 6M23 8l28-1M23 14l25 6",ink,2.8),
    yarn: () => line("M2 36Q21 62 33 40T57 41","#d54770",5)+dot(0,0,39,"#e95884")
      +line("M-32-10Q-8-26 27-19M-20-25Q-2-33 23-26M-29 18Q-6 27 28 14M-20 28Q8 36 25 25","#ffb4cb",4)+smile(0,1,1,ink,true),
    rocket: () => group(0,0,path("M-12 27Q-10 52 0 58Q10 52 12 27",lemon)
      +path("M-13 0Q-34 8-35 37L0 26 35 37Q33 9 13 0",red)
      +path("M-17 30Q-35-23 0-54Q35-23 17 30Z",milk)+path("M-18-28Q-11-48 0-54Q11-47 18-28",red)+dot(0,-1,15,sky)+smile(0,-1,.65),32)
      +twinkle(-33,-36,1)+twinkle(35,29,.7),
    checker: () => Array.from({length:9},(_,i)=>`<rect x="${i%3*30-45}" y="${Math.floor(i/3)*30-45}" width="30" height="30" rx="5" fill="${i%2 ? "#a397fc" : milk}"/>`).join("")+smile(0,0,.84),
    crowned: () => crown+smile(0,5,1.22)+twinkle(-24,-46,.8)+twinkle(30,-39,.56),
    lucky: () => round(4,()=>suit("♥",0,-23,39,"#93e98c"))+dot(0,0,17,lemon)+smile(0,1,.75),
    shooting_star: () => line("M-51 32 10-5","#f381a5",10)+line("M-42 44 10 9",sky,8)+group(8,-9,star()+smile(0,2,1.18,ink,true),10)+twinkle(-46,-40,.75),
    eclipse: () => dot(0,0,46,"#fa8639")+dot(0,0,43,lemon)+dot(-3,0,39,palette.eclipse)
      +eyes(-2,0,.94)+twinkle(37,-25,1.32)+twinkle(-40,39,.68),
    midnight_stars: () => dot(0,0,38,lemon)+dot(18,-13,34,palette.midnight_stars)
      +twinkle(19,-12,1.7)+twinkle(-28,-40,.7)+twinkle(41,27,.85),
    neon_table: () => line("M0-46 39 0 0 46-39 0Z","#ff8bd1",6)+line("M0-27 22 0 0 27-22 0Z","#63f6fd",5),
    royal_felt: () => round(4,()=>suit("♠",0,-30,27,lemon))+dot(0,0,8,milk),
  };
  const backCache = new Map();
  function render(cosmetic) {
    if (cosmetic.image) {
      const src = String(cosmetic.image).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
      return `<img alt="" draggable="false" class="pip-custom-back" src="${src}">`;
    }
    const id = Object.hasOwn(art,cosmetic.id) ? cosmetic.id : "classic";
    if (!backCache.has(id)) {
      backCache.set(id, `<svg class="pip-back" aria-hidden="true" viewBox="0 0 160 224" stroke-linecap="round" stroke-linejoin="round" style="background:${palette[id]}">${group(80,112,art[id]())}</svg>`);
    }
    return backCache.get(id);
  }

  return { render, palette };
})();
