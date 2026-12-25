const CARD_BACK_COSMETICS = [
  {
    id: "classic",
    name: "Pips",
    description: "Always sneaking a peek.",
    cost: 0,
    included: true,
    previewClass: "card-back-cosmetic-classic",
  },
  {
    id: "midnight_stars",
    name: "Midnight Stars",
    description: "One more hand before bed.",
    cost: 120,
    included: true,
    previewClass: "card-back-cosmetic-midnight-stars",
  },
  {
    id: "neon_table",
    name: "Neon Table",
    description: "The last table still open.",
    cost: 180,
    included: true,
    previewClass: "card-back-cosmetic-neon-table",
  },
  {
    id: "royal_felt",
    name: "Royal Felt",
    description: "Made for kings and queens.",
    cost: 240,
    included: true,
    previewClass: "card-back-cosmetic-royal-felt",
  },
  {
    id: "oll_logo",
    name: "OLL Logo",
    description: "OLL logo card back.",
    cost: 300,
    included: true,
    previewClass: "card-back-cosmetic-oll-logo",
    image: "images/card_backs/oll_logo.png",
  },
  {
    id: "muse_logo",
    name: "Muse Logo",
    description: "Muse logo card back.",
    cost: 400,
    included: true,
    previewClass: "card-back-cosmetic-muse-logo",
    image: "images/card_backs/muse_logo.png",
  },
  {
    id: "rocco_birthday",
    name: "Rocco Birthday",
    description: "Happy birthday, Rocco!",
    cost: 0,
    included: true,
    hiddenWhenUnowned: true,
    previewClass: "card-back-cosmetic-rocco-birthday",
    image: "images/card_backs/rocco_birthday.png",
  },
];

// A goal is earned automatically and never costs XP. Existing cosmetic IDs stay valid.
const PIPS_BACK_SERIES = [
  ["blush", "Blush", "A shy little tabby.", "correct", 3, "Get 3 guesses right"],
  ["daisy", "Daisy", "Grows in sunny spots.", 8],
  ["cheddar", "Cheddar", "A very good slice.", 15],
  ["small_fry", "Small Fry", "Still in fish school.", "correct", 25, "Get 25 guesses right"],
  ["puddle", "Puddle", "A duck in its element.", 22],
  ["dozy", "Dozy", "Five more minutes.", "runs", 5, "Start 5 runs"],
  ["hop", "Hop", "Pond champion.", 32],
  ["sunny", "Sunny", "Up with the sun.", "daily", 3, "Play 3 Daily runs"],
  ["cookie", "Cookie", "One bite missing.", 42],
  ["sprout", "Sprout", "Two leaves and counting.", "power", 5, "Pick 5 different Powers"],
  ["little_planet", "Little Planet", "One ring is plenty.", 55],
  ["wild_berry", "Wild Berry", "Sweet with a little bite.", "cheat", 10, "Pick 10 different Cheats"],
  ["honeybee", "Honeybee", "Busy making honey.", 65],
  ["lemon", "Lemon Drop", "Freshly squeezed.", "correct", 100, "Get 100 guesses right"],
  ["panda", "Bamboo", "Lunch comes first.", 80],
  ["boo", "Boo!", "Did I scare you?", "joker", 1, "Reveal a Joker"],
  ["egg", "Over Easy", "Breakfast is served.", 95],
  ["seal", "Polar", "A very chill seal.", "daily", 7, "Play 7 Daily runs"],
  ["yarn", "Tangled", "Someone found the yarn.", 115],
  ["rocket", "Lift Off", "Next stop, the moon.", "runs", 20, "Start 20 runs"],
  ["checker", "Checkmate", "A little square.", 140],
  ["crowned", "Crowned", "The whole pack bows.", "clears", 1, "Clear a deck"],
  ["lucky", "Four Leaves", "Never leave home without it.", 210],
  ["shooting_star", "Starstruck", "Make a wish.", "correct", 520, "Get 520 guesses right"],
  ["eclipse", "Eclipse", "The rarest sight.", "black", 1, "Clear the Black deck"],
];

CARD_BACK_COSMETICS.splice(1, 0, ...PIPS_BACK_SERIES.map(([id, name, description, priceOrKey, target, label]) => ({
  id, name, description, included: true, cost: target ? 0 : priceOrKey,
  goal: target ? { key: priceOrKey, target, label } : null,
})));

if (typeof CARD_BACK_CATALOG_OVERRIDES !== "undefined" && CARD_BACK_CATALOG_OVERRIDES) {
  CARD_BACK_COSMETICS.forEach((cosmetic) => {
    const override = CARD_BACK_CATALOG_OVERRIDES[cosmetic.id];
    if (!override) return;
    ["name", "description", "cost", "included", "hiddenWhenUnowned", "image"].forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(override, key)) cosmetic[key] = override[key];
    });
  });
  Object.entries(CARD_BACK_CATALOG_OVERRIDES).forEach(([id, override]) => {
    if (!id || CARD_BACK_COSMETICS.some((cosmetic) => cosmetic.id === id)) return;
    CARD_BACK_COSMETICS.push({
      id,
      name: override.name || id,
      description: override.description || "",
      cost: Math.max(0, Number(override.cost) || 0),
      included: override.included !== false,
      hiddenWhenUnowned: !!override.hiddenWhenUnowned,
      image: override.image || "",
    });
  });
}

function getCardBackCosmeticById(id) {
  return CARD_BACK_COSMETICS.find((cosmetic) => cosmetic.id === id) || CARD_BACK_COSMETICS[0];
}

function getSelectedCardBackCosmetic() {
  return getCardBackCosmeticById(
    typeof loadSelectedCardBackCosmetic === "function" ? loadSelectedCardBackCosmetic() : "classic",
  );
}

function getIncludedCardBackCosmetics() {
  const selectedId = typeof loadSelectedCardBackCosmetic === "function" ? loadSelectedCardBackCosmetic() : "classic";
  return CARD_BACK_COSMETICS.filter((cosmetic) => {
    if (cosmetic.included === false) return false;
    if (!cosmetic.hiddenWhenUnowned) return true;
    return cosmetic.id === selectedId || (
      typeof isCardBackCosmeticOwned === "function" && isCardBackCosmeticOwned(cosmetic.id)
    );
  });
}

function getCardBackProgress() {
  const stats = loadProfileStats();
  const wins = loadDeckWins();
  const items = typeof loadItemUsageStats === "function" ? loadItemUsageStats() : {};
  const picked = (type) => typeof getCollectedItemIds === "function" ? getCollectedItemIds(type, items).size : 0;
  return {
    runs: stats.runsStarted,
    daily: Math.max(stats.dailyRunsStarted, stats.dailyAttempts),
    correct: stats.totalCorrectGuesses,
    clears: Math.max(stats.totalDecksCleared, ...Object.values(wins), ...Object.values(stats.decksClearedByColor)) + stats.dailyClears,
    black: Math.max(stats.decksClearedByColor.black, wins.black),
    power: picked("power"), cheat: picked("cheat"), joker: picked("joker"),
  };
}

function grantEarnedCardBacks() {
  const progress = getCardBackProgress();
  const owned = new Set(loadOwnedCardBackCosmetics());
  const rewards = getIncludedCardBackCosmetics().filter(({ id, goal }) =>
    goal && !owned.has(id) && progress[goal.key] >= goal.target);
  if (rewards.length) {
    saveOwnedCardBackCosmetics([...owned, ...rewards.map(item => item.id)]);
    window.dispatchEvent(new CustomEvent("pips:earned", {detail: rewards}));
  }
  return rewards;
}

// Re-read the balance at activation time. The bank can pay out with the album open.
function equipCardBack(id) {
  const item = getIncludedCardBackCosmetics().find(entry => entry.id === id);
  if (!item) return false;
  if (!isCardBackCosmeticOwned(item.id)) {
    const balance = loadExperience();
    if (item.goal || balance < item.cost) return false;
    saveExperience(balance - item.cost);
    unlockCardBackCosmetic(item.id);
  }
  saveSelectedCardBackCosmetic(item.id);
  // Equipping (including a direct purchase) means the player inspected this back.
  if (typeof markCollectionViewed === "function") markCollectionViewed("back", item.id);
  return true;
}
