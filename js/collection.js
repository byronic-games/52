(function () {
  initializeCollectionViews();
  grantEarnedCardBacks();
  const RESTORE_HOLD_DURATION_MS = 1800;

  const cosmetics = typeof getIncludedCardBackCosmetics === "function" ? getIncludedCardBackCosmetics() : [];
  const experienceEl = document.getElementById("shop-experience-value");
  const previewEl = document.getElementById("shop-card-preview");
  const nameEl = document.getElementById("shop-cosmetic-name");
  const descEl = document.getElementById("shop-cosmetic-desc");
  const costEl = document.getElementById("shop-cosmetic-cost");
  const actionBtn = document.getElementById("shop-action-btn");
  const prevBtn = document.getElementById("shop-prev-btn");
  const nextBtn = document.getElementById("shop-next-btn");
  const dotsEl = document.getElementById("shop-dots");
  const noteEl = document.getElementById("shop-note");
  const cardStateSummaryEl = document.getElementById("collection-card-state-summary");
  const cardStateGridEl = document.getElementById("collection-card-state-grid");
  const resetDeckBtn = document.getElementById("collection-reset-deck-btn");
  const resetDeckStatus = document.getElementById("collection-reset-deck-status");
  const cheatsGridEl = document.getElementById("collection-cheats-grid");
  const powersGridEl = document.getElementById("collection-powers-grid");
  const jokersGridEl = document.getElementById("collection-jokers-grid");
  const cheatsSummaryEl = document.getElementById("collection-cheats-summary");
  const powersSummaryEl = document.getElementById("collection-powers-summary");
  const jokersSummaryEl = document.getElementById("collection-jokers-summary");

  let currentIndex = Math.max(0, cosmetics.findIndex((cosmetic) => cosmetic.id === loadSelectedCardBackCosmetic()));
  let resetConfirmUntil = 0;
  let holdTimer = null;
  let activeRestoreCell = null;
  let discoveryHoldTimer = null;
  let activeDiscoveryCard = null;
  const discoveryViews = {
    Cheat: "found",
    Power: "found",
    Joker: "found",
  };

  function getBalance() {
    return typeof loadExperience === "function" ? loadExperience() : 0;
  }

  function renderDots() {
    if (!dotsEl) return;
    const owned = new Set(loadOwnedCardBackCosmetics());
    const viewed = loadDiscoveredSet(COLLECTION_VIEWED_KEY);
    dotsEl.innerHTML = "";
    cosmetics.forEach((back, index) => {
      const dot = document.createElement("span");
      dot.className = `shop-dot${index === currentIndex ? " active" : ""}`;
      dot.classList.toggle("is-new", owned.has(back.id) && !viewed.has("back:" + back.id));
      dotsEl.appendChild(dot);
    });
    Pips.setNewFlash(document.getElementById("card-backs-title"), !!dotsEl.querySelector(".is-new"));
  }

  function renderCurrentCosmetic() {
    if (!cosmetics.length || !experienceEl || !previewEl || !nameEl || !descEl || !costEl || !actionBtn) return;

    const cosmetic = cosmetics[currentIndex] || cosmetics[0];
    const balance = getBalance();
    const owned = isCardBackCosmeticOwned(cosmetic.id);
    const selected = loadSelectedCardBackCosmetic() === cosmetic.id;

    experienceEl.innerText = String(balance);
    nameEl.innerText = cosmetic.name;
    descEl.innerText = cosmetic.description || "";
    const goal = !owned && cosmetic.goal;
    const progress = goal && getCardBackProgress()[goal.key];
    costEl.innerText = owned ? (selected ? "Equipped" : "Owned") :
      goal ? `${goal.label} · ${progress || 0} / ${goal.target}` : `${cosmetic.cost} XP`;

    previewEl.className = "shop-card-preview";
    previewEl.innerHTML = PipsBack.render(cosmetic);
    PipsFX.animateBack(previewEl, 280);
    actionBtn.disabled = selected || !!goal || (!owned && balance < cosmetic.cost);
    actionBtn.innerText = selected ? "Equipped" : owned ? "Equip" : goal ? "Locked" : `Buy for ${cosmetic.cost} XP`;
    if (noteEl) noteEl.innerText = `${currentIndex + 1} / ${cosmetics.length}`;
    renderDots();
  }

  function moveCosmetic(delta) {
    if (!cosmetics.length) return;
    currentIndex = (currentIndex + delta + cosmetics.length) % cosmetics.length;
    const id = cosmetics[currentIndex].id;
    if (isCardBackCosmeticOwned(id) && markCollectionViewed("back", id)) {
      PipsFX.burst(previewEl, "hit", "gold");
    }
    renderCurrentCosmetic();
  }

  function getSuitName(suit) {
    return SUIT_NAMES?.[suit] || String(suit || "");
  }

  function getCardTextLabel(rank, suit) {
    return `${rank} of ${getSuitName(suit)}`;
  }

  function syncSnapshotCardBackStatus(cardId, status) {
    if (!cardId || typeof sessionStorage === "undefined" || typeof GAME_STATE_SNAPSHOT_KEY === "undefined") return;
    const raw = sessionStorage.getItem(GAME_STATE_SNAPSHOT_KEY);
    if (!raw) return;
    try {
      const snapshot = JSON.parse(raw);
      if (!snapshot || typeof snapshot !== "object") return;
      const statuses = snapshot.cardBackStatuses && typeof snapshot.cardBackStatuses === "object"
        ? snapshot.cardBackStatuses
        : {};
      if (status) {
        statuses[cardId] = status;
      } else {
        delete statuses[cardId];
      }
      snapshot.cardBackStatuses = statuses;
      sessionStorage.setItem(GAME_STATE_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      // Persistent storage is the source of truth.
    }
  }

  function restoreMarkedCard(cardId) {
    if (!cardId || typeof loadCardBackStatuses !== "function" || typeof saveCardBackStatuses !== "function") return false;
    const statuses = loadCardBackStatuses();
    const current = statuses?.[cardId];
    if (!current?.tornCorner && !current?.enchanted) return false;

    const nextStatus = { ...current, tornCorner: false, enchanted: false };
    const isDefaultStatus = !nextStatus.tornCorner && !nextStatus.enchanted && (!nextStatus.backColor || nextStatus.backColor === "blue");
    if (isDefaultStatus) {
      delete statuses[cardId];
      syncSnapshotCardBackStatus(cardId, null);
    } else {
      statuses[cardId] = nextStatus;
      syncSnapshotCardBackStatus(cardId, nextStatus);
    }
    saveCardBackStatuses(statuses);
    return true;
  }

  function renderCardStateGrid() {
    if (!cardStateGridEl || !cardStateSummaryEl || !Array.isArray(SUITS) || !Array.isArray(RANKS)) return;

    const statuses = typeof loadCardBackStatuses === "function" ? loadCardBackStatuses() : {};
    const tornIds = new Set(
      Object.entries(statuses || {})
        .filter(([, status]) => !!status?.tornCorner)
        .map(([cardId]) => cardId)
    );
    const enchantedIds = new Set(
      Object.entries(statuses || {})
        .filter(([, status]) => !!status?.enchanted)
        .map(([cardId]) => cardId)
    );

    cardStateGridEl.innerHTML = "";
    SUITS.forEach((suit) => {
      RANKS.forEach((rank) => {
        const cardId = getCardId(suit, rank.r);
        const isTorn = tornIds.has(cardId);
        const isEnchanted = enchantedIds.has(cardId);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.dataset.cardId = cardId;
        cell.dataset.cardLabel = `${rank.r}${suit}`;
        cell.dataset.cardTextLabel = getCardTextLabel(rank.r, suit);
        cell.dataset.torn = isTorn ? "true" : "false";
        cell.dataset.enchanted = isEnchanted ? "true" : "false";
        cell.className = `profile-card-state-cell ${suit === SUITS[1] || suit === SUITS[2] ? "red" : "black"} ${isTorn ? "torn" : ""} ${isEnchanted ? "enchanted" : ""}`;
        const marks = [isTorn ? "torn corner" : "", isEnchanted ? "enchanted" : ""].filter(Boolean).join(" and ");
        cell.setAttribute("aria-label", `${rank.r}${suit}${marks ? ` has ${marks}` : " has no marks"}`);
        cell.innerHTML = `<span class="profile-card-state-rank">${rank.r}</span><span class="profile-card-state-suit">${Pips.suitIcon(suit)}</span>`;
        cardStateGridEl.appendChild(cell);
      });
    });

    const parts = [];
    if (tornIds.size > 0) parts.push(`${tornIds.size} torn ${tornIds.size === 1 ? "card" : "cards"}`);
    if (enchantedIds.size > 0) parts.push(`${enchantedIds.size} enchanted ${enchantedIds.size === 1 ? "card" : "cards"}`);
    cardStateSummaryEl.textContent = parts.length > 0
      ? `${parts.join(", ")} marked.`
      : "No card marks currently active.";
  }

  function clearRestoreHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    activeRestoreCell?.classList.remove("restore-hold-active");
    activeRestoreCell = null;
  }

  function beginRestoreHold(cell) {
    if (!cell || (cell.dataset.torn !== "true" && cell.dataset.enchanted !== "true")) return;
    clearRestoreHold();
    activeRestoreCell = cell;
    cell.classList.add("restore-hold-active");
    if (resetDeckStatus) resetDeckStatus.innerText = "Keep holding to repair this card.";
    holdTimer = setTimeout(() => {
      const cardId = cell.dataset.cardId || "";
      const label = cell.dataset.cardTextLabel || cell.dataset.cardLabel || "Card";
      const restored = restoreMarkedCard(cardId);
      clearRestoreHold();
      if (resetDeckStatus) {
        resetDeckStatus.innerText = restored ? `${label} restored.` : "That card has no marks.";
      }
      renderCardStateGrid();
    }, RESTORE_HOLD_DURATION_MS);
  }

  function getEntryDescription(entry, typeLabel) {
    if (!entry) return "";
    if (entry.description) return entry.description;
    if (typeLabel === "Cheat" && typeof CHEAT_DESCRIPTIONS !== "undefined") {
      return CHEAT_DESCRIPTIONS?.[entry.name] || "";
    }
    return "";
  }

  function ensureDiscoveryTabs(gridEl, typeLabel, onChange) {
    const section = gridEl?.closest(".collection-section");
    const head = section?.querySelector(".collection-section-head");
    if (!head) return;
    let tabs = head.querySelector(".collection-discovery-tabs");
    if (!tabs) {
      tabs = document.createElement("div");
      tabs.className = "collection-discovery-tabs";
      ["found", "locked", "all"].forEach((view) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.dataset.view = view;
        tab.textContent = view === "found" ? "Found" : view === "locked" ? "Locked" : "All";
        tab.addEventListener("click", () => {
          discoveryViews[typeLabel] = view;
          onChange();
        });
        tabs.appendChild(tab);
      });
      head.appendChild(tabs);
    }
    tabs.querySelectorAll("button").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.view === discoveryViews[typeLabel]);
    });
  }

  function clearDiscoveryHold() {
    if (discoveryHoldTimer) {
      clearTimeout(discoveryHoldTimer);
      discoveryHoldTimer = null;
    }
    activeDiscoveryCard?.classList.remove("detail-holding");
    document.querySelector(".collection-discovery-detail.is-visible")?.classList.remove("is-visible");
    activeDiscoveryCard = null;
  }

  function beginDiscoveryHold(card, inspect) {
    if (!card || card.dataset.hasDetail !== "true") return;
    clearDiscoveryHold();
    activeDiscoveryCard = card;
    discoveryHoldTimer = setTimeout(() => {
      const detail = card.querySelector(".collection-discovery-detail");
      if (!detail) return;
      detail.style.visibility = "hidden";
      detail.classList.add("is-visible");
      const detailWidth = detail.offsetWidth;
      const detailHeight = detail.offsetHeight;
      const rect = card.getBoundingClientRect();
      const top = Math.max(12, rect.top - detailHeight - 10);
      const left = Math.min(
        window.innerWidth - detailWidth - 10,
        Math.max(10, rect.left + (rect.width / 2) - (detailWidth / 2))
      );
      detail.style.setProperty("--detail-top", `${top}px`);
      detail.style.setProperty("--detail-left", `${left}px`);
      card.classList.add("detail-holding");
      detail.style.visibility = "";
      inspect();
      discoveryHoldTimer = null;
    }, 420);
  }

  function renderDiscoveryGrid(gridEl, summaryEl, entries, discoveredSet, typeLabel) {
    if (!gridEl) return;
    const included = entries.filter((entry) => entry?.included !== false && entry?.id);
    const discoveredEntries = included.filter((entry) => discoveredSet.has(entry.id));
    const lockedEntries = included.filter((entry) => !discoveredSet.has(entry.id));
    const discoveredCount = discoveredEntries.length;
    const activeView = discoveryViews[typeLabel] || "found";
    const visibleEntries = activeView === "found"
      ? discoveredEntries
      : activeView === "locked"
        ? lockedEntries
        : included;
    if (summaryEl) summaryEl.innerText = `${discoveredCount}/${included.length} discovered`;
    ensureDiscoveryTabs(gridEl, typeLabel, renderDiscovery);
    const type = typeLabel.toLowerCase();
    const viewed = loadDiscoveredSet(COLLECTION_VIEWED_KEY);
    const unseen = new Set(discoveredEntries.filter(entry => !viewed.has(type + ":" + entry.id)).map(entry => entry.id));
    const foundTab = gridEl.closest(".collection-section").querySelector('[data-view="found"]');
    Pips.setNewFlash(foundTab, unseen.size > 0);

    gridEl.innerHTML = "";
    gridEl.classList.toggle("locked-view", activeView === "locked");
    gridEl.classList.toggle("found-view", activeView === "found");
    gridEl.classList.toggle("all-view", activeView === "all");
    if (!visibleEntries.length) {
      const empty = document.createElement("p");
      empty.className = "collection-discovery-empty";
      empty.textContent = activeView === "found"
        ? `No ${typeLabel.toLowerCase()} items found yet.`
        : `No ${activeView} ${typeLabel.toLowerCase()} items.`;
      gridEl.appendChild(empty);
      return;
    }
    visibleEntries.forEach((entry) => {
      const discovered = discoveredSet.has(entry.id);
      const button = document.createElement("button");
      const rarity = document.createElement("span");
      const name = document.createElement("strong");
      const detail = document.createElement("span");
      const detailText = discovered ? getEntryDescription(entry, typeLabel) : "";
      button.type = "button";
      button.className = `collection-discovery-card ${discovered ? "discovered" : "locked"}`;
      button.dataset.entryId = entry.id;
      button.dataset.hasDetail = detailText ? "true" : "false";
      rarity.className = "collection-discovery-rarity";
      rarity.textContent = discovered ? (entry.rarity || "common") : "undiscovered";
      name.textContent = discovered ? entry.name : "?";
      if (!discovered && activeView !== "locked") {
        name.textContent = `Unknown ${typeLabel}`;
      }
      button.innerHTML = PipsItem.draw(discovered ? entry.id : "?");
      button.append(rarity, name);
      function showDetail() {
        if (summaryEl) summaryEl.innerText = `${entry.name} · ${detailText}`;
        if (!unseen.delete(entry.id)) return;
        markCollectionViewed(type, entry.id);
        Pips.setNewFlash(button, false);
        Pips.setNewFlash(foundTab, unseen.size > 0);
        PipsFX.burst(button, "hit", "gold");
      }
      if (discovered) {
        Pips.setNewFlash(button, unseen.has(entry.id));
        button.addEventListener("click", showDetail);
      }
      if (detailText) {
        detail.className = "collection-discovery-detail";
        detail.textContent = detailText;
        button.appendChild(detail);
        button.addEventListener("pointerdown", (event) => {
          if (event.button !== undefined && event.button !== 0) return;
          event.preventDefault();
          button.setPointerCapture?.(event.pointerId);
          beginDiscoveryHold(button, showDetail);
        });
        button.addEventListener("pointerup", clearDiscoveryHold);
        button.addEventListener("pointerleave", clearDiscoveryHold);
        button.addEventListener("pointercancel", clearDiscoveryHold);
      }
      gridEl.appendChild(button);
    });
  }

  function renderDiscovery() {
    const stats = loadItemUsageStats();
    const picked = type => getCollectedItemIds(type, stats);
    const discoveredCheats = picked("cheat");
    const discoveredPowers = picked("power");
    const discoveredJokers = picked("joker");
    renderDiscoveryGrid(cheatsGridEl, cheatsSummaryEl, Array.isArray(CHEATS) ? CHEATS : [], discoveredCheats, "Cheat");
    renderDiscoveryGrid(powersGridEl, powersSummaryEl, Array.isArray(POWERS) ? POWERS : [], discoveredPowers, "Power");
    renderDiscoveryGrid(jokersGridEl, jokersSummaryEl, Array.isArray(YELLOW_JOKERS) ? YELLOW_JOKERS : [], discoveredJokers, "Joker");
  }

  actionBtn?.addEventListener("click", () => {
    const cosmetic = cosmetics[currentIndex] || cosmetics[0];
    const owned = isCardBackCosmeticOwned(cosmetic.id);
    if (!equipCardBack(cosmetic.id)) return;
    PipsFX.burst(previewEl, owned ? "streak" : "find");
    renderCurrentCosmetic();
  });

  prevBtn?.addEventListener("click", () => moveCosmetic(-1));
  nextBtn?.addEventListener("click", () => moveCosmetic(1));

  cardStateGridEl?.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const cell = event.target.closest(".profile-card-state-cell.torn, .profile-card-state-cell.enchanted");
    if (!cell || !cardStateGridEl.contains(cell)) return;
    event.preventDefault();
    cell.setPointerCapture?.(event.pointerId);
    beginRestoreHold(cell);
  });
  cardStateGridEl?.addEventListener("pointerup", clearRestoreHold);
  cardStateGridEl?.addEventListener("pointerleave", clearRestoreHold);
  cardStateGridEl?.addEventListener("pointercancel", clearRestoreHold);

  resetDeckBtn?.addEventListener("click", () => {
    const now = Date.now();
    if (now < resetConfirmUntil) {
      if (typeof resetDeckAlterations === "function") resetDeckAlterations();
      resetConfirmUntil = 0;
      if (resetDeckStatus) resetDeckStatus.innerText = "Deck state reset. Marks removed.";
      renderCardStateGrid();
      return;
    }
    resetConfirmUntil = now + 3500;
    if (resetDeckStatus) resetDeckStatus.innerText = "Tap Reset Deck again to remove all tears, enchantments, and card-back marks.";
  });

  renderCurrentCosmetic();
  renderCardStateGrid();
  renderDiscovery();
})();
