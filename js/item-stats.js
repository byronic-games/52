const ITEM_STATS_KEY = "hl_prototype_item_usage_stats_v1";
const COLLECTION_VIEWED_KEY = "hl_prototype_collection_viewed_v1";

function normalizeItemStatEntry(entry = {}) {
  return {
    discovered: Math.max(0, Math.floor(Number(entry.discovered) || 0)),
    offered: Math.max(0, Math.floor(Number(entry.offered) || 0)),
    picked: Math.max(0, Math.floor(Number(entry.picked) || 0)),
    used: Math.max(0, Math.floor(Number(entry.used) || 0)),
    success: Math.max(0, Math.floor(Number(entry.success) || 0)),
  };
}

function normalizeItemStats(stats = {}) {
  const normalized = { cheat: {}, power: {}, joker: {} };
  ["cheat", "power", "joker"].forEach((type) => {
    Object.entries(stats?.[type] || {}).forEach(([id, entry]) => {
      if (!id) return;
      normalized[type][id] = normalizeItemStatEntry(entry);
    });
  });
  return normalized;
}

function loadItemUsageStats() {
  try {
    return normalizeItemStats(JSON.parse(localStorage.getItem(ITEM_STATS_KEY) || "{}"));
  } catch {
    return normalizeItemStats();
  }
}

function saveItemUsageStats(stats) {
  const normalized = normalizeItemStats(stats);
  localStorage.setItem(ITEM_STATS_KEY, JSON.stringify(normalized));
  return normalized;
}

function recordItemUsageStat(type, id, field, amount = 1) {
  const normalizedType = String(type || "").toLowerCase();
  const normalizedField = String(field || "").toLowerCase();
  const normalizedId = String(id || "").trim();
  if (!["cheat", "power", "joker"].includes(normalizedType) || !normalizedId) return loadItemUsageStats();
  if (!["discovered", "offered", "picked", "used", "success"].includes(normalizedField)) return loadItemUsageStats();

  const stats = loadItemUsageStats();
  const entry = normalizeItemStatEntry(stats[normalizedType][normalizedId]);
  entry[normalizedField] = Math.max(0, entry[normalizedField] + Math.max(1, Math.floor(Number(amount) || 1)));
  stats[normalizedType][normalizedId] = entry;
  const saved = saveItemUsageStats(stats);
  if (["used", "picked"].includes(normalizedField) && entry[normalizedField] === 1 &&
      typeof grantEarnedCardBacks === "function") grantEarnedCardBacks();
  return saved;
}

function recordItemsOffered(type, entries) {
  (Array.isArray(entries) ? entries : []).forEach((entry) => {
    recordItemUsageStat(type, entry?.id || entry?.jokerId, "offered");
  });
}

function recordItemDiscovered(type, ids) {
  (Array.isArray(ids) ? ids : [ids]).forEach((id) => {
    recordItemUsageStat(type, id, "discovered");
  });
}

// Before usage counters, explicit discoveries were stored separately.
// A meta unlock only adds a Cheat to the offer pool.
function getCollectedItemIds(type, stats = loadItemUsageStats()) {
  const ids = type === "power" ? loadDiscoveredPowers()
    : type === "joker" ? loadDiscoveredJokers() : loadDiscoveredSet(DISCOVERED_CHEATS_KEY);
  if (type === "cheat") {
    for (const [id, entry] of Object.entries(loadCheatUnlocks())) {
      if (entry?.discovered && entry.discoverySource === "random") ids.add(id);
    }
  }
  for (const [id, entry] of Object.entries(stats[type] || {})) {
    if (entry.picked || entry.used || entry.success) ids.add(id);
  }
  return ids;
}

function getItemUsageStat(type, id) {
  const stats = loadItemUsageStats();
  return normalizeItemStatEntry(stats[String(type || "").toLowerCase()]?.[String(id || "").trim()]);
}

// An offer, acquiring the item, and opening its album entry are separate events.
function getAlbumOwnership(stats = loadItemUsageStats()) {
  const crowns = getLocalCrownSnapshot();
  return {
    back: new Set(loadOwnedCardBackCosmetics()),
    cheat: getCollectedItemIds("cheat", stats),
    power: getCollectedItemIds("power", stats),
    joker: getCollectedItemIds("joker", stats),
    crown: new Set(CROWN_REWARDS.filter(c => crowns[c.flag]).map(c => c.id)),
  };
}

function initializeCollectionViews() {
  if (localStorage.getItem(COLLECTION_VIEWED_KEY) !== null) return;
  // Start with the old collection seen. Run this before granting new milestones.
  const owned = getAlbumOwnership();
  // These awards did not exist in pre-album saves. Let past wins reveal them now.
  owned.crown.delete("yellow");
  owned.crown.delete("black");
  const viewed = Object.entries(owned).flatMap(([type, ids]) => Array.from(ids, id => `${type}:${id}`));
  saveDiscoveredSet(COLLECTION_VIEWED_KEY, viewed);
}

function markCollectionViewed(type, id) {
  const viewed = loadDiscoveredSet(COLLECTION_VIEWED_KEY);
  const key = `${type}:${id}`;
  if (viewed.has(key)) return false;
  viewed.add(key);
  saveDiscoveredSet(COLLECTION_VIEWED_KEY, [...viewed]);
  return true;
}
