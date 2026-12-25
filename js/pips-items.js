// Tiny badges, drawn in a common 64-unit frame. Keep the same drawing from
// the offer to the player's hand, the discovery reveal and the collection.
const PipsItem = (() => {
  const {red, ink, milk, blue, gold, smile, suit} = Pips;
  const green="#159365", mint="#66dcaf", purple="#8650ce", pink="#ef5896", sun="#ffda54", ice="#69d8fb", orange="#ff8736";
  const disc=(r,c,x=0,y=0)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const path=(d,c)=>`<path fill="${c}" d="${d}"/>`;
  const line=(d,c=ink,w=4)=>`<path fill="none" stroke="${c}" stroke-width="${w}" d="${d}"/>`;
  const box=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const pose=(image,x=0,y=0,angle=0,k=1)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})">${image}</g>`;
  const text=(word,c=ink,s=30,x=0,y=0)=>`<text text-anchor="middle" font-family="Fredoka,sans-serif" fill="${c}" font-weight="600" x="${x}" y="${y+s*.34}" font-size="${s}" letter-spacing="-0.75">${word}</text>`;
  const twinkle=(x,y,c=gold,k=1)=>pose(path("M0-11Q1-1 10 0Q1 1 0 11Q-1 1-10 0Q-1-1 0-11",c),x,y,0,k);
  const arrow=(up,c=up?blue:red)=>pose(path("M-5 19V-1H-15Q-19-1-16-5L-3-20Q0-23 3-20L16-5Q19-1 15-1H5V19Q5 22 2 22H-2Q-5 22-5 19",c),0,0,up?0:180);
  const twin=(a,b)=>pose(a,-12,3,0,.61)+pose(b,12,-3,0,.61);
  const badge=(n,c=blue,fg=milk)=>disc(24,c)+text(n,fg,String(n).length>1?29:36);
  const die=(c,points)=>box(-21,-21,42,42,9,c)+points.map(([x,y])=>disc(4.4,milk,x*11,y*11)).join("");
  const card=(word,c=blue,fg=milk)=>box(-17,-23,34,46,5,c)+text(word,fg,29);
  const pair=(word,c,other=ink)=>pose(card("",other),-6,-3,-12,.85)+pose(card(word,c),5,2,10,.92);
  const marker=(n,up)=>pose(text(n,ink,33),-8)+pose(arrow(up),16,0,0,.58);
  const crown=path("M-24-12Q-25-18-21-14L-10-5-2-18Q0-21 2-18L10-5 21-14Q25-18 24-12L19 11H-19Z",gold)+line("M-17 17H17",orange,5);
  const heart=(s=51)=>suit("♥",0,0,s,red);
  const eye=(c=blue)=>path("M-26 0Q0-32 26 0Q0 32-26 0",c)+disc(11,milk)+disc(7,ink)+disc(2.5,milk,3,-3);
  const four=(symbol,c)=>[0,90,180,270].map(a=>pose(suit(symbol,0,-13,22,c),0,0,a)).join("");
  const bolt=path("M4-25-21 4Q-22 7-18 7H-5L-9 23Q-9 28-4 24L21-5Q23-8 19-8H4L9-23Q9-27 4-25",gold);
  const compass=(s,c)=>suit(s,0,0,46,c)+smile(0,s==="♠"||s==="♣"?1:-2,.71,milk);
  const leaf=four("♥",green)+disc(6,sun);
  const shield=c=>path("M0-25Q10-20 21-20V-6Q21 15 0 25Q-21 15-21-6V-20Q-10-20 0-25",c);
  const lens=c=>line("M10 10 21 21",ink,8)+disc(18,c,-4,-4)+disc(12,milk,-4,-4);
  const swap=line("M-20-9H18L9-18",blue,6)+line("M20 9H-18L-9 18",red,6);
  const star=path("M-3-23Q0-29 3-23L10-11 23-9Q29-8 24-3L14 6 16 20Q17 27 11 23L0 17-11 23Q-17 27-16 20L-14 6-24-3Q-29-8-23-9L-10-11Z",gold);
  const safe=shield(blue)+line("M-10-1-3 6 10-7",milk,6);
  const dart=disc(23,red)+disc(16,milk)+disc(10,red)+disc(4,milk);
  const clock=disc(23,blue)+disc(17,milk)+line("M0-10V0L9 5",ink,4);
  const flare=path("M-7-26Q-6-17-17-6C-36 20 0 33 14 20Q29 8 12-12L9-4Q6-19-7-26",red)+path("M-1-5Q-18 18 0 22Q17 18-1-5",sun);
  const arrows=(up)=>[0,1,2].map(i=>pose(line("M-14 6 0-5 14 6",up?blue:red,6),0,i*13-13,up?0:180)).join("");
  const caseHandle=line("M-9-8v-10h18v10",ink,5);
  const images = {
    above_9:marker(9,true), below_5:marker(5,false),
    ace_ahead: lens(blue)+text("A",red,21,-4,-4),
    king_ahead: lens(gold)+text("K",ink,21,-4,-4),
    number_remaining:pair("#",purple),
    next_two_total:badge("+2",blue),next_three_total:badge("+3",green),
    total_above_20:pose(text("20",blue,31),0,5)+line("M-8-14 0-22 8-14",blue,5),
    product_of_next_two:pair("×",red),
    top_half_bottom_half:disc(23,red)+path("M-23 0a23 23 0 0 1 46 0",blue)+line("M-17 0H17",milk,4),
    face_card_ahead:crown+smile(0,1,.74),
    what_is_it_not:card("?",purple)+line("M-20 21 20-21",red,5),
    one_of_next_two_higher:twin(arrow(true),card("?",purple)),
    one_of_next_two_lower:twin(arrow(false),card("?",purple)),
    higher_of_next_two:pose(card("",ink),-7,0,-10,.85)+pose(arrow(true),9,-1,0,.85),
    lower_of_next_two:pose(card("",ink),-7,0,-10,.85)+pose(arrow(false),9,1,0,.85),
    next_card_parity:pose(card("1",red),-10,-2,-9,.79)+pose(card("2",blue),10,3,9,.79),
    power_parity:twin(shield(purple)+text(1,milk),shield(blue)+text(2,milk)),
    emergency_services:box(-22,-22,44,44,12,red)+line("M-12 0H12M0-12V12",milk,8),
    nudge_up:arrow(true), nudge_down:arrow(false),
    nudge_up_2:marker(2,true), nudge_down_2:marker(2,false),
    next_card_nudge_up:card("+",blue), next_card_nudge_down:card("-",red),
    need_the_nudge:twin(arrow(true,purple),arrow(false,orange)),
    nudge_nudge:twin(arrow(true),arrow(false)),halve_it:disc(24,green)+text("½",milk,34),
    double_trouble:badge("×2",red),
    odd_one_out:disc(11,purple,0,-12)+disc(10,blue,-13,11)+disc(10,blue,13,11)+text("?",milk,17,0,-12),
    lucky_7:badge(7,green)+twinkle(19,-17,sun),
    five_alive:heart()+text(5,milk,27,0,-3),
    six_seven:twin(card(6,blue),card(7,red)),
    higher_higher_higher:arrows(true),
    psycho:disc(23,purple)+path("M-19-5Q-15-20 0-5Q-5 6-19-5 M19-5Q15-20 0-5Q5 6 19-5",milk)+line("M-10 8Q0 18 10 5",milk),
    back_to_square_one:card(1,green)+line("M-16 15Q-28 0-13-13M-24-12l12-2-1 12",gold),
    flip_that_frown:disc(24,sun)+smile(0,1,1.3,ink,true),
    king_for_a_day:crown+suit("♦",0,2,10,red),
    reroll:pose(die(blue,[[0,0],[-1,-1],[1,1]]),0,0,-18,.86)+twinkle(19,-15),
    nine_to_five:caseHandle+box(-24,-12,48,33,6,ink)+text("9-5",milk,20,0,5),
    stitch_in_time_saves:clock+line("M-15 12l6-6M-9 16l5-5",red,3),
    catch_22:badge("22",orange,ink),
    sixth_sense:eye(purple)+text(6,purple,17,0,-20),
    twin_peek:twin(eye(blue),eye(green)),
    run_stopper:disc(24,red)+box(-14,-4,28,8,3,milk),
    bang_average:dart+line("M-10 0H10",ink,5),
    god_save_the_king:shield(blue)+text("K",milk,29,0,-1),
    jack_of_all_trades:pair("J",purple),
    fortune_teller:disc(20,purple,0,-4)+twinkle(-4,-7,milk,1.25)+twinkle(9,-12,ice,.55)+box(-17,16,34,7,3,ink),
    lucky_dip:eye(green)+twinkle(19,-14),
    split_the_difference:disc(23,blue)+line("M-12 0h24",milk,5)+disc(3.6,milk,0,-10)+disc(3.6,milk,0,10),
    false_shuffle:line("M-20-12Q-11-12-4-3T19 13L12 21",purple,5)+line("M-20 12Q-12 12 0-1T20-12L12-20",green,5),
    the_river:line("M-22-11q7-8 15 0t15 0 15 0M-22 2q7-8 15 0t15 0 15 0M-22 15q7-8 15 0t15 0 15 0",blue,5),
    ladies_night:pair("Q",pink,purple)+twinkle(17,-18),
    blackjack:badge(21,ink), roll_the_dice:pose(die(red,[[0,0],[-1,-1],[1,1],[-1,1],[1,-1]]),0,0,11,.96),
    diamond_geezer:suit("♦",0,0,46,red)+line("M-12-3H12",ink,4)+disc(5,ink,-6,-2)+disc(5,ink,6,-2),
    red_herring:path("M8 0 24-15V15Z",orange)+`<ellipse cx="-5" rx="20" ry="15" fill="${red}"/>`+disc(3,ink,-14,-3),
    grave_digger:path("M-17 18V-5a17 17 0 0 1 34 0v23",ink)+line("M-21 18H21",green,6)+line("M0-12v20M-7-5H7",milk),
    both_lower:twin(arrow(false),arrow(false)),both_higher:twin(arrow(true),arrow(true)),
    nine_dart_finish:dart+text(9,ink,22)+line("M5-6 21-22",ink)+path("M13-14V-24L23-27 26-16Z",green),
    local_high:path("M-27 16 0-22 27 16Z",green)+path("M-10-8 0-22 10-8 3-10 0-6-5-10Z",ice),
    local_low:path("M-25-13 0 22 25-13Z",blue)+path("M-11 7 0 22 11 7Z",ice),
    find_the_lady:lens(pink)+text("Q",ink,21,-4,-4),
    konami_code:box(-26,-16,52,32,12,ink)+line("M-17 0h12M-11-6v12",milk)+disc(4,red,14,-5)+disc(4,gold,8,5),
    save_scum:box(-22,-22,44,44,6,blue)+box(-12,-22,24,15,2,ink)+box(-15,1,30,21,3,milk)+smile(0,11,.75),
    cryogen:[0,60,120].map(a=>pose(line("M0-23V23M-7-18 0-12 7-18M-7 18 0 12 7 18",blue,4.8),0,0,a)).join("")+disc(6,ice),
    equals_11:badge("11",purple),
    wl:twin(badge("W",green),badge("L",red)),
    you_can_cheat_a_cheater:path("M-26-13Q0-7 26-13Q25 22 6 11Q0 6-6 11Q-25 22-26-13",ink)+disc(5,milk,-13,0)+disc(5,milk,13,0),
    suits_you_sir:path("M0 0-20-13Q-28-12-22 14ZM0 0 20-13Q28-12 22 14Z",purple)+disc(7,pink),
    new_suits:suit("♥",-12,-12,19,red)+suit("♠",12,-12,19,ink)+suit("♣",-12,12,19,ink)+suit("♦",12,12,19,red),
    all_in:disc(25,red)+disc(19,milk)+disc(15,red)+text("IN",milk,18),
    lucky_13:badge(13,green)+twinkle(19,-17,sun),
    cursed_shield:shield(purple)+pose(eye(ink),0,-2,0,.7),
    one_life_left:heart(53)+smile(0,-2,.86,"#481832",true)+twinkle(-20,-20,gold,.63),
    killer_queen:card("Q",red)+pose(crown,0,-21,0,.47),
    higher_the_better:arrow(true,green)+twinkle(16,-17),
    lower_the_better:arrow(false,purple)+twinkle(-16,17),
    suited_and_booted:path("M-14-21H6V3H13Q27 4 24 19H-14Z",ink)+line("M-14-18H6",orange,7),
    always_bet_on_the_black:disc(25,ink)+suit("♠",0,0,32,milk),
    red_dead_redemption:disc(25,red)+suit("♥",0,0,31,milk),
    margin_of_error:badge("±3",blue),
    fuzzy_logic:shield(purple)+text("±1",milk,25,0,-2)+twinkle(20,-17,sun,.82),
    corporate_icebreaker:caseHandle+box(-23,-12,46,32,5,blue)+path("M-5-11 4 1-2 3 5 20 13 20 5 4 12 2 5-11",ice),
    legends_ahead:star+smile(0,3,.8),
    royal_flush:pose(crown,0,-7)+suit("♠",0,12,21,ink),
    sell_your_soul:path("M-22-22-18 1 0-5 20 0 22-23 10-12-9-12Z",ink)+heart(46)+smile(0,-1,.69,ink,true),
    coming_soon:box(-24,-17,48,34,6,ink)+path("M-7-9 10 0-7 9Z",milk)+line("M-18-14H18",red),
    burn_the_next_one:flare,
    assemble:[-22,0,22].map((a,i)=>pose(card("A",[ink,blue,red][i]),(i-1)*12,0,a,.69)).join(""),
    number_of_the_beast:disc(23,red)+text("666",milk,21),
    jackpot:box(-28,-17,56,34,7,gold)+box(-24,-13,48,26,5,milk)+text("777",red,23),
    emergency_cord:line("M0-25V-1",ink,5)+disc(14,red,0,8)+text("!",milk,21,0,8),
    twos_company:twin(card(2,red),card(2,ink)),
    refund:disc(19,gold)+text("+",ink,28)+line("M19 13A23 23 0 1 1 13-20L2-20M13-20l-4-6",green,4),
    tear_corner:path("M-17-23H4L17-10V23H-17Z",blue)+path("M4-23V-10H17Z",ice)+suit("♥",0,4,18,milk),
    banish_it:disc(23,purple)+disc(15,milk)+line("M-12 12 12-12",purple,6),
    swap,green_energy_boost:disc(24,green)+pose(bolt,0,0,0,.73),

    balanced_nudges:twin(arrow(false),arrow(true)),
    updraft:arrow(true)+line("M-15 11v5M15 7v9",ice,5),
    downforce:arrow(false)+line("M-15-11v-5M15-7v-9",orange,5),
    double_bubble:disc(17,blue,-8,6)+disc(13,ice,12,-10)+disc(4,milk,-13,0)+disc(3,milk,9,-14),
    erratic:pose(die(purple,[[-1,-1],[1,1]]),0,0,-12,.95),
    double_your_luck:twin(leaf,leaf),quick_fingers:bolt+line("M-22-10h10M9 11h12",orange,4),
    insurance:safe,lucky_charm:leaf,swap_stack:pose(swap,0,0,-20,.96)+twinkle(17,13,gold,.8),
    aces_wild:card("A",ink)+twinkle(18,-13),
    lucky_opening:pair(7,green,blue),
    tears_before_playtime:path("M-19-21H4L20-5V22H-19Z",purple)+path("M4-21V-5H20Z",pink)+smile(0,6,.94,milk),
    cheaters_prosper:disc(24,gold)+text("+2",ink,28),
    diamonds_are_forever:compass("♦",red),all_you_need_is_love:compass("♥",red),
    dig_down:compass("♠",ink),club_in_baby:compass("♣",ink),
    brucie_bonus:star+text("=",ink,27,0,3),
    bingo:disc(24,red)+disc(17,milk)+text("52",ink,23),
    locky_7s:line("M-12 0V-10A12 12 0 0 1 12-10V0",ink,5)+box(-20,-7,40,30,7,gold)+text(7,ink,23,0,8),
  };
  const jokers = {
    tearless:images.tear_corner, nudgeless:images.nudge_nudge, cheatless:card("?",milk,ink),
    powerless:bolt.replace(gold,red), timeless:clock, rong:swap, gridless:images.new_suits,
  };
  const cache = new Map();
  function draw(id) {
    if (cache.has(id)) return cache.get(id);
    let art=images[id];
    if (id?.startsWith("yellow_joker_")) {
      const motif = jokers[id.slice("yellow_joker_".length)];
      art = path("M-19 0Q-29-6-24-19Q-15-19-6-10Q-8-23 0-25Q8-23 6-10Q16-20 24-19Q29-6 19 0",purple)
        +disc(4,gold,-24,-19)+disc(4,gold,24,-19)+disc(4,gold,0,-25)
        +disc(18,sun,0,6)+pose(motif||star,0,6,0,.58);
    }
    const markup=`<svg class="pip-item" viewBox="-32 -32 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${art || text("?",ink,42)}</svg>`;
    cache.set(id,markup);
    return markup;
  }
  return { draw };
})();
