// Shared, resolution-independent artwork. Playing faces use a 160 × 224 grid.
const Pips = (() => {
  const ink = "#163658", red = "#ed394b", milk = "#fffef8";
  const gold = "#ffbf31", blue = "#316ee2";
  const newFlash = '<span class="new-flash">New</span>';
  function setNewFlash(element, show) {
    const current = element.querySelector(":scope > .new-flash");
    if (!show) current?.remove();
    else if (!current) element.insertAdjacentHTML("beforeend", newFlash);
  }

  const shapes = {
    "♥": "M0-11C-8-23-20-16-20-6C-20 3-6 13 0 18C6 13 20 3 20-6C20-16 8-23 0-11Z",
    "♦": "M0-22L17 0 0 22-17 0Z",
    "♠": "M0-21C4-16 20-6 20 4C20 15 7 17 2 10Q3 17 8 20H-8Q-3 17-2 10C-7 17-20 15-20 4C-20-6-4-16 0-21Z",
    "♣": "M-6-2C-15-11-8-21 0-21C8-21 15-11 6-2C23-9 25 14 12 14Q5 14 2 9Q3 17 8 20H-8Q-3 17-2 9Q-5 14-12 14C-25 14-23-9-6-2Z",
  };
  const icons = {
    arrow: "M12 20V4M4.7 11.3 12 4l7.3 7.3",
    right: "m9 5 7 7-7 7",
    left: "m15 5-7 7 7 7",
    close: "m5 5 14 14M5 19 19 5",
    check: "m4 12 5.5 5.5L20 6",
    home: "M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10",
    plus: "M4 12h16M12 4v16",
    minus: "M4 12h16",
    book: "M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1v14",
    album: "M5 4Q5 2 7 2H18Q20 2 20 4V20Q20 22 18 22H7Q5 22 5 20Z M9 2V22M13 7h3",
    back: "M4 16 2 6q-.3-2 2-2.5L14 2m-6 6a2 2 0 012-2h9a2 2 0 012 2v12a2 2 0 01-2 2h-9a2 2 0 01-2-2zM12.5 13v2m4-2v2",
    user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 20c0-8 16-8 16 0Z",
    menu: "M4 6h16M4 12h16M4 18h16",
    lock: "M7 10V7a5 5 0 0110 0v3M6 10h12a2 2 0 012 2v7a2 2 0 01-2 2H6a2 2 0 01-2-2v-7a2 2 0 012-2M12 14v3",
    calendar: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2M8 3v4m8-4v4M3 10h18M8 15h2m4 0h2",
    log: "M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2M8.5 8h7m-7 4h7m-7 4H13",
    grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    again: "M3 12a9 9 0 1 0 3-6L3 9m0-6v6h6",
    sparkle: "M12 2 Q11 11 2 12 Q11 13 12 22 Q13 13 22 12 Q13 11 12 2Z",
    star: "M12 2.5 15 8.5 21.7 9.5 16.85 14.3 18 21 12 17.8 6 21 7.15 14.3 2.3 9.5 9 8.5Z",
    play: "M6 4q0-1 1-.5l13 8q1 .5 0 1l-13 8q-1 .5-1-.5Z",
    energy: "M13 2 4 14h7l-1 8 10-12h-8Z",
    crown: "M2 6l6 5 4-8 4 8 6-5-3 13H5Z",
  };

  function icon(name, className = "") {
    const solid = ["star", "play", "energy", "sparkle", "crown"].includes(name);
    return `<svg viewBox="0 0 24 24" class="pip-icon ${className}" aria-hidden="true" focusable="false" fill="${solid ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${solid ? 1.8 : 2.5}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name] || ""}"/></svg>`;
  }

  function suit(symbol, x, y, size, color, flip = false) {
    return `<path d="${shapes[symbol] || ""}" fill="${color}" transform="translate(${x} ${y}) scale(${(flip ? -1 : 1) * size / 40})"/>`;
  }

  function suitIcon(symbol) {
    return `<svg class="pip-icon pip-suit" viewBox="-22 -22 44 44" aria-hidden="true">${suit(symbol, 0, 0, 39, symbol === "♥" || symbol === "♦" ? red : ink)}</svg>`;
  }

  function smile(x, y, size = 1, color = ink, wink = false) {
    return `<g transform="translate(${x} ${y}) scale(${size})" fill="${color}">
      <ellipse cx="-12" cy="-2" rx="2.65" ry="4.15"/>
      ${wink ? `<path d="M8-1Q12-7 16-1" fill="none" stroke="${color}" stroke-linecap="round" stroke-width="2.6"/>` : '<ellipse cx="12" cy="-2" rx="2.65" ry="4.15"/>'}
      <path d="M-4 3q4 6 8 0" stroke="${color}" stroke-linecap="round" stroke-width="2.35" fill="none"/>
    </g>`;
  }

  // The same little crowns appear at scoreboard size and full album size.
  const crownColors = {
    blue:   [blue, "#1549ad", "#ffce51"],
    green:  ["#13996b", "#007956", "#b5f695"],
    yellow: ["#ffe354", "#ea9822", "#ed4359"],
    orange: ["#ff7b36", "#d84e1c", "#ffe880"],
    gold:   ["#ffca33", "#ed8c05", "#ff6566"],
  };

  // A spade for the last deck. Keep the silhouette readable at badge size.
  function blackCrown() {
    return `<svg class="pip-crown pip-black-crown" viewBox="0 0 80 72" aria-hidden="true" focusable="false">
      <path fill="#191934" stroke="#f9b441" stroke-width="2.6" stroke-linejoin="round"
        d="M5 18l17 10L40 10l18 18 17-10-8 39H13Z"/>
      <path fill="#43426d" d="m7 21 15 9-6 19Zm19 8 14-15-4 12Zm47-8-15 9 6 19Z"/>
      <path fill="#0c0c23" d="m18 50 12-4 10 3 10-3 12 4 5 4-27 6-27-6Z"/>
      <path fill="#ffd869" d="M40 0c-3 4-10 7-10 12a5 5 0 0 0 8 4l-2 5h8l-2-5a5 5 0 0 0 8-4C50 7 43 4 40 0Z"/>
      <path fill="#fff4ad" d="M40 2v9l-7 1q0-3 7-10Z"/>
      <path fill="#fffaf3" d="M24 36q5-1 6-7 1 6 6 7-5 1-6 7-1-6-6-7Zm20 0q5-1 6-7 1 6 6 7-5 1-6 7-1-6-6-7Z"/>
      <path d="M36 42q4 5 8 0" stroke="#ffd869" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <g fill="#9b83ff" stroke="#ffcf55" stroke-width="2.4"><circle cx="6" cy="17" r="4.7"/><circle cx="74" cy="17" r="4.7"/></g>
      <rect x="10.5" y="53" width="59" height="13" rx="6" fill="#181932" stroke="#ffca49" stroke-width="3"/>
      <path fill="#ffdb67" d="m40 48 12 11-12 13-12-13Z"/>
      <path fill="#a391ff" d="m40 52 8 7-8 9-8-9Z"/>
      <path fill="#6ef6f4" d="m40 52 8 7H32Z"/>
      <path fill="#fff" d="M40 52v7h-8Z"/>
      <path fill="#7353d8" d="m40 68 8-9h-8Z"/>
      <g fill="#7ee8fa"><circle cx="21" cy="59.5" r="2.8"/><circle cx="59" cy="59.5" r="2.8"/></g>
    </svg>`;
  }

  function crown(id) {
    if (id === "black") return blackCrown();
    const [color, edge, jewel] = crownColors[id];
    const faceColor = id === "blue" || id === "green" ? milk : ink;
    const face = id === "orange"
      ? `<path d="M22 39q4-7 8 0m20 0q4-7 8 0" fill="none" stroke="${ink}" stroke-width="3.7" stroke-linecap="round"/>
         <path d="M34 42h12a6 6 0 0 1-12 0" fill="${ink}"/>`
      : id === "yellow"
      ? `<g stroke="${ink}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round">
           <path d="m23 34 6 4-6 3m34-7-6 4 6 3M34 40q6 3 12 0"/>
         </g><path fill="#ef4c66" d="M37 43h7q0 10-7 5Z"/>`
      : smile(40,40,1.16,faceColor,id === "green");
    const tip = id === "gold"
      ? `<path d="M40 0l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" fill="${jewel}"/>`
      : id === "yellow" ? `<g fill="${jewel}"><circle cx="7" cy="17" r="6"/><circle cx="40" cy="9" r="6"/><circle cx="73" cy="17" r="6"/></g>`
      : `<circle cx="40" cy="9" r="6" fill="${color}"/>`;
    return `<svg class="pip-crown" viewBox="0 0 80 72" aria-hidden="true" focusable="false">
      <path fill="${color}" d="M5 19q-1-5 4-2l15 11q2 1 3-1L38 9q2-4 4 0l11 18q1 2 3 1l15-11q5-3 4 2l-7 36q-1 6-7 6H19q-6 0-7-6Z"/>
      <g fill="${color}"><circle cx="7" cy="17" r="6"/><circle cx="73" cy="17" r="6"/></g>
      ${tip}${face}
      <rect x="11" y="54" width="58" height="13" rx="6.5" fill="${edge}"/>
      <path d="M40 52l9 8-9 9-9-9Z" fill="${jewel}"/>
      <path d="M40 52l-9 8h9Z" fill="${milk}" opacity=".66"/>
      <g fill="${milk}"><circle cx="21" cy="60" r="2.3"/><circle cx="59" cy="60" r="2.3"/></g>
    </svg>`;
  }

  function gift() {
    return `<svg class="pip-gift" viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="${red}" stroke-width="8" stroke-linejoin="round">
        <path d="M50 31C10 33 24-12 50 31C76-12 90 33 50 31Z"/>
      </g>
      <rect x="13" y="34" width="74" height="59" rx="12" fill="#ffce46"/>
      <path d="M13 42h74v10H13Z" fill="#ffae24"/>
      <rect x="7" y="27" width="86" height="21" rx="8" fill="#ffdc53"/>
      <path d="M42 27h16v21H42Z" fill="${red}"/>
      <circle cx="50" cy="27" r="8" fill="${red}"/>
      ${smile(50,70,1.43,ink,true)}
      <g fill="#ff9460"><ellipse cx="27" cy="75" rx="5" ry="3"/><ellipse cx="73" cy="75" rx="5" ry="3"/></g>
    </svg>`;
  }

  // Mirror the bottom pips so the hand reads from either end.
  const columns = {
    2: [39, 185], 3: [39, 112, 185],
    4: [40, 184], 5: [40, 184],
    6: [40, 112, 184], 7: [40, 112, 184], 8: [40, 112, 184],
    9: [35, 86, 138, 189], 10: [35, 86, 138, 189],
  };
  const centers = {5: [112], 7: [76], 8: [76, 148], 9: [112], 10: [61, 163]};
  function rankPips(rank, symbol, color, mascot) {
    if (rank === "A") {
      return suit(symbol, 80, 112, 79, color) + (mascot ? smile(80, 110, 1.12, "#4a1832") : "");
    }
    const n = Number(rank);
    const size = n <= 3 ? 39 : n < 6 ? 34 : n <= 8 ? 31 : 28;
    const pip = (x,y) => `<g class="pip-spot">${suit(symbol, x, y, size, color, y > 112)}</g>`;
    return (columns[n] || []).map(y => n <= 3 ? pip(80,y) : pip(53,y) + pip(107,y)).join("")
      + (centers[n] || []).map(y => pip(80, y)).join("");
  }

  // Double-ended jack, queen and king. Each suit wears its own livery.
  function court(rank, symbol, color) {
    const robe = {"♥":"#f35662","♦":"#ee6141","♣":"#13867c","♠":"#326ae1"}[symbol];
    const hair = {"♥":"#633142","♦":"#854426","♣":"#273243","♠":ink}[symbol];
    const king = rank === "K", queen = rank === "Q";
    const cap = king || queen
      ? `<path fill="${gold}" d="M59 42 55 18 70 29 80 12 90 29 105 18 101 42Z"/>
         <rect x="58" y="37" width="44" height="7" rx="3.5" fill="${robe}"/>
         ${suit(symbol,80,30,9,color)}`
      : `<path fill="${robe}" d="M53 46q-5-14 11-20Q86 15 100 37l4 10Z"/>
         <path fill="${gold}" d="M91 36Q92 12 111 13Q111 30 91 36"/><rect x="53" y="39" width="53" height="7" rx="3" fill="${hair}"/>`;
    const half = `<path fill="${robe}" d="M37 112q1-29 36-33h14q34 2 36 33Z"/>
      <path fill="${gold}" d="m52 87 7-3 29 28H76ZM107 87l-7-3-29 28h12Z"/>
      <path fill="${hair}" d="M51 58a29 27 0 0 1 58 0v${queen?34:9}H51Z"/>
      <rect x="55" y="40" width="50" height="45" rx="22" fill="#ffcca1"/>
      ${queen ? `<path d="M51 59Q52 36 81 36Q108 36 109 59Q91 59 80 45Q68 58 51 59Z" fill="${hair}"/><circle cx="54" cy="72" r="4" fill="${gold}"/><circle cx="106" cy="72" r="4" fill="${gold}"/>` : ""}
      <g fill="#f89983"><ellipse cx="63" cy="70" rx="4" ry="2.6"/><ellipse cx="97" cy="70" rx="4" ry="2.6"/></g>
      ${smile(80,65,.91,ink,rank === "J")}
      ${king ? `<path d="M56 72Q65 85 80 78Q95 85 104 72Q101 94 80 94Q59 94 56 72M80 71Q75 64 66 73Q64 75 61 73Q68 83 80 74Q92 83 99 73Q96 75 94 73Q85 64 80 71" fill="${hair}"/>` : ""}
      ${cap}${suit(symbol,46,72,13,color)}${suit(symbol,114,72,13,color)}`;
    return `<rect x="38" y="111" width="84" height="2" fill="${robe}"/>${half}<g transform="rotate(180 80 112)">${half}</g><circle cx="80" cy="112" r="16" fill="${milk}"/>${suit(symbol,80,112,23,color)}`;
  }

  const faceCache = new Map();
  function face(rank, symbol, mascot = false) {
    rank = String(rank);
    if (!shapes[symbol] || !/^(?:[2-9]|10|A|J|Q|K)$/.test(rank)) return "";
    const key = rank + symbol + (mascot ? "+" : "");
    if (faceCache.has(key)) return faceCache.get(key);
    const color = symbol === "♥" || symbol === "♦" ? red : ink;
    const corner = `<text x="19" y="32" font-weight="600" font-family="Fredoka, sans-serif" font-size="${rank === "10" ? 23 : 30}" text-anchor="middle" fill="${color}" letter-spacing="-.7">${rank}</text>${suit(symbol,19,46,17,color)}`;
    const center = /^[JQK]$/.test(rank) ? court(rank,symbol,color) : rankPips(rank,symbol,color,mascot);
    const markup = `<svg class="pip-face" aria-hidden="true" focusable="false" viewBox="0 0 160 224" data-rank="${rank}" data-suit="${symbol}">
      ${corner}<g transform="rotate(180 80 112)">${corner}</g>${center}
    </svg>`;
    faceCache.set(key, markup);
    return markup;
  }

  function eyes(x=80,y=112,scale=1,sleeping=false) {
    const lids = '<path fill="none" stroke="#fffef8" stroke-width="5.3" stroke-linecap="round" d="M-25 0q10 12 20 0M5 0q10 12 20 0"/>';
    const open = `<g class="pip-blink">
      <g fill="${milk}"><ellipse cx="-15" rx="12" ry="17"/><ellipse cx="15" rx="12" ry="17"/></g>
      <g class="pip-look" fill="${ink}"><ellipse cx="-19" cy="2" rx="5.7" ry="8.7"/><ellipse cx="11" cy="2" rx="5.7" ry="8.7"/></g>
    </g>`;
    return `<g transform="translate(${x} ${y}) scale(${scale})">${sleeping ? lids : open}</g>`;
  }

  return { ink, red, milk, gold, blue, icon, suit, suitIcon, smile, crown, gift, face, eyes, newFlash, setNewFlash };
})();
