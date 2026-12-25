// Original vector artwork for the app, web clip and link previews.
// Coordinate system is a 128 × 128 unmasked iOS icon.
const PipsArt = (() => {
  const cream = "#fffef5", navy = "#15345b", red = "#f23950", blue = "#2765e7", gold = "#ffcc42";
  const star = (x,y,r,c=cream) => `<path fill="${c}" transform="translate(${x} ${y}) scale(${r/10})" d="M-10 0Q-1.3-1.3 0-10Q1.3-1.3 10 0Q1.3 1.3 0 10Q-1.3 1.3-10 0Z"/>`;
  const pip = (x,y,w,wink=false) => `<g transform="translate(${x} ${y}) scale(${w/40})">
    ${Pips.suit("♥",0,0,40,red)}${Pips.smile(0,-1,.67,"#6a182c",wink)}</g>`;
  const ace = (x,y,s,angle=0) => `<path d="M-6 7 0-7 6 7M-4 3H4" stroke="${red}" fill="none"
    stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" transform="translate(${x} ${y}) rotate(${angle}) scale(${s})"/>`;
  const arrows = `<path id="up-pip" d="M7 51Q2 50 7 44L28 18Q33 12 38 18L59 44Q64 50 59 51H49V92Q49 99 42 99H24Q17 99 17 92V51Z"/>`;
  const cards = `<g transform="rotate(-14 47 76)">
    <rect x="12" y="24" width="66" height="91" rx="10" fill="#ce751c"/>
    <rect x="12" y="20" width="66" height="91" rx="10" fill="${cream}"/>
    ${ace(23,32,.83)}${pip(38,67,39)}
  </g><g transform="rotate(13 85 77)">
    <rect x="57" y="21" width="67" height="94" rx="10" fill="#1441a7"/>
    <rect x="57" y="16" width="67" height="94" rx="10" fill="${blue}"/>
    ${Pips.eyes(89,63,.97)}
  </g>`;
  const logotype = (face,point) => `<g transform="rotate(-7 64 64)">
    <g fill="none" stroke="${face}" stroke-linecap="round" stroke-linejoin="round" stroke-width="14">
      <path d="M44 37H20l-2 25c12-6 29-5 29 11 0 16-16 22-32 14"/>
      <path d="M62 48c1-18 29-18 29 1 0 16-29 23-30 41h29"/>
    </g>
    <path fill="${point}" d="M102 37c0-12 19-12 18 0l-4 29c-1 8-13 8-13 0Z"/>
    <circle cx="108" cy="89" r="9" fill="${point}"/>
  </g>`;
  const trophy = Pips.crown("black").replace('<svg ', '<svg x="15" y="21" width="98" height="88" ');
  const designs = {
    pair: {
      name:"Double Deal", ground:"#ffcb3b",
      motif:`<g transform="translate(6 6) scale(.89)">${cards}</g>` + star(49,14,7) + star(60,112,6),
    },
    ace: {
      name:"Pocket Ace", ground:cream,
      motif:ace(23,22,1.17) + ace(105,106,1.17,180)
        + `<g transform="rotate(-10 64 64)">${pip(64,66,84,true)}</g>` + star(99,21,10,gold),
    },
    word: {
      name:"Lucky 52", ground:"#205cdf",
      motif:`<g transform="translate(0 5)">${logotype("#103d9d","#103d9d")}</g>` + logotype(cream,gold),
    },
    look: {
      name:"Side Eye", ground:blue,
      motif:`<g transform="rotate(-10 64 64)">${Pips.eyes(64,66,1.74)}</g>`
        + star(28,25,9,gold) + star(106,99,6),
    },
    highlow: {
      name:"High Low", ground:"#f03c4e",
      motif:`<path fill="#2366de" d="M64 0h64v128H64Z"/>
        <g transform="translate(0 6)" fill="${cream}">${arrows}</g>
        <use href="#up-pip" fill="${gold}" transform="translate(128 122) rotate(180)"/>
        ${Pips.smile(33,47,.77,navy)}${Pips.smile(95,81,.77,navy,true)}`,
    },
    eclipse: {
      name:"Black Crown", ground:"#262048",
      motif:trophy + star(29,24,7,"#9beaea") + star(96,22,9,"#ffdc74")
        + star(111,88,5,"#beabff") + star(18,91,5),
    },
  };
  function icon(id, safe=false) {
    const {name,ground,motif}=designs[id];
    return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="52! ${name}" viewBox="0 0 128 128">
    <rect width="128" height="128" fill="${ground}"/>
    <g${safe?' transform="translate(19.2 19.2) scale(.7)"':""}>${motif}</g></svg>`;
  }
  return {designs,icon,star,cards,logotype};
})();
