// The log keeps complete event details. The table shows the part you need for
// your next decision. Read clues from the awarded result, never from the deck.
const PipsFeedback = (() => {
  const cue = (effect, label, values = [], item = "") => ({ effect, label, values, item });
  const protections = {
    lucky_7: "Your next guess is safe!",
    five_alive: "5 locked! Your next guess is safe",
    stitch_in_time_saves: "Your next guess is safe!",
    god_save_the_king: "A King next will save you",
    always_bet_on_the_black: "Black saves your next guess",
    red_dead_redemption: "Red saves your next guess",
    margin_of_error: "Safe if you miss by 3 or less",
    fuzzy_logic: "Off by 1? Safe all run!",
    save_scum: "You’ll rewind here if you lose",
    killer_queen: "Safe if you call Lower on Q and get K",
    sell_your_soul: "Miss safely. A win costs all Cheats and Nudges",
  };
  const challenges = {
    odd_one_out: "Even is safe. Odd ends the run!",
    six_seven: "Get this right unaided for 3 Cheats",
    higher_higher_higher: "Win 3 Higher calls for a Power",
    psycho: "Survive 3 turns unaided for a Power",
    catch_22: "Another 2 wins a Power",
    blackjack: "Total 21 to win a Power",
    diamond_geezer: "A Diamond next wins 2 Cheats",
    nine_dart_finish: "Win 9 unaided, then you’re safe",
    find_the_lady: "A Queen next wins a Power",
    konami_code: "↑ ↑ ↓ ↓ earns 4 safe turns",
    equals_11: "Total 11 to win 3 Cheats",
    wl: "Win then lose to survive and get 3 Cheats",
    you_can_cheat_a_cheater: "Get 3 right for 2 extra Cheats",
    suits_you_sir: "Match suits for 5 Nudges each way",
    new_suits: "Next 4 cards earn 1 Cheat per suit",
    all_in: "Win 3 to double your Nudges",
    lucky_13: "A King next pays 5 Nudges each way",
    refund: "Win to get spare Nudges back",
    legends_ahead: "Next pick is all Legendary!",
  };
  const failed = /^(?:No (?![—-])|Need at least|Not enough|Finish the current|Locky 7s|Five Alive has locked|This cheat only)|\b(?:needs |found no|can only|must be the first|only works|already active|has no effect)/i;
  const clueNames = {
    next_two_total: "Next 2 total", next_three_total: "Next 3 total",
    product_of_next_two: "Next 2 multiplied", bang_average: "Next 3 average",
    higher_of_next_two: "Higher of next 2", lower_of_next_two: "Lower of next 2",
  };
  const firstUpper = s => s.charAt(0).toUpperCase() + s.slice(1);
  const withoutStop = s => s.replace(/\.$/, "");
  function forcedCall(direction) {
    const guess = firstUpper(direction);
    return state.rongActive ? `Tap ${firstUpper(getEffectiveGuessType(direction))} to call ${guess}` : `Locked! Call ${guess} to earn Nudges`;
  }
  function cheat({id}, result, consumed, before) {
    const text = cleanPlayerLogMessage(result);
    const show = (effect, label, values) => cue(effect, label, values, id);
    const peek = (label, values) => show("peek", label, values);
    if (!text) return show("blocked", "This card can’t be nudged");
    if (text === "Joker.") return peek("A Joker is next!");
    if (!consumed || failed.test(text)) {
      return show("blocked", withoutStop(text)
        .replace(/^.+ can only be used on /, "Play on ")
        .replace(/^(.+?) needs (two|three|five) face-down cards$/, "You need $2 cards left")
        .replace(/^Emergency Services found no face-down 9s$/, "No 9s left in the deck")
        .replace(/^6\/7 must be the first.+/, "Play 6/7 before any other Cheat")
        .replace(/^No face-down (.+?) remain$/, "No $1 left in the deck"));
    }
    if (protections[id]) return show("guard", protections[id]);
    if (challenges[id]) return show("goal", challenges[id]);
    const answer = withoutStop(text).replace(/^.+?(?: = |: )/, "");
    if (clueNames[id]) {
      const joker = ["higher_of_next_two", "lower_of_next_two"].includes(id) && answer === "0";
      return peek(clueNames[id], [joker ? "Joker" : answer]);
    }
    const yes = /^Yes\b/i.test(text);
    switch (id) {
      case "higher_the_better": return show("goal", forcedCall("higher"));
      case "lower_the_better": return show("goal", forcedCall("lower"));
      case "above_9": return peek(yes ? "Next card is above 9" : "Next card is 9 or lower");
      case "below_5": return peek(yes ? "Next card is 5 or lower" : "Next card is above 5");
      case "top_half_bottom_half": return peek(/^Top/.test(text) ? "Next card is 7 or higher" : "Next card is 6 or lower");
      case "total_above_20": return peek(yes ? "Next 2 total over 20" : "Next 2 total 20 or less");
      case "ace_ahead": return peek(yes ? "Ace in the next 3!" : "No Ace in the next 3");
      case "king_ahead": return peek(yes ? "King in the next 3!" : "No King in the next 3");
      case "face_card_ahead": return peek(yes ? "Face card in the next 3!" : "No face card in the next 3");
      case "number_remaining": return peek("Next rank", [`${parseInt(text, 10)} left`]);
      case "local_high": case "local_low": {
        const n = Math.min(3, getFaceDownCount());
        return peek(n === 1 ? "Next card" : `${id === "local_high" ? "Highest" : "Lowest"} of next ${n}`, [answer]);
      }
      case "one_of_next_two_higher": return peek(yes ? "At least 1 of the next 2 is higher" : "Neither of the next 2 is higher");
      case "one_of_next_two_lower": return peek(yes ? "At least 1 of the next 2 is lower" : "Neither of the next 2 is lower");
      case "both_higher": return peek(/Yes/.test(text) ? "Both are higher" : "At most one is higher");
      case "both_lower": return peek(/Yes/.test(text) ? "Both are lower" : "At most one is lower");
      case "what_is_it_not": return peek("Ruled out", withoutStop(text).replace(/^The next card is not /, "").split(" or "));
      case "next_card_parity": return peek("Next card", [firstUpper(answer.toLowerCase())]);
      case "power_parity": return peek("In order", answer.split(", ").map(firstUpper));
      case "sixth_sense": return peek(/neither/.test(text) ? "The next card matches!" : `Next card is ${answer}`);
      case "twin_peek": return peek(yes ? "A match in the next 5!" : "No match in the next 5");
      case "run_stopper": return peek(yes ? "Ace or King in the next 5!" : "No Ace or King in the next 5");
      case "fortune_teller": case "the_river":
        return peek(answer.includes(",") ? "Any order" : "Next card", answer.split(", "));
      case "lucky_dip": return peek(answer.replace(/^Its (?:suit colour|suit|value) is /, "It’s ")
        .replace("the current card", "this card").replace("sits in the top half of the deck values", "is in the top half")
        .replace("sits in the bottom half of the deck values", "is in the bottom half"));
      case "split_the_difference": return /Joker/.test(text) ? peek("A Joker is next!") : peek("Gap between cards", [answer.replace(/^the gap is /, "")]);
      case "red_herring":
        return peek("Lies", answer.split(" / ").map(t =>
          firstUpper(t.replace(/^#\d+: /, "").replaceAll(" or ", "/").replace(", ", " "))));
      case "corporate_icebreaker": return peek("One lie", answer.split(" / "));
      case "royal_flush": return /Joker/.test(text) ? peek("A Joker is next!") :
        peek(/: yes/.test(text) ? "Next is 10, J, Q, K or A" : "Next is between 2 and 9");
      case "coming_soon": return peek(firstUpper(answer).replace(" is involved", " in the next 2"));
      case "one_life_left": return show("guard", state.oneLifeLeftLives > 1 ? `${state.oneLifeLeftLives} extra lives!` : "An extra life!");
      case "cursed_shield": return show("guard", "Nudges traded for a shield!");
      case "suited_and_booted": return show("guard", "Safe unless the next suit is", [state.suitedAndBootedSuit]);
      case "cryogen": return show("energy", `Energy frozen at ${state.energy} for 3 turns`);
      case "green_energy_boost": return show("energy", "5 more Energy!");
      case "emergency_cord": return show("charge", "+10 each way and 2 new Jokers");
      case "roll_the_dice": {
        const roll = Number(text.match(/rolled (\d+)/)?.[1]);
        return show("charge", `+${roll} ${roll === 1 ? "Nudge" : "Nudges"} each way`);
      }
      case "need_the_nudge": return show("charge", "Up and Down swapped!");
      case "nudge_nudge": return show("charge", `Nudges are worth ${text.match(/x(\d+)/)?.[1]}× this turn`);
      case "swap": case "banish_it": case "grave_digger": case "jack_of_all_trades":
        return show("swap", id === "banish_it" ? "Sent to the back!" : "Swapped!", [before.card, describeCard(state.current)]);
      case "emergency_services": case "ladies_night": case "assemble": case "number_of_the_beast": case "jackpot": {
        const [, count, ranks] = text.match(/(\d+) face-down (\S+) pulled/) || [];
        const rank = ranks?.replace(/s$/, "").replace("Queen", "Q");
        return count ? show("stack", "On top!", Array(Number(count)).fill(rank)) : show("stack", withoutStop(text));
      }
      case "false_shuffle": return show("stack", "Next 3 go low to high");
      case "twos_company": return show("stack", "The next 2 is marked");
      case "enchant": return show("stack", "Bottom card enchanted!");
      case "burn_the_next_one": return show("burn", "Top card burned!");
      case "tear_corner": return show("mark", "Corner torn!", [before.card]);
      case "next_card_nudge_up": case "next_card_nudge_down":
        return show("deck", id === "next_card_nudge_up" ? "Next card up by 3 at most" : "Next card down by 3 at most");
      case "nudge_up": case "nudge_down": case "nudge_up_2": case "nudge_down_2":
      case "back_to_square_one": case "king_for_a_day": case "nine_to_five":
      case "halve_it": case "double_trouble": case "flip_that_frown":
        return show("change", "New value", [before.rank, valueToRank(getCurrentEffectiveValue())]);
      case "reroll": return show("pick", "Pick again!");
      default: return show("info", withoutStop(text));
    }
  }

  function itemByName(name) {
    const key = name.toLowerCase();
    return [...CHEATS, ...POWERS].find(item => item.name.toLowerCase() === key)?.id || "";
  }

  function rescueItem({power, label}) {
    if (label === "A Stitch In Time") return "stitch_in_time_saves";
    if (label === "Margin For Error") return "margin_of_error";
    return power || itemByName(label);
  }

  function turn(message, reveal) {
    const text = cleanPlayerLogMessage(message);
    if (!text) return cue("info", "");
    if (text.startsWith("Run started")) {
      const power = getPowerById(state.selectedStartPowerId);
      return power ? cue("prize", `${power.name} ready!`, [], power.id) : cue("info", "Make your first guess!");
    }
    if (text.startsWith("Unlocked: ")) {
      const count = state.justUnlockedCheatIds?.length;
      return cue("prize", count > 1 ? `${count} new Cheats available!` : "New Cheat available!");
    }
    if (/deck cleared|cleared the deck/i.test(text)) return cue("win", "Deck cleared!");
    if (/game over/i.test(text)) return cue("info", "Game over");
    const prize = text.match(/^(.+) (added|selected)[!.]?$/);
    if (prize) return cue("prize", `${prize[1]} ${prize[2] === "added" ? "collected!" : "ready!"}`, [], itemByName(prize[1]));
    if (/^Yellow Joker/.test(text)) {
      const joker = reveal?.revealCard || state.current;
      const item = joker?.jokerId;
      const effect = text.replace(/^Yellow Joker: (A Yellow Joker )?/, "").split(/[.!]/)[0];
      const label = effect.replace("RONG swapped Higher and Lower for the rest of this run", "Higher and Lower swapped!")
        .replace(/^Gridless wiped (\d+) cards? .+/, "Cleared $1 from the grid")
        .replace(/^searched for torn cards.+/, "No torn corners to hide")
        .replace(/Timeless shuffled (\d+) revealed playing cards?.*/, "$1 back in the deck!")
        .replace(/cleared active effects,.+/, "Cleared your active effects")
        .replace(/^(removed|discarded|stripped) (\d+) (banked|persistent) (.+)/, "Lost $2 $4");
      return cue("joker", firstUpper(label), [], item);
    }
    const saved = reveal?.rescue?.label || text.match(/^(.+?) saved (?:the run|this guess)/i)?.[1];
    if (saved) return cue("guard", `${saved} saved you!`, [], rescueItem(reveal?.rescue || {label:saved}));
    if (state.forcedNextGuess && text === getForcedGuessMessage(state.forcedNextGuess)) {
      return cue("blocked", forcedCall(state.forcedNextGuess), [], state.forcedNextGuess + "_the_better");
    }
    if (text === getText("game.noEnergy")) return cue("blocked", "Out of Energy!");
    if (text === getText("game.fiveLocked")) return cue("blocked", "This 5 is locked", [], "five_alive");
    const lock = text.match(/no Cheats or Nudges for (\d+) more (turns?|cards?)/i);
    if (lock) return cue("blocked", `No Cheats or Nudges for ${lock[1]} more ${lock[2]}`);
    if (/^6\/7 is armed/.test(text)) return cue("blocked", "6/7 locks your other moves");
    if (/^Correct! Joker/.test(text)) return cue("guard", "The Joker keeps you safe!");
    if (/^Correct! Ace counts/.test(text)) return cue("win", "Aces count high or low!");
    if (/Odd One Out! Safe/.test(text)) return cue("guard", "Even! You’re safe", [], "odd_one_out");
    if (/All In paid out/.test(text)) return cue("charge", "You doubled your Nudges!", [], "all_in");
    if (/Konami Code complete/.test(text)) return cue("guard", "Next 4 guesses are safe!", [], "konami_code");
    if (/Suits You, Sir matched|Lucky 13 hit/.test(text)) return cue("charge", "+5 Nudges each way!", [], /Lucky 13 hit/.test(text) ? "lucky_13" : "suits_you_sir");
    const refund = text.match(/Refund returned (\d+) unnecessary (Nudges?)/);
    if (refund) return cue("charge", `${refund[1]} ${refund[2]} back!`, [], "refund");
    const bonus = text.match(/choose (?:a new |1 )?Power\b|choose (\d+) (?:bonus )?Cheats?/i);
    if (bonus) return cue("prize", bonus[1] ? `Pick ${bonus[1]} ${Number(bonus[1]) === 1 ? "Cheat" : "Cheats"}!` : "Pick a Power!");
    if (/^Correct!/i.test(text)) {
      const pair = text.replace(/['"]/g,"").match(/\b(10|[A2-9JQK]) (?:is (higher|lower) than|equals) (10|[A2-9JQK])\b/i);
      if (pair) return cue("win", pair[2] ? firstUpper(pair[2]) + "!" : "A match!", [pair[3], pair[1]]);
      return cue("win", "You got it!");
    }
    if (/choose a cheat/i.test(text)) return cue("pick", "Pick a Cheat!");
    const label = withoutStop(text.replace(/([.!])\s.+$/, "$1"));
    return cue("info", label);
  }

  function isPair(effect, values) {
    return values.length === 2 && ["change", "swap", "win", "nudge"].includes(effect);
  }

  function summary({label, values, effect}) {
    return values.length ? `${label} ${values.join(isPair(effect, values) ? " → " : ", ")}` : label;
  }

  function valueMarkup(value, _, values) {
    if (value === "Joker" && values.length > 2) {
      return `<b class="call-value call-joker" title="Joker">${PipsItem.draw("yellow_joker_generic")}</b>`;
    }
    const parts = String(value).match(/^(.*)([♣♠♥♦])$/);
    const content = parts ? escapeHtml(parts[1]) + Pips.suitIcon(parts[2]) : escapeHtml(String(value));
    return `<b class="call-value">${content}</b>`;
  }

  function paint(el, result, message) {
    const {effect, label, values, item} = result;
    const key = JSON.stringify(result);
    if (el.firstElementChild?.dataset.cue === key) {
      el.firstElementChild.title = cleanPlayerLogMessage(message);
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pip-call";
    if (item) button.dataset.item = item;
    button.dataset.cue = key;
    button.dataset.effect = effect;
    button.setAttribute("aria-label", `${summary(result).replace(/[.!]$/, "")}. Open run log`);
    button.title = cleanPlayerLogMessage(message);
    button.onclick = openRunLogModal;
    let art = item ? PipsItem.draw(item) : "";
    if (effect === "win") art = Pips.icon("check");
    if (!art && effect === "prize") art = Pips.icon("star");
    const paired = isPair(effect, values);
    const marked = values.map(valueMarkup).join(paired ? Pips.icon("arrow", "call-arrow") : "");
    button.innerHTML = `${art ? `<span class="call-art">${art}</span>` : ""}
      <span class="call-label">${escapeHtml(label)}</span>
      ${marked ? `<span class="call-values">${marked}</span>` : ""}`;
    el.replaceChildren(button);
  }
  return { cheat, turn, summary, paint, rescueItem };
})();
