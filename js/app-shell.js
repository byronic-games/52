(function () {
  if (window.location.protocol === "file:") {
    const root = document.getElementById("app-root");
    if (root) {
      const message = document.createElement("main");
      message.style.cssText = "max-width:440px;margin:15vh auto;padding:24px;font:16px/1.6 Fredoka,sans-serif;color:#183b65";
      const title = document.createElement("h1");
      title.textContent = "Open 52! with its launcher";
      const instructions = document.createElement("p");
      instructions.textContent = "Double-click Play 52.cmd in the game folder. It starts the local server and opens the game. Keep its window open while playing.";
      const link = document.createElement("a");
      link.href = `http://127.0.0.1:5252/index.html${window.location.search}${window.location.hash}`;
      link.style.color = "#174cb4";
      link.textContent = "Server already running? Open the game";
      message.append(title, instructions, link);
      root.replaceChildren(message);
    }
    return;
  }
  const ASSET_VERSION = "20261225a";
  const VIEW_TITLES = {
    home: APP_STRINGS.nav.home,
    setup: APP_STRINGS.nav.play,
    play: APP_STRINGS.nav.play,
    daily: APP_STRINGS.nav.daily,
    collection: APP_STRINGS.nav.collection,
    shop: APP_STRINGS.nav.shop,
    profile: APP_STRINGS.nav.profile,
    settings: APP_STRINGS.nav.settings,
    deck: APP_STRINGS.nav.deckState,
    help: APP_STRINGS.nav.help,
  };
  const GAME_SCRIPT_SOURCES = [
    `js/state.js?v=${ASSET_VERSION}`,
    `js/logic.js?v=${ASSET_VERSION}`,
    `js/pips-feedback.js?v=${ASSET_VERSION}`,
    `js/render.js?v=${ASSET_VERSION}`,
    `js/input.js?v=${ASSET_VERSION}`,
    `js/main.js?v=${ASSET_VERSION}`,
  ];
  const PAGE_SIZE = 10;
  const DAILY_BOARD_PAGE_SIZE = 5;
  const DAILY_WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
  const DAILY_MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const app = {
    view: "home",
    collectionType: "back",
    selectedCollectionId: "",
    profileTab: "stats",
    boardPage: 0,
    scoresTab: "daily",
    scoresPage: 0,
    selectedHeroKey: "",
    dailyDate: "",
    dailyVariant: "normal",
    dailyPage: 0,
    selectedDeck: normalizeDeckKey(loadSelectedDeck()),
    selectedLevel: normalizeLevelNumber(loadSelectedLevel()),
    gameLoaded: false,
    gameLoading: null,
    settingsResetTimer: null,
    settingsResetRaf: 0,
    settingsResetStartedAt: 0,
    settingsResetTriggered: false,
    deckCardResetTimer: null,
    deckCardResetCell: null,
    routeReady: false,
    routeToken: 0,
  };

  const root = document.getElementById("app-root");
  const appViewsEl = document.querySelector(".app-views");
  const homeBtn = document.getElementById("top-home-btn");
  const topCrownsEl = document.getElementById("top-crowns");
  const xpEl = document.getElementById("top-experience-value");
  const menuBtn = document.getElementById("top-menu-btn");
  const shellMenu = document.getElementById("shell-menu");
  const shellMenuBackdrop = document.getElementById("shell-menu-backdrop");
  const modal = document.getElementById("shell-modal");
  const modalTitle = document.getElementById("shell-modal-title");
  const modalBody = document.getElementById("shell-modal-body");
  const views = new Map(Array.from(document.querySelectorAll(".app-view")).map((el) => [el.dataset.view, el]));
  let overlayReturnFocus = null;
  let lastSetupCardTapKey = null;
  let lastSetupCardTapTime = 0;
  const SETUP_CARD_DOUBLE_TAP_MS = 350;

  function handleSetupCardTap(key, applySelection) {
    const now = Date.now();
    const isDoubleTap = key === lastSetupCardTapKey && (now - lastSetupCardTapTime) < SETUP_CARD_DOUBLE_TAP_MS;
    lastSetupCardTapKey = isDoubleTap ? null : key;
    lastSetupCardTapTime = now;
    applySelection();
    if (isDoubleTap) startSelectedRun();
  }

  function startSelectedRun() {
    saveSelectedDeck(app.selectedDeck);
    saveSelectedLevel(app.selectedDeck === "black" ? 1 : app.selectedLevel);
    navigate("play", { deck: app.selectedDeck, level: app.selectedDeck === "black" ? 1 : app.selectedLevel });
  }

  function getTodayKey() {
    return typeof getCurrentDailyDateKey === "function" ? getCurrentDailyDateKey() : new Date().toISOString().slice(0, 10);
  }

  function buildUrl(view, options = {}) {
    const params = new URLSearchParams();
    if (view && view !== "home") params.set("view", view);
    Object.entries(options).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      params.set(key, String(value));
    });
    const query = params.toString();
    return query ? `index.html?${query}` : "index.html";
  }

  function getShellPendingPowerId() {
    try {
      if (app.view !== "play" || typeof state === "undefined") return "";
      const pendingPowerId = state.powerChoiceAnimating?.power?.id || "";
      if (pendingPowerId && typeof getPowerById === "function" && getPowerById(pendingPowerId)) {
        return pendingPowerId;
      }
    } catch {
      return "";
    }
    return "";
  }

  function getShellVisiblePowerIds() {
    try {
      if (app.view !== "play" || typeof state === "undefined") return [];
      const ids = Array.isArray(state.powers) ? state.powers : [];
      const visible = ids.filter((powerId) => (
        powerId &&
        powerId !== "nudge_engine" &&
        typeof getPowerById === "function" &&
        getPowerById(powerId)
      ));
      const pendingPowerId = getShellPendingPowerId();
      if (pendingPowerId && !visible.includes(pendingPowerId)) {
        visible.push(pendingPowerId);
      }
      if (!visible.length && state.selectedStartPowerId && typeof getPowerById === "function" && getPowerById(state.selectedStartPowerId)) {
        visible.push(state.selectedStartPowerId);
      }
      return Array.from(new Set(visible));
    } catch {
      return [];
    }
  }

  function buildShellPowerStackMarkup(powerIds, pendingPowerId = "") {
    return `<span class="top-power-stack" aria-hidden="true">
      ${powerIds.map(id => `<span data-power-id="${escapeHtml(id)}"
        class="top-power-stack-item${pendingPowerId === id ? " pending-power-target" : ""}"
        title="${escapeHtml(getPowerById(id)?.name || "")}">${PipsItem.draw(id)}</span>`).join("")}
      </span>`;
  }

  function refreshTopBar() {
    if (app.view === "play" && typeof isRevealConcealed === "function" && isRevealConcealed()) return;
    if (app.view === "home" && document.querySelector(".home-intro").dataset.date !== getTodayKey()) refreshHomeGoal();
    if (xpEl && typeof loadExperience === "function") {
      let value = loadExperience();
      try {
        if (
          typeof state !== "undefined" &&
          state?.experienceBanking &&
          Number.isFinite(Number(state.displayExperience))
        ) {
          value = Math.max(0, Math.floor(Number(state.displayExperience)));
        }
      } catch {
        value = loadExperience();
      }
      xpEl.textContent = String(value);
      xpEl.closest(".app-xp").classList.toggle("long-balance", value >= 10000);
      xpEl.closest(".app-xp").hidden = app.view === "play" && !loadExperienceDisplayEnabled();
    }
    if (topCrownsEl) {
      const powerIds = getShellVisiblePowerIds();
      if (app.view === "play") {
        delete topCrownsEl.dataset.crowns;
        const pendingPowerId = getShellPendingPowerId();
        const powers = powerIds.map((powerId) => getPowerById(powerId)?.name).filter(Boolean).join(", ");
        topCrownsEl.classList.add("is-power-stack");
        topCrownsEl.tabIndex = powerIds.length ? 0 : -1;
        topCrownsEl.setAttribute("aria-label", powers ? `Active powers: ${powers}` : "No active powers");
        const key = powerIds.join(",") + "|" + pendingPowerId;
        if (topCrownsEl.dataset.stack !== key) {
          topCrownsEl.dataset.stack = key;
          topCrownsEl.innerHTML = powerIds.length ? buildShellPowerStackMarkup(powerIds, pendingPowerId) : "";
        }
        topCrownsEl.hidden = !powerIds.length;
      } else {
        const crowns = getLocalCrownSnapshot();
        if (topCrownsEl.dataset.crowns === crowns.summary) return;
        topCrownsEl.dataset.crowns = crowns.summary;
        delete topCrownsEl.dataset.stack;
        topCrownsEl.classList.remove("is-power-stack");
        topCrownsEl.removeAttribute("tabindex");
        topCrownsEl.dataset.tooltipEnabled = "0";
        topCrownsEl.setAttribute("aria-label", "Collected crowns");
        topCrownsEl.innerHTML = crowns.summary
          ? `<button class="crown-link" type="button" aria-label="View collected crowns">${getCrownBadgesHtml(crowns)}</button>` : "";
        topCrownsEl.hidden = !crowns.summary;
      }
    }
  }

  window.appShellRefreshTopBar = refreshTopBar;

  function updateHomeButton() {
    if (!homeBtn) return;
    const isHome = app.view === "home";
    homeBtn.classList.toggle("is-home-glyph", !isHome);
    homeBtn.setAttribute("aria-label", isHome ? "Home" : "Return home");
    homeBtn.setAttribute("title", isHome ? "52!" : "Home");
    homeBtn.hidden = isHome;
    homeBtn.innerHTML = Pips.icon("home");
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function waitForFrame() {
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  function activateView(view) {
    if (view !== app.view) PipsFX.endVictory();
    if (app.view === "play" && view !== "play") {
      window.tutorialController?.suspend?.();
      window.hideCheatTooltip?.(true);
    }
    views.forEach((el, key) => {
      el.classList.toggle("active", key === view);
      el.setAttribute("aria-hidden", key === view ? "false" : "true");
    });
    document.body.dataset.appView = view;
    app.view = view;
    document.getElementById("menu-exit-btn")?.toggleAttribute("hidden", view !== "play");
    updateHomeButton();
    refreshTopBar();
  }

  function navigate(view, options = {}, { replace = false } = {}) {
    const cleanView = VIEW_TITLES[view] ? view : "home";
    const url = buildUrl(cleanView, options);
    if (replace) {
      history.replaceState({ view: cleanView, options }, "", url);
    } else {
      history.pushState({ view: cleanView, options }, "", url);
    }
    renderRoute(cleanView, options);
  }

  window.appShellNavigate = navigate;

  function routeFromLocation() {
    const params = new URLSearchParams(window.location.search);
    const view = params.get("view") || (params.has("date") ? "daily" : "home");
    const options = Object.fromEntries(params.entries());
    delete options.view;
    return { view: VIEW_TITLES[view] ? view : "home", options };
  }

  async function renderViewContents(view, options = {}) {
    if (view === "home") renderHome();
    if (view === "setup") renderSetup(options);
    if (view === "play") await renderPlay(options);
    if (view === "daily") renderDaily(options);
  }

  async function revealRoute(routeToken, waitForPaint) {
    if (waitForPaint) await waitForFrame();
    // A newer route may inherit a fade from an interrupted navigation.
    if (routeToken === app.routeToken) appViewsEl?.classList.remove("is-fading-out");
  }

  async function renderRoute(view, options = {}) {
    const routeToken = app.routeToken + 1;
    app.routeToken = routeToken;
    const overlayRoutes = new Set(["shop", "profile", "settings", "deck", "help"]);
    const targetView = overlayRoutes.has(view) ? "home" : view;
    const shouldTransition = app.routeReady && app.view !== targetView && !!appViewsEl;
    window.dismissGameLoadError?.();
    try {
      if (shouldTransition) {
        appViewsEl.classList.add("is-fading-out");
        await wait(70);
        if (routeToken !== app.routeToken) return;
      }

      if (overlayRoutes.has(view)) {
        await renderViewContents("home", options);
        if (routeToken !== app.routeToken) return;
        activateView("home");
        if (view === "deck") openOverlay("profile", { tab: "deck" }, { useHistory: false });
        else openOverlay(view, options, { useHistory: false });
        app.routeReady = true;
        await revealRoute(routeToken, shouldTransition);
        return;
      }
      closeOverlay(false, { useHistory: false });
      await renderViewContents(view, options);
      if (routeToken !== app.routeToken) return;
      activateView(view);
      if (view === "collection") renderCollection(options);
      app.routeReady = true;
      await revealRoute(routeToken, shouldTransition);
    } catch (error) {
      if (routeToken !== app.routeToken) return;
      console.error("52! route failed", view, error);
      window.showGameLoadError?.(error);
    } finally {
      // Failed fetches/renderers must never strand the whole screen at opacity 0.
      if (routeToken === app.routeToken) appViewsEl?.classList.remove("is-fading-out");
    }
  }

  function nextDeckGoal() {
    // Open the next colour before recommending harder levels of familiar decks.
    for (let level = 1; level <= 4; level++) {
      for (const deck of ["blue", "green", "yellow", "orange"]) {
        if (isDeckLevelUnlocked(deck, level) && !hasVerifiedDeckLevelClear(deck, level)) {
          const name = getSetupDeckMeta(deck).name;
          return {deck, level, label:level === 1 ? `Take on the ${name} deck!` : `Beat ${name} level ${level}!`};
        }
      }
    }
    return {deck:"black", level:1, label:hasVerifiedDeckLevelClear("black", 1) ? "Clear Black again!" : "Take on the Black deck!"};
  }

  function todayGoal(date) {
    if (!isDailyUnlocked()) return null;
    const normal = getLocalDailyAttempt(date, "normal");
    const variant = normal?.completed ? "hard" : "normal";
    if (variant === "hard" && !isDailyHardUnlocked(date, getOrCreateDailyPlayerId())) return null;
    const attempt = variant === "normal" ? normal : getLocalDailyAttempt(date, variant);
    if (attempt?.completed || (attempt && !findDailyCheckpoint(attempt))) return null;
    const label = variant === "normal" ? "the Daily" : "the Hard Daily";
    return {date, variant, resume:!!attempt, label:`${attempt ? "Resume" : "Beat"} ${label}!`};
  }

  function refreshHomeGoal() {
    const date = getTodayKey();
    const daily = todayGoal(date);
    const next = nextDeckGoal();
    const freshDeck = next.level === 1 && next.deck !== "blue" && !loadProfileStats()[next.deck + "RunsStarted"];
    const goal = daily && (daily.resume || !freshDeck) ? daily : next;
    const button = document.querySelector(".home-intro");
    button.dataset.date = date;
    button.innerHTML = `<span>${escapeHtml(goal.label)}</span>${Pips.icon("right")}`;
    button.onclick = () => {
      if (goal.variant) {
        navigate("daily", {date:getTodayKey(), variant:goal.variant});
      } else {
        navigate("setup", {deck:goal.deck, level:goal.level});
      }
    };

    const dailyBtn = document.getElementById("home-daily-btn");
    const dailyLocked = !isDailyUnlocked();
    if (dailyBtn.getAttribute("aria-disabled") !== String(dailyLocked)) {
      dailyBtn.disabled = dailyLocked;
      dailyBtn.setAttribute("aria-disabled", dailyLocked ? "true" : "false");
      dailyBtn.querySelector(".tile-title").textContent = APP_STRINGS.home.daily;
      if (dailyLocked) {
        const hint = document.createElement("small");
        hint.className = "daily-unlock-hint";
        hint.textContent = "Play once to unlock";
        dailyBtn.querySelector(".tile-title").appendChild(hint);
      }
    }
  }

  function renderHome() {
    const hero = document.querySelector(".home-hand");
    hero.innerHTML = `
      <div class="hero-front">${Pips.face("A", "♥", true)}</div>
      <div class="hero-back">${PipsBack.render(getSelectedCardBackCosmetic())}</div>
      ${Pips.icon("sparkle", "sun") + Pips.icon("sparkle", "glint") + Pips.icon("sparkle", "shine")}`;
    refreshHomeGoal();
    syncCollectionButton(makeAlbum());
  }

  function getSetupDeckMeta(deck) {
    const normalized = normalizeDeckKey(deck);
    const meta = {
      blue: {
        name: "Blue",
        short: "B",
        description: "Nudge cards up or down.",
      },
      green: {
        name: "Green",
        short: "G",
        description: "Spend Energy to nudge.",
      },
      yellow: {
        name: "Yellow",
        short: "Y",
        description: "Watch out for Jokers.",
      },
      orange: {
        name: "Orange",
        short: "O",
        description: "Spend Energy to nudge.",
      },
      black: {
        name: "Black",
        short: "K",
        description: "Just you and the cards.",
      },
    };
    return meta[normalized] || meta.blue;
  }

  function getSetupDeckUnlockText(deck) {
    const normalized = normalizeDeckKey(deck);
    if (normalized === "green") return "Clear Blue 1 to unlock this deck.";
    if (normalized === "yellow") return "Clear Green 1 to unlock this deck.";
    if (normalized === "orange") return "Clear Yellow 1 to unlock this deck.";
    if (normalized === "black") return "Clear every level to unlock this deck.";
    return "";
  }

  function getSetupLevelDescription(deck, level) {
    const normalized = normalizeDeckKey(deck);
    const safeLevel = normalizeLevelNumber(level);
    const energy = safeLevel >= 4 ? 5 : safeLevel >= 3 ? 6 : safeLevel === 2 ? 8 : 10;
    const cheatEvery = (normalized === "blue" || normalized === "orange")
      ? safeLevel >= 4 ? 5 : safeLevel >= 2 ? 4 : 3
      : 3;
    const cheatChoices = (normalized === "blue" || normalized === "orange") && safeLevel >= 3 ? 2 : 3;
    if (normalized === "black") return "No Powers, Cheats, Nudges, Energy, or Jokers.";
    if (normalized === "blue") {
      return `Pick 1 of ${cheatChoices} Cheats every ${cheatEvery} correct guesses.`;
    }
    if (normalized === "green") {
      return `Start with ${energy} Energy.`;
    }
    if (normalized === "yellow") return `${safeLevel} Joker${safeLevel === 1 ? "" : "s"} after the first four cards.`;
    if (normalized === "orange") return `${energy} Energy, ${safeLevel} Joker${safeLevel === 1 ? "" : "s"}. Pick 1 of ${cheatChoices} Cheats every ${cheatEvery} correct guesses.`;
    return "";
  }

  function getSetupSelectionTitle(deck, level) {
    const meta = getSetupDeckMeta(deck);
    const safeLevel = normalizeDeckKey(deck) === "black" ? 1 : normalizeLevelNumber(level);
    return normalizeDeckKey(deck) === "black" ? "Black" : `${meta.name} ${safeLevel}`;
  }

  function getSetupSelectionSummary(deck, level) {
    const normalized = normalizeDeckKey(deck);
    const safeLevel = normalized === "black" ? 1 : normalizeLevelNumber(level);
    if (!isDeckUnlocked(normalized)) return getSetupDeckUnlockText(normalized);
    const meta = getSetupDeckMeta(normalized);
    return `${meta.description} ${getSetupLevelDescription(normalized, safeLevel)}`;
  }

  function getSetupBestScore(deck, level) {
    if (typeof loadBestScore !== "function") return 0;
    return Math.max(0, Math.min(52, Number(loadBestScore(deck, level)) || 0));
  }

  function unlockSetupForDebug() {
    if (typeof saveUnlockAll === "function") saveUnlockAll(true);
    if (typeof saveUnlockDecks === "function") saveUnlockDecks(true);
    renderHome();
    if (app.view === "setup") renderSetup();
  }

  function resetSetupProgressForDebug() {
    const keys = [
      typeof UNLOCK_ALL_KEY === "string" ? UNLOCK_ALL_KEY : "hl_prototype_unlock_all",
      typeof UNLOCK_DECKS_KEY === "string" ? UNLOCK_DECKS_KEY : "hl_prototype_unlock_decks",
      typeof DECK_LEVEL_CLEARS_KEY === "string" ? DECK_LEVEL_CLEARS_KEY : "hl_prototype_deck_level_clears",
      typeof DECK_WINS_KEY === "string" ? DECK_WINS_KEY : "hl_prototype_deck_wins",
      typeof DAILY_LOCAL_KEY === "string" ? DAILY_LOCAL_KEY : "hl_prototype_daily_attempts_local",
    ];
    keys.forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem(typeof RED_DECK_DEBUG_UNLOCK_KEY === "string" ? RED_DECK_DEBUG_UNLOCK_KEY : "hl_prototype_red_deck_debug_unlock");
    saveSelectedDeck("blue");
    saveSelectedLevel(1);
    app.selectedDeck = "blue";
    app.selectedLevel = 1;
    app.dailyPage = 0;
    renderHome();
    if (app.view === "setup") renderSetup();
    if (app.view === "daily") renderDaily({ date: app.dailyDate || getTodayKey(), variant: app.dailyVariant });
  }

  function renderSetup(options = {}) {
    const host = document.getElementById("setup-body");
    if (!host) return;
    const decks = ["blue", "green", "yellow", "orange", "black"];
    app.selectedDeck = normalizeDeckKey(options.deck || app.selectedDeck || loadSelectedDeck());
    if (!isDeckUnlocked(app.selectedDeck)) app.selectedDeck = "blue";
    app.selectedLevel = normalizeLevelNumber(options.level || app.selectedLevel || loadSelectedLevel());
    if (app.selectedDeck === "black") app.selectedLevel = 1;
    if (!isDeckLevelUnlocked(app.selectedDeck, app.selectedLevel)) app.selectedLevel = 1;
    const selectedDeckUnlocked = isDeckUnlocked(app.selectedDeck);
    const maxLevel = app.selectedDeck === "black" ? 1 : 4;
    const selectedLevel = app.selectedDeck === "black" ? 1 : app.selectedLevel;
    const selectedTitle = getSetupSelectionTitle(app.selectedDeck, selectedLevel);
    const selectedSummary = getSetupSelectionSummary(app.selectedDeck, selectedLevel);
    const selectedBest = getSetupBestScore(app.selectedDeck, selectedLevel);

    host.innerHTML = `
      <div class="setup-layout">
        <h1>Choose a deck</h1>
        <div class="setup-deck-picker" aria-label="Choose deck"></div>
        <div class="setup-level-picker" ${maxLevel === 1 ? "hidden" : ""}>
          <h2>Level</h2>
          <div class="setup-level-cards" id="setup-level-grid" aria-label="Choose level"></div>
        </div>
        <div class="setup-info" aria-live="polite">
          <div><strong>${selectedTitle}</strong><span>Best  ${selectedBest} / 52</span></div>
          <p class="setup-selection-summary">${selectedSummary}</p>
        </div>
        <button class="primary-btn setup-play-btn" id="setup-start-btn" type="button" ${selectedDeckUnlocked ? "" : "disabled"}>${Pips.icon("play")}Play</button>
      </div>
    `;

    function showUnlockHint(text) {
      const summary = host.querySelector(".setup-selection-summary");
      summary.textContent = text;
      PipsFX.burst(summary, "ping", "gold");
      setTimeout(() => {
        if (summary.textContent === text) summary.textContent = selectedSummary;
      }, 2800);
    }

    function renderDeckCard(deck, hostEl) {
      const meta = getSetupDeckMeta(deck);
      const unlocked = isDeckUnlocked(deck);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "setup-card setup-deck-card";
      button.dataset.deck = deck;
      button.dataset.deckColor = deck;
      button.innerHTML = `<span class="setup-card-mark">
        <svg aria-hidden="true" viewBox="0 0 160 224">${Pips.eyes(80, 112, 1.65, !unlocked)}</svg>
        ${unlocked ? "" : Pips.icon("lock")}
      </span>${meta.name}`;
      button.setAttribute("aria-pressed", String(app.selectedDeck === deck));
      button.setAttribute("aria-label", `${meta.name} deck${unlocked ? "" : ` locked. ${getSetupDeckUnlockText(deck)}`}`);
      button.classList.toggle("active", app.selectedDeck === deck);
      button.classList.toggle("locked", !unlocked);
      button.addEventListener("click", () => {
        if (!unlocked) return showUnlockHint(getSetupDeckUnlockText(deck));
        handleSetupCardTap(`deck:${deck}`, () => {
          app.selectedDeck = deck;
          app.selectedLevel = deck === "black" ? 1 : Math.min(app.selectedLevel || 1, 4);
          if (!isDeckLevelUnlocked(app.selectedDeck, app.selectedLevel)) app.selectedLevel = 1;
          renderSetup();
        });
      });
      hostEl.appendChild(button);
    }

    const row = host.querySelector(".setup-deck-picker");
    decks.forEach(deck => renderDeckCard(deck, row));

    const levelGrid = document.getElementById("setup-level-grid");
    for (let level = 1; level <= 4; level += 1) {
      const unlocked = level <= maxLevel && isDeckLevelUnlocked(app.selectedDeck, level);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "setup-card setup-level-card";
      button.dataset.level = String(level);
      button.innerHTML = `${level}${unlocked ? "" : Pips.icon("lock")}`;
      button.setAttribute("aria-pressed", String(selectedLevel === level));
      button.classList.toggle("active", app.selectedLevel === level);
      button.classList.toggle("locked", !unlocked);
      button.setAttribute("aria-label", unlocked
        ? `Level ${level}. ${getSetupLevelDescription(app.selectedDeck, level)}`
        : `Level ${level} locked`);
      button.addEventListener("click", () => {
        if (!unlocked) return showUnlockHint(`Clear ${getSetupSelectionTitle(app.selectedDeck, level - 1)} to unlock level ${level}.`);
        handleSetupCardTap(`level:${level}`, () => {
          app.selectedLevel = level;
          renderSetup();
        });
      });
      levelGrid.appendChild(button);
    }

    document.getElementById("setup-start-btn")?.addEventListener("click", startSelectedRun);
  }

  function ensureStylesheet(id, href) {
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-dynamic-src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === "true") resolve();
        else if (existing.dataset.failed === "true") reject(new Error(`Script failed: ${src}`));
        else {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener("error", () => reject(new Error(`Script failed: ${src}`)), { once: true });
        }
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.dataset.dynamicSrc = src;
      const timeout = setTimeout(() => {
        script.dataset.failed = "true";
        reject(new Error(`Script timed out: ${src}`));
      }, 20000);
      script.onload = () => {
        clearTimeout(timeout);
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timeout);
        script.dataset.failed = "true";
        reject(new Error(`Script failed: ${src}`));
      };
      document.body.appendChild(script);
    });
  }

  async function loadGame() {
    if (app.gameLoaded) return;
    if (app.gameLoading) return app.gameLoading;
    app.gameLoading = (async () => {
      ensureStylesheet("game-stylesheet", `styles.css?v=${ASSET_VERSION}`);
      const host = document.getElementById("app-play-host");
      if (!host) throw new Error("Game container is missing");
      host.innerHTML = '<div class="app-loading">Loading...</div>';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      let html;
      try {
        const response = await fetch(`game.html?v=${ASSET_VERSION}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(`Game document returned ${response.status}`);
        html = await response.text();
      } finally {
        clearTimeout(timeout);
      }
      const doc = new DOMParser().parseFromString(html, "text/html");
      const orientation = doc.getElementById("orientation-overlay");
      const shell = doc.getElementById("game-shell");
      if (!shell) throw new Error("Game document is incomplete");
      host.innerHTML = `${orientation ? orientation.outerHTML : ""}${shell ? shell.outerHTML : ""}`;
      for (const src of GAME_SCRIPT_SOURCES) {
        await loadScriptOnce(src);
      }
      if (typeof window.appStartDailyRun !== "function" || typeof window.appPrepareStandardRun !== "function") {
        throw new Error("Game scripts did not finish loading");
      }
      app.gameLoaded = true;
    })();
    return app.gameLoading;
  }

  async function renderPlay(options = {}) {
    await loadGame();
    const deck = normalizeDeckKey(options.deck || loadSelectedDeck());
    const level = normalizeLevelNumber(options.level || loadSelectedLevel());
    const date = String(options.date || "").trim();
    const variant = typeof normalizeDailyVariant === "function" ? normalizeDailyVariant(options.variant) : "normal";

    if (date && typeof window.appStartDailyRun === "function") {
      window.appStartDailyRun(date, variant);
      return;
    }

    if (options.deck && typeof window.appPrepareStandardRun === "function") {
      window.appPrepareStandardRun(deck, level);
      // The game fragment persists between visits. A new run from Setup
      // must not reuse the seed left in its hidden preview input.
      if (app.view === "setup") startRun(true);
    }
  }

  function formatDateLabel(dateKey) {
    if (typeof formatDailyDateLabel === "function") return formatDailyDateLabel(dateKey);
    return dateKey;
  }

  function rankEntries(entries) {
    const ranked = Array.isArray(entries) ? [...entries] : [];
    ranked.sort(typeof compareDailyEntries === "function" ? compareDailyEntries : (a, b) => (b.score || 0) - (a.score || 0));
    let previousScore = null;
    let rank = 0;
    ranked.forEach((entry, index) => {
      if (entry.score !== previousScore) {
        rank = index + 1;
        previousScore = entry.score;
      }
      entry.dailyDisplayRank = rank;
    });
    return ranked;
  }

  function parseDailyDateKey(dateKey) {
    const parsed = new Date(`${String(dateKey || getTodayKey()).trim()}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
    return new Date(`${getTodayKey()}T00:00:00Z`);
  }

  function dateToDailyKey(date) {
    return typeof getCurrentDailyDateKey === "function"
      ? getCurrentDailyDateKey(date)
      : date.toISOString().slice(0, 10);
  }

  function getDailyMonthLabel(dateKey) {
    const date = parseDailyDateKey(dateKey);
    return `${DAILY_MONTH_LABELS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  }

  function shiftDailyMonth(dateKey, delta) {
    const source = parseDailyDateKey(dateKey);
    const target = new Date(Date.UTC(source.getUTCFullYear(), source.getUTCMonth() + delta, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(source.getUTCDate(), lastDay));
    return dateToDailyKey(target);
  }

  function isNavigableDailyDate(dateKey) {
    return typeof canNavigateToDate === "function" ? canNavigateToDate(dateKey) : dateKey <= getTodayKey();
  }

  function getCompletedDailyAttempt(dateKey, variant) {
    if (typeof getLocalDailyAttempt !== "function") return null;
    const attempt = getLocalDailyAttempt(dateKey, variant);
    return attempt?.completed ? attempt : null;
  }

  function getDailyCardsCleared(attempt) {
    return Math.max(0, Math.min(52, Math.floor(Number(attempt?.cardsCleared ?? attempt?.score) || 0)));
  }

  function getDailyGradeClass(attempt) {
    const cards = getDailyCardsCleared(attempt);
    if (cards >= 52) return "grade-gold";
    if (cards >= 39) return "grade-silver";
    if (cards >= 27) return "grade-bronze";
    return "grade-white";
  }

  function countDailyStreak(variant, anchorDateKey) {
    let cursor = anchorDateKey;
    if (!getCompletedDailyAttempt(cursor, variant) && typeof decrementDateKey === "function") {
      cursor = decrementDateKey(cursor);
    }
    let count = 0;
    while (count < 730 && isNavigableDailyDate(cursor) && getCompletedDailyAttempt(cursor, variant)) {
      count += 1;
      if (typeof decrementDateKey !== "function") break;
      cursor = decrementDateKey(cursor);
    }
    return count;
  }

  function getDailyCalendarDateKeys(dateKey) {
    const activeDate = parseDailyDateKey(dateKey);
    const monthStart = new Date(Date.UTC(activeDate.getUTCFullYear(), activeDate.getUTCMonth(), 1));
    const startOffset = (monthStart.getUTCDay() + 6) % 7;
    const gridStart = new Date(monthStart);
    gridStart.setUTCDate(monthStart.getUTCDate() - startOffset);

    const days = new Date(Date.UTC(activeDate.getUTCFullYear(), activeDate.getUTCMonth() + 1, 0)).getUTCDate();
    return Array.from({ length: Math.ceil((startOffset + days) / 7) * 7 }, (_, index) => {
      const cellDate = new Date(gridStart);
      cellDate.setUTCDate(gridStart.getUTCDate() + index);
      return dateToDailyKey(cellDate);
    });
  }

  function buildDebugDailyAttempt(dateKey, cardsCleared, variant) {
    const normalizedCards = Math.max(1, Math.min(52, Math.floor(Number(cardsCleared) || 1)));
    const scoreBreakdown = typeof buildDailyScoreBreakdown === "function"
      ? buildDailyScoreBreakdown({ cardsCleared: normalizedCards })
      : { cardScore: normalizedCards * 100, totalScore: normalizedCards * 100 };
    return {
      dateKey,
      variant,
      seed: `DEV|CALENDAR|${variant}|${dateKey}`,
      playerName: "Calendar Test",
      playerId: typeof getOrCreateDailyPlayerId === "function" ? getOrCreateDailyPlayerId() : "calendar-test",
      score: scoreBreakdown.totalScore || scoreBreakdown.cardScore || normalizedCards * 100,
      cardsCleared: normalizedCards,
      cardScore: scoreBreakdown.cardScore || normalizedCards * 100,
      bonusScore: scoreBreakdown.bonusScore || 0,
      completed: true,
      createdAt: `${dateKey}T12:00:00.000Z`,
      source: "local",
    };
  }

  function seedDailyCalendarDebugData() {
    if (app.view !== "daily" || typeof saveLocalDailyAttempt !== "function") return false;
    if (typeof saveProfileStats === "function" && typeof loadProfileStats === "function") {
      const stats = loadProfileStats();
      saveProfileStats({ ...stats, runsStarted: Math.max(1, Number(stats.runsStarted || 0)) });
    }

    let targetDate = app.dailyDate;
    let visibleKeys = getDailyCalendarDateKeys(targetDate).filter(isNavigableDailyDate);
    const previousMonth = shiftDailyMonth(targetDate, -1);
    if (visibleKeys.length < 28 && isNavigableDailyDate(previousMonth)) {
      targetDate = previousMonth;
      app.dailyDate = targetDate;
      visibleKeys = getDailyCalendarDateKeys(targetDate).filter(isNavigableDailyDate);
    }
    const gradePattern = [12, 30, 43, 52, 25, 38, 51, 52];
    visibleKeys.forEach((dateKey, index) => {
      saveLocalDailyAttempt(buildDebugDailyAttempt(dateKey, gradePattern[index % gradePattern.length], "normal"));
      saveLocalDailyAttempt(buildDebugDailyAttempt(dateKey, gradePattern[(index + 2) % gradePattern.length], "hard"));
    });

    renderDaily({ date: targetDate, variant: app.dailyVariant });
    return true;
  }

  function buildDailyCalendar(dateKey, variant) {
    const activeDate = parseDailyDateKey(dateKey);
    const today = getTodayKey();

    return getDailyCalendarDateKeys(dateKey).map((cellKey) => {
      const cellDate = parseDailyDateKey(cellKey);
      const inMonth = cellDate.getUTCMonth() === activeDate.getUTCMonth();
      const canSelect = isNavigableDailyDate(cellKey);
      const attempt = getCompletedDailyAttempt(cellKey, variant);
      const complete = !!attempt;
      const prevComplete = complete && typeof decrementDateKey === "function" && !!getCompletedDailyAttempt(decrementDateKey(cellKey), variant);
      const nextComplete = complete && typeof incrementDateKey === "function" && !!getCompletedDailyAttempt(incrementDateKey(cellKey), variant);
      const classes = [
        "daily-day",
        inMonth ? "" : "outside-month",
        cellKey === dateKey ? "selected" : "",
        complete ? "complete" : "",
        complete ? getDailyGradeClass(attempt) : "",
        prevComplete ? "linked-prev" : "",
        nextComplete ? "linked-next" : "",
      ].filter(Boolean).join(" ");
      return `
        <button
          class="${classes}"
          type="button"
          data-date="${cellKey}"
          ${canSelect ? "" : "disabled"}
          aria-label="${formatDateLabel(cellKey)}${complete ? `, ${getDailyCardsCleared(attempt)} cards` : ""}"
          ${cellKey > today ? "aria-disabled=\"true\"" : ""}
        >
          <span class="daily-day-number">${cellDate.getUTCDate()}</span>
          ${complete ? '<span class="daily-day-dot" aria-hidden="true"></span>' : ""}
        </button>
      `;
    }).join("");
  }

  function isDailyHardUnlocked(dateKey, playerId) {
    const normalAttempt = getCompletedDailyAttempt(dateKey, "normal");
    return !!normalAttempt && (!normalAttempt.playerId || normalAttempt.playerId === playerId);
  }

  function renderDailyVariantTabs(hardUnlocked) {
    const host = document.getElementById("daily-variant-tabs");
    if (!host) return;
    host.innerHTML = `
      <button class="segment-btn ${app.dailyVariant === "normal" ? "active" : ""}" data-daily-variant="normal" type="button">Normal</button>
      <button class="segment-btn ${app.dailyVariant === "hard" ? "active" : ""}" data-daily-variant="hard" type="button" ${hardUnlocked ? "" : "disabled"}>Hard${hardUnlocked ? "" : Pips.icon("lock")}</button>
    `;
    host.querySelectorAll("[data-daily-variant]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.disabled) return;
        app.dailyVariant = button.dataset.dailyVariant;
        app.dailyPage = 0;
        navigate("daily", { date: app.dailyDate, variant: app.dailyVariant }, { replace: true });
      });
    });
  }

  function getDailyBoardPageSize() {
    const card = document.querySelector(".daily-board-card");
    const height = card?.getBoundingClientRect().height || 0;
    if (height < 180) return 3;
    if (height < 212) return 4;
    return DAILY_BOARD_PAGE_SIZE;
  }

  function hideDailyPopover() {
    const popover = document.getElementById("daily-entry-popover");
    if (!popover) return;
    popover.classList.add("hidden");
    popover.setAttribute("aria-hidden", "true");
    popover.innerHTML = "";
  }

  function formatDailyStatNumber(value, maxValue) {
    const num = Math.max(0, Math.floor(Number(value) || 0));
    return String(Math.min(maxValue, num));
  }

  function showDailyPopover(entry, anchorEl, point) {
    const popover = document.getElementById("daily-entry-popover");
    if (!popover || !entry || !anchorEl) return;
    const cardsCleared = formatDailyStatNumber(entry.cardsCleared ?? entry.score, 52);
    const cardScore = formatDailyStatNumber(entry.cardScore ?? ((entry.cardsCleared || 0) * 100), 9999);
    const totalScore = formatDailyStatNumber(entry.score, 9999);
    const remainingCheats = formatDailyStatNumber(entry.remainingCheats, 999);
    const remainingNudges = formatDailyStatNumber(entry.remainingNudges, 999);
    const powerCount = formatDailyStatNumber(entry.powerCount, 999);
    const tearCount = formatDailyStatNumber(entry.tearCount, 999);
    const cheatBonus = formatDailyStatNumber(entry.cheatBonus, 999);
    const nudgeBonus = formatDailyStatNumber(entry.nudgeBonus, 999);
    const powerBonus = formatDailyStatNumber(entry.powerBonus, 999);
    const tearPenalty = formatDailyStatNumber(entry.tearPenalty, 999);
    const bonusScore = Math.max(0, Math.floor(Number(entry.bonusScore) || 0));

    popover.innerHTML = `
      <div class="daily-popover-name">${escapeHtml(entry.playerName || "Unknown")}</div>
      <div class="daily-popover-section">
        <div class="daily-popover-title">Daily Score</div>
        <div class="daily-score-breakdown-row"><span>Cards cleared</span><strong>${cardsCleared} = ${cardScore}</strong></div>
        <div class="daily-score-breakdown-row"><span>Cheats left</span><strong>${remainingCheats} = +${cheatBonus}</strong></div>
        <div class="daily-score-breakdown-row"><span>Nudges left</span><strong>${remainingNudges} = +${nudgeBonus}</strong></div>
        <div class="daily-score-breakdown-row"><span>Powers in play</span><strong>${powerCount} = +${powerBonus}</strong></div>
        <div class="daily-score-breakdown-row"><span>Tears</span><strong>${tearCount} = -${tearPenalty}</strong></div>
        <div class="daily-score-breakdown-row daily-score-breakdown-total"><span>Bonus</span><strong>${bonusScore}</strong></div>
        <div class="daily-score-breakdown-row daily-score-breakdown-total"><span>Total</span><strong>${totalScore}</strong></div>
      </div>
    `;
    popover.classList.remove("hidden");
    popover.setAttribute("aria-hidden", "false");

    const popoverRect = popover.getBoundingClientRect();
    const margin = 8;
    const anchorRect = anchorEl.getBoundingClientRect();
    const anchorX = point && Number.isFinite(point.x) ? point.x : anchorRect.left + (anchorRect.width / 2);
    const anchorY = point && Number.isFinite(point.y) ? point.y : anchorRect.top;
    const preferredLeft = anchorX - (popoverRect.width / 2);
    const left = Math.max(margin, Math.min(window.innerWidth - popoverRect.width - margin, preferredLeft));
    const preferredTop = anchorY - popoverRect.height - margin;
    const fallbackTop = anchorY + margin;
    const top = preferredTop >= margin
      ? preferredTop
      : Math.max(margin, Math.min(window.innerHeight - popoverRect.height - margin, fallbackTop));
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function attachDailyRowHoldHandlers(button, entry, enabled) {
    if (!enabled) return;
    let holdTimer = null;
    let pointerHoldActive = false;
    button.setAttribute("draggable", "false");
    button.dataset.dailyHoldable = "true";

    const clearHold = () => {
      if (holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      hideDailyPopover();
    };
    const beginHold = (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      clearHold();
      if (event.pointerType === "mouse" || event.type === "mousedown") {
        showDailyPopover(entry, button, { x: event.clientX, y: event.clientY });
        return;
      }
      holdTimer = window.setTimeout(() => {
        showDailyPopover(entry, button, { x: event.clientX, y: event.clientY });
      }, 300);
    };
    button.addEventListener("pointerdown", (event) => {
      pointerHoldActive = true;
      beginHold(event);
    });
    button.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
    button.addEventListener("mousedown", (event) => {
      if (pointerHoldActive) return;
      beginHold(event);
    });
    const clearPointerHold = () => {
      clearHold();
      window.setTimeout(() => { pointerHoldActive = false; }, 0);
    };
    button.addEventListener("pointerup", clearPointerHold);
    button.addEventListener("pointercancel", clearPointerHold);
    button.addEventListener("pointerleave", clearPointerHold);
    button.addEventListener("mouseup", () => {
      if (pointerHoldActive) return;
      clearHold();
    });
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  function renderDailyBoardRows(entries, showScores) {
    const list = document.getElementById("daily-board-list");
    const label = document.getElementById("daily-page-label");
    const pageSize = getDailyBoardPageSize();
    const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
    app.dailyPage = Math.max(0, Math.min(app.dailyPage, pageCount - 1));
    const rows = entries.slice(app.dailyPage * pageSize, app.dailyPage * pageSize + pageSize);
    hideDailyPopover();
    if (list) {
      list.innerHTML = rows.length ? "" : '<div class="app-loading">Empty</div>';
      rows.forEach((entry) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "board-row";
        const scoreText = showScores ? formatDailyStatNumber(entry.cardsCleared ?? entry.score, 52) : "??";
        const name = entry.playerName || "Unknown";
        button.innerHTML = `<span>${escapeHtml(String(entry.dailyDisplayRank || "-"))}</span><span>${escapeHtml(name)}</span><span>${scoreText}</span>`;
        button.setAttribute("aria-label", showScores ? `${name}, hold for score breakdown` : name);
        attachDailyRowHoldHandlers(button, entry, showScores);
        list.appendChild(button);
      });
    }
    if (label) {
      label.textContent = `${app.dailyPage + 1} / ${pageCount}`;
      label.closest(".pager-row").hidden = pageCount < 2;
    }
    const prev = document.getElementById("daily-page-prev");
    const next = document.getElementById("daily-page-next");
    if (prev) {
      prev.disabled = app.dailyPage <= 0;
      prev.onclick = () => {
        app.dailyPage = Math.max(0, app.dailyPage - 1);
        renderDaily({ date: app.dailyDate, variant: app.dailyVariant });
      };
    }
    if (next) {
      next.disabled = app.dailyPage >= pageCount - 1;
      next.onclick = () => {
        app.dailyPage = Math.min(pageCount - 1, app.dailyPage + 1);
        renderDaily({ date: app.dailyDate, variant: app.dailyVariant });
      };
    }
  }

  function formatDailyShareDateLabel(dateKey) {
    if (!dateKey) return "-";
    const date = new Date(`${dateKey}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return dateKey;
    return date.toLocaleDateString(undefined, {
      weekday: "short", year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
    });
  }

  function buildDailyShareUrl(dateKey, variant) {
    const url = new URL("https://onelifeleft.com/52/daily.html");
    url.searchParams.set("date", dateKey);
    if (variant === "hard") url.searchParams.set("variant", "hard");
    return url.toString();
  }

  function getDailyShareSuitRows(entry) {
    const counts = entry?.suitCounts && typeof entry.suitCounts === "object" ? entry.suitCounts : null;
    if (!counts) return "";
    return ["♠", "♥", "♦", "♣"].map((suit) => {
      const count = Math.max(0, Math.min(13, Math.floor(Number(counts[suit]) || 0)));
      return `${suit} ${String(count).padStart(2, " ")}  ${"■".repeat(count)}`;
    }).join("\n");
  }

  function buildDailyShareText(entry, dateKey, variant) {
    const cards = Math.max(0, Number(entry?.cardsCleared ?? entry?.score ?? 0));
    const isToday = dateKey === getTodayKey();
    const dateText = isToday ? "today's 52! Daily" : `the 52! Daily for ${formatDailyShareDateLabel(dateKey)}`;
    const suitRows = getDailyShareSuitRows(entry);
    const shareUrl = buildDailyShareUrl(dateKey, variant);
    if (!suitRows) return `I scored ${cards}/52 on ${dateText}.\n\nYou've one chance to tackle the same deck:\n${shareUrl}`;
    return `I scored ${cards}/52 on ${dateText}.\n\n${suitRows}\n\nYou've one chance to tackle the same deck:\n${shareUrl}`;
  }

  async function shareDailyEntry(entry, dateKey, variant, statusEl) {
    if (!entry) return;
    const text = buildDailyShareText(entry, dateKey, variant);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "52! Daily", text });
        if (statusEl) statusEl.textContent = "Daily score shared.";
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") {
        if (statusEl) statusEl.textContent = "Share cancelled.";
        return;
      }
    }
    const payload = text.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        if (statusEl) statusEl.textContent = "Daily score copied to clipboard.";
        return;
      }
    } catch {
      // Fall through to an inline status message.
    }
    if (statusEl) statusEl.textContent = payload;
  }

  function renderDaily(options = {}) {
    app.dailyDate = String(options.date || app.dailyDate || getTodayKey()).trim();
    app.dailyVariant = typeof normalizeDailyVariant === "function" ? normalizeDailyVariant(options.variant || app.dailyVariant) : "normal";
    const host = document.getElementById("daily-body");
    if (!host) return;
    const today = getTodayKey();
    if (!isNavigableDailyDate(app.dailyDate)) app.dailyDate = today;
    const currentPlayerId = getOrCreateDailyPlayerId();
    const hardUnlocked = isDailyHardUnlocked(app.dailyDate, currentPlayerId);
    if (app.dailyVariant === "hard" && !hardUnlocked) app.dailyVariant = "normal";
    const attempt = getCompletedDailyAttempt(app.dailyDate, app.dailyVariant);
    const complete = !!attempt;
    const unfinished = !complete && getLocalDailyAttempt(app.dailyDate, app.dailyVariant);
    const missingHand = unfinished && !findDailyCheckpoint(unfinished);
    const showScores = app.dailyDate !== today || complete;
    const unlocked = isDailyUnlocked();
    const canPlay = unlocked && !complete && !missingHand && app.dailyDate === today && (app.dailyVariant === "normal" || hardUnlocked);
    const playDisabledReason = !unlocked ? "Start a standard run to unlock Daily."
      : app.dailyDate !== today ? "Archived Daily. Select today to play."
        : missingHand ? "This Daily was started but its saved hand is unavailable."
        : complete ? "You've already played this Daily. Come back tomorrow for a new deck."
          : app.dailyVariant === "hard" && !hardUnlocked ? "Finish Normal first to unlock Hard." : "";
    const streak = countDailyStreak(app.dailyVariant, app.dailyDate);
    const previousMonth = shiftDailyMonth(app.dailyDate, -1);
    const nextMonth = shiftDailyMonth(app.dailyDate, 1);
    const variantLabel = typeof getDailyVariantConfig === "function"
      ? (getDailyVariantConfig(app.dailyVariant).label || (app.dailyVariant === "hard" ? "Hard" : "Normal"))
      : (app.dailyVariant === "hard" ? "Hard" : "Normal");
    const justCompletedToday = complete && app.dailyDate === today;
    host.classList.add("daily-layout");
    renderDailyVariantTabs(hardUnlocked);

    host.innerHTML = `
      <div class="fixed-card daily-calendar-card">
        <div class="daily-calendar-top">
          <button class="pager-btn daily-month-btn" id="daily-month-prev" type="button" aria-label="Previous month" ${isNavigableDailyDate(previousMonth) ? "" : "disabled"}>${Pips.icon("left")}</button>
          <div class="daily-month-copy">
            <strong>${getDailyMonthLabel(app.dailyDate)}</strong>
            <span><b>${streak}</b> streak</span>
          </div>
          <button class="pager-btn daily-month-btn" id="daily-month-next" type="button" aria-label="Next month" ${isNavigableDailyDate(nextMonth) ? "" : "disabled"}>${Pips.icon("right")}</button>
        </div>
        <div class="daily-calendar-board">
          <div class="daily-weekdays" aria-hidden="true">${DAILY_WEEKDAY_LABELS.map((day) => `<span>${day}</span>`).join("")}</div>
          <div class="daily-calendar-grid">${buildDailyCalendar(app.dailyDate, app.dailyVariant)}</div>
        </div>
      </div>
      <div class="daily-play-controls">
      <button class="primary-btn daily-play-btn" id="daily-play-btn" type="button" aria-describedby="daily-play-status" ${canPlay ? "" : "disabled"} ${justCompletedToday ? "hidden" : ""}>${Pips.icon("play")}${unfinished ? "Resume" : "Play Daily"}</button>
      <p id="daily-play-status" class="daily-play-status" ${playDisabledReason && !justCompletedToday ? "" : "hidden"}>${escapeHtml(playDisabledReason)}</p>
      ${justCompletedToday ? `
        <div class="daily-complete-note">
          <p><strong>${getDailyCardsCleared(attempt)} / 52</strong> · ${escapeHtml(variantLabel)} complete</p>
          <button class="secondary-btn daily-share-btn" id="daily-share-btn" type="button">Share Result</button>
          <p id="daily-share-status" class="daily-share-status" aria-live="polite"></p>
        </div>
      ` : ""}
      </div>
      <div class="fixed-card daily-board-card">
        <div class="daily-board-connection">
          <p id="daily-board-status" role="status">Connecting to online leaderboard...</p>
          <button id="daily-board-retry" type="button" hidden>Retry</button>
        </div>
        <div class="board-list" id="daily-board-list"><div class="app-loading">Loading...</div></div>
        <div class="pager-row"><button class="pager-btn" aria-label="Previous scores" id="daily-page-prev" type="button">${Pips.icon("left")}</button><span id="daily-page-label"></span><button class="pager-btn" aria-label="More scores" id="daily-page-next" type="button">${Pips.icon("right")}</button></div>
      </div>
      <div id="daily-entry-popover" class="daily-entry-popover hidden" aria-hidden="true"></div>
    `;

    host.querySelectorAll("[data-date]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.disabled) return;
        app.dailyDate = button.dataset.date;
        app.dailyPage = 0;
        navigate("daily", { date: app.dailyDate, variant: app.dailyVariant }, { replace: true });
      });
    });
    document.getElementById("daily-month-prev")?.addEventListener("click", () => {
      const previous = shiftDailyMonth(app.dailyDate, -1);
      if (!isNavigableDailyDate(previous)) return;
      app.dailyDate = previous;
      app.dailyPage = 0;
      navigate("daily", { date: app.dailyDate, variant: app.dailyVariant }, { replace: true });
    });
    document.getElementById("daily-month-next")?.addEventListener("click", () => {
      const next = shiftDailyMonth(app.dailyDate, 1);
      if (!isNavigableDailyDate(next)) return;
      app.dailyDate = next;
      app.dailyPage = 0;
      navigate("daily", { date: app.dailyDate, variant: app.dailyVariant }, { replace: true });
    });
    document.getElementById("daily-play-btn")?.addEventListener("click", () => {
      if (!loadPreferredPlayerName()) savePreferredPlayerName("Player");
      navigate("play", { date: app.dailyDate, variant: app.dailyVariant });
    });
    document.getElementById("daily-share-btn")?.addEventListener("click", () => {
      shareDailyEntry(attempt, app.dailyDate, app.dailyVariant, document.getElementById("daily-share-status"));
    });

    const requestedDate = app.dailyDate;
    const requestedVariant = app.dailyVariant;
    // Show the calendar immediately; a leaderboard request must not hide the route.
    refreshDailyLeaderboard(requestedDate, requestedVariant, showScores).catch((error) => {
      console.error("52! leaderboard display failed", error);
      if (app.dailyDate !== requestedDate || app.dailyVariant !== requestedVariant) return;
      const status = document.getElementById("daily-board-status");
      if (status) status.textContent = "Leaderboard unavailable. You can still play Daily.";
    });
  }

  async function refreshDailyLeaderboard(requestedDate, requestedVariant, showScores) {
    const attempt = getCompletedDailyAttempt(requestedDate, requestedVariant);
    const statusEl = document.getElementById("daily-board-status");
    const retryBtn = document.getElementById("daily-board-retry");
    retryBtn?.addEventListener("click", () => renderDaily({ date: requestedDate, variant: requestedVariant }));
    let response;
    try {
      response = await fetchDailyLeaderboard(requestedDate, 5000, requestedVariant);
    } catch {
      response = buildDailyLeaderboardResult(attempt ? [attempt] : [], false, "offline_network");
    }
    if (!statusEl?.isConnected || app.dailyDate !== requestedDate || app.dailyVariant !== requestedVariant) return;
    const online = Array.isArray(response) ? response._remoteAvailable !== false : !!response?.remoteAvailable;
    if (retryBtn) retryBtn.hidden = online;
    statusEl.textContent = online ? "Leaderboard" : "Offline · Saved scores";
    const entries = rankEntries(Array.isArray(response) ? response : response?.entries || []);
    renderDailyBoardRows(entries, showScores);
  }

  function getEntryDescription(entry, type) {
    if (!entry) return "";
    if (entry.description) return entry.description;
    if (type === "cheat" && typeof CHEAT_DESCRIPTIONS !== "undefined") return CHEAT_DESCRIPTIONS?.[entry.name] || "";
    return "";
  }

  function getCollectionEntries(type) {
    if (type === "crown") return CROWN_REWARDS;
    if (type === "power") return Array.isArray(POWERS) ? POWERS.filter((entry) => entry?.id) : [];
    if (type === "joker") return Array.isArray(YELLOW_JOKERS) ? YELLOW_JOKERS.filter((entry) => entry?.id) : [];
    return Array.isArray(CHEATS) ? CHEATS.filter((entry) => entry?.id && entry.included !== false) : [];
  }

  function getCollectionTypeLabel(type) {
    if (type === "crown") return "Crown";
    if (type === "back") return "Card Back";
    if (type === "power") return "Power";
    if (type === "joker") return "Joker";
    return "Cheat";
  }

  function getCollectionRarityKey(entry) {
    const rarity = String(entry?.rarity || "common").trim().toLowerCase();
    if (rarity === "normal" || rarity === "standard") return "common";
    if (["common", "uncommon", "rare", "legendary"].includes(rarity)) return rarity;
    return "common";
  }

  function getCollectionRarityLabel(entry) {
    const rarity = getCollectionRarityKey(entry);
    return rarity.replace(/^\w/, (letter) => letter.toUpperCase());
  }

  const albumLabels = {back: "Backs", cheat: "Cheats", power: "Powers", joker: "Jokers", crown: "Crowns"};

  // Take one snapshot per visit. Picking an item is enough to put it in
  // the album, even if the run ends before the player can use it.
  function makeAlbum() {
    const stats = loadItemUsageStats();
    const owned = getAlbumOwnership(stats);
    const viewed = loadDiscoveredSet(COLLECTION_VIEWED_KEY);
    return Object.fromEntries(Object.keys(albumLabels).map(type => {
      const entries = type === "back" ? getIncludedCardBackCosmetics() : getCollectionEntries(type);
      const ids = owned[type];
      const slots = entries.map((entry, index) => {
        const stat = normalizeItemStatEntry(stats[type]?.[entry.id]);
        const known = ids.has(entry.id);
        const fresh = known && !viewed.has(`${type}:${entry.id}`);
        return {entry, known, fresh, stat, number: String(index + 1).padStart(2, "0")};
      });
      if (type !== "crown") {
        slots.sort((a,b) => Number(b.fresh) - Number(a.fresh) || (type === "back" ? 0 : Number(b.known) - Number(a.known)));
      }
      return [type, {slots, count: slots.filter(slot => slot.known).length}];
    }));
  }

  function syncCollectionButton(album) {
    const button = document.getElementById("home-collection-btn");
    const firstNew = Object.keys(album).find(type => album[type].slots.some(slot => slot.fresh));
    button.dataset.firstNew = firstNew || "";
    Pips.setNewFlash(button, !!firstNew);
    for (const tab of document.querySelectorAll(".collection-tabs [data-type]")) {
      Pips.setNewFlash(tab, album[tab.dataset.type].slots.some(slot => slot.fresh));
    }
  }

  function renderCollection(options = {}) {
    if (Object.hasOwn(albumLabels, options.type)) app.collectionType = options.type;
    drawAlbum(document.getElementById("collection-body"), app.collectionType);
  }

  function drawAlbum(host, type, shop = false, keepSelection = false) {
    if (!host) return;
    const album = makeAlbum();
    const {slots, count} = album[type];
    const backs = type === "back";
    const crowns = type === "crown";
    const equipped = loadSelectedCardBackCosmetic();
    const selectedId = shop ? equipped : app.selectedCollectionId;
    const selected = slots.find(slot => slot.entry.id === selectedId)
      || slots.find(slot => slot.entry.id === equipped) || slots[0];
    const rarityLabel = entry => type === "joker" ? "Joker" : getCollectionRarityLabel(entry);
    const label = ({entry, known, number}) => known || backs || crowns ? entry.name : `Unknown ${getCollectionTypeLabel(type)} ${number}`;
    const art = ({entry, known}, preview = false) => backs ? PipsBack.render(entry)
      : crowns ? Pips.crown(entry.id)
      : PipsItem.draw(preview && !known ? "?" : entry.id);

    // Keep the tabs mounted so switching pages doesn't replay their NEW stamps.
    if (shop) {
      host.innerHTML = `<div class="shop-meta"><span>${count} / ${slots.length} owned</span><span>${Pips.icon("star")}${loadExperience()} XP</span></div>`;
    } else {
      if (!host.querySelector(".collection-tabs")) {
        host.innerHTML = `<h1>Collection</h1>
          <div class="segment-row collection-tabs">
            ${Object.entries(albumLabels).map(([key, name]) => `
              <button class="segment-btn" data-type="${key}" type="button">${name}<small></small></button>`).join("")}
          </div>`;
        host.querySelectorAll(".segment-btn").forEach(button => button.addEventListener("click", () => {
          if (app.collectionType === button.dataset.type) return;
          app.selectedCollectionId = "";
          navigate("collection", {type:button.dataset.type}, {replace:true});
        }));
      }
      for (const tab of host.querySelectorAll(".segment-btn")) {
        const page = album[tab.dataset.type];
        const active = tab.dataset.type === type;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-pressed", String(active));
        tab.querySelector("small").textContent = `${page.count} / ${page.slots.length}`;
      }
      host.querySelector(".collection-info")?.remove();
      host.querySelector(".item-grid")?.remove();
    }
    syncCollectionButton(album);
    const tileLabel = slot => {
      const {entry, known} = slot;
      const status = backs ? (entry.id === equipped ? ", equipped" : known ? ", owned" :
          entry.goal ? ", " + entry.goal.label : ", " + entry.cost + " XP")
        : crowns && !known ? ", locked" : "";
      return label(slot) + status + (slot.fresh ? ", new" : "");
    };
    host.insertAdjacentHTML("beforeend", `
      <div class="collection-info" aria-live="polite"></div>
      <div class="item-grid ${backs ? "back-grid" : crowns ? "crown-grid" : ""}">${slots.map(slot => {
        const {entry, known} = slot;
        const mark = backs ? entry.id === equipped ? "check" : known ? "" : entry.goal ? "lock" : "star"
          : crowns && !known ? "lock" : "";
        return `<button class="item-tile ${known ? "owned" : "locked"}" data-id="${escapeHtml(entry.id)}" type="button"
            aria-pressed="false" aria-label="${escapeHtml(tileLabel(slot))}">${art(slot)}
            ${crowns ? `<span>${escapeHtml(entry.name.replace(/ Crown$/, ""))}</span>` : ""}
            ${mark ? Pips.icon(mark, "badge-" + mark) : ""}${slot.fresh ? Pips.newFlash : ""}</button>`;
      }).join("")}</div>`);

    const info = host.querySelector(".collection-info");
    const grid = host.querySelector(".item-grid");
    const tiles = [...grid.querySelectorAll(".item-tile")];
    function preview(slot, tapped = false) {
      const {entry, known, stat, number} = slot;
      const blackCrown = crowns && known && entry.id === "black";
      info.classList.toggle("black-crown", blackCrown);
      const opened = tapped && slot.fresh;
      if (opened) {
        markCollectionViewed(type, entry.id);
        slot.fresh = false;
        const tile = tiles[slots.indexOf(slot)];
        Pips.setNewFlash(tile, false);
        tile.setAttribute("aria-label", tileLabel(slot));
        syncCollectionButton(album);
      }
      if (!shop) app.selectedCollectionId = entry.id;
      tiles.forEach(tile => tile.setAttribute("aria-pressed", String(tile.dataset.id === entry.id)));
      let title = known || backs || crowns ? entry.name : "Unknown " + getCollectionTypeLabel(type);
      let meta = "#" + number;
      let description = "";
      let footer = "";
      if (backs) {
        const active = equipped === entry.id;
        meta += active ? " · Equipped" : known ? " · Owned" : entry.goal ? " · Milestone" : " · Card back";
        if (!known && entry.goal) {
          const {label, key, target} = entry.goal;
          const progress = Math.min(target, getCardBackProgress()[key] || 0);
          description = label;
          footer = `<div class="back-progress"><progress value="${progress}" max="${target}"></progress> ${progress} / ${target}</div>`;
        } else {
          description = entry.description;
          const price = Number(entry.cost);
          const needed = price - loadExperience();
          const enough = needed <= 0;
          footer = active ? "" : `<button type="button" class="album-equip primary-btn" ${!known && !enough ? "disabled" : ""}>
            ${known ? "Equip" : enough ? `Buy for ${price} XP` : `${needed} XP to go`}
          </button>`;
        }
      } else if (crowns) {
        meta += known ? " · Earned" : " · Locked";
        description = known ? entry.goal.replace("Clear ", "You cleared ") : entry.goal;
        if (known) {
          const clears = getCrownClearCount(entry.id);
          footer = `<p class="info-stats">${clears} ${clears === 1 ? "clear" : "clears"}</p>`;
          if (blackCrown) {
            meta = `#${number} · ${clears} ${clears === 1 ? "clear" : "clears"}`;
            description = "All 52 cards. Just you.";
            footer = `<button type="button" class="album-replay primary-btn">${Pips.icon("play")} Replay</button>`;
          }
        }
      } else if (known) {
        meta += " · " + rarityLabel(entry);
        description = getEntryDescription(entry, type);
        footer = `<p class="info-stats">${type === "joker" ? `Revealed ${stat.used}` :
          `Offered ${stat.offered} · Picked ${stat.picked} · Used ${stat.used}`}</p>`;
      } else {
        description = type === "joker" ? "Draw this Joker in a Yellow or Orange deck." :
          `Pick this ${getCollectionTypeLabel(type)} during a run to add it here.`;
      }
      info.innerHTML = `<div class="album-art ${backs ? "is-back" : ""}">${art(slot, true)}</div>
        <div class="info-copy">
          <p class="info-meta ${known && !backs ? "rarity-" + getCollectionRarityKey(entry) : ""}">${escapeHtml(meta)}</p>
          <h2>${escapeHtml(title)}</h2>
          <p class="info-desc">${escapeHtml(description)}</p>${footer}
        </div>`;
      info.querySelector(".album-replay")?.addEventListener("click", PipsFX.showBlackCrown);
      if (backs) PipsFX.animateBack(info.firstElementChild, tapped ? 260 : 490);
      if (tapped) {
        PipsFX.burst(info.firstElementChild, opened ? "find" : known ? "hit" : "ping",
          blackCrown ? "eclipse" : opened || crowns || entry.rarity === "legendary" ? "gold" : "blue");
      }
      info.querySelector(".album-equip")?.addEventListener("click", () => {
        if (!equipCardBack(entry.id)) return;
        refreshTopBar();
        renderHome();
        if (app.view === "play" && typeof renderFaceDownDeck === "function") renderFaceDownDeck();
        if (shop && app.view === "collection") renderCollection();
        const scroll = grid.scrollTop;
        drawAlbum(host, type, shop, true);
        host.querySelector(".item-grid").scrollTop = scroll;
        PipsFX.burst(host.querySelector(".album-art"), known ? "streak" : "find");
      });
    }
    tiles.forEach((tile, i) => tile.addEventListener("click", () => preview(slots[i], true)));
    const pending = slots.filter(slot => slot.fresh);
    const showGift = !shop && !keepSelection && pending.length > 0;
    const focus = showGift ? pending[0] : selected;
    if (!focus) return;
    const active = tiles[slots.indexOf(focus)];
    if (showGift) {
      const noun = getCollectionTypeLabel(type) + (pending.length > 1 ? "s" : "");
      info.innerHTML = `<div class="album-art">${Pips.gift()}</div>
        <div class="info-copy">
          <h2>${pending.length} new ${noun}!</h2>
          <button class="album-open primary-btn" type="button">Take a look ${Pips.icon("right")}</button>
        </div>`;
      info.querySelector(".album-open").onclick = () => {
        active.focus({preventScroll:true});
        active.scrollIntoView({block:"nearest"});
        preview(focus, true);
      };
    } else {
      preview(selected);
    }
    requestAnimationFrame(() => { if (active.isConnected) active.scrollIntoView({block:"nearest"}); });
  }

  function getRenderHost(id) {
    return modal?.dataset.overlay ? modal.querySelector(`#${id}`) || document.getElementById(id) : document.getElementById(id);
  }

  function openShellMenu() {
    if (!shellMenu) return;
    const exit = document.getElementById("menu-exit-btn");
    if (exit && app.view === "play") {
      exit.textContent = state.runMode === "daily" && !state.gameOver ? "Pause Daily" : "End Run";
    }
    shellMenu.classList.remove("hidden");
    shellMenu.setAttribute("aria-hidden", "false");
    shellMenuBackdrop?.classList.add("is-visible");
    shellMenuBackdrop?.setAttribute("aria-hidden", "false");
    menuBtn?.setAttribute("aria-expanded", "true");
  }

  function closeShellMenu() {
    if (!shellMenu) return;
    shellMenu.classList.add("hidden");
    shellMenu.setAttribute("aria-hidden", "true");
    shellMenuBackdrop?.classList.remove("is-visible");
    shellMenuBackdrop?.setAttribute("aria-hidden", "true");
    menuBtn?.setAttribute("aria-expanded", "false");
  }

  function toggleShellMenu() {
    if (shellMenu?.classList.contains("hidden")) openShellMenu();
    else closeShellMenu();
  }

  function overlayTitle(type) {
    if (type === "shop") return "Card backs";
    if (type === "scores") return "High Scores";
    if (type === "help") return "How To Play";
    if (type === "confirm-exit") return "End Run?";
    return VIEW_TITLES[type] || APP_STRINGS.appTitle;
  }

  function hasOverlayHistoryEntry() {
    return !!history.state?.overlay;
  }

  function pushOverlayHistory(type) {
    if (hasOverlayHistoryEntry()) return;
    const route = routeFromLocation();
    history.pushState({ view: route.view, options: route.options, overlay: type }, "", window.location.href);
  }

  function discardOverlayHistoryEntry() {
    if (!hasOverlayHistoryEntry()) return;
    const route = routeFromLocation();
    history.replaceState({ view: route.view, options: route.options }, "", window.location.href);
  }

  function focusOverlay() {
    const preferredTarget = modal?.querySelector("#confirm-exit-cancel") || document.getElementById("shell-modal-close");
    preferredTarget?.focus?.({ preventScroll: true });
  }

  function openOverlay(type, options = {}, { useHistory = true } = {}) {
    if (!modal || !modalBody) return;
    const activeElement = document.activeElement;
    overlayReturnFocus = shellMenu?.contains(activeElement) ? menuBtn : activeElement;
    closeShellMenu();
    if (useHistory) pushOverlayHistory(type);
    modal.dataset.overlay = type;
    if (modalTitle) modalTitle.textContent = overlayTitle(type);
    renderOverlay(type, options);
    modal.classList.remove("hidden", "is-closing");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("shell-modal-open");
    window.requestAnimationFrame(focusOverlay);
  }

  function closeOverlay(animated = true, { useHistory = true } = {}) {
    if (!modal || modal.classList.contains("hidden")) return;
    if (useHistory && hasOverlayHistoryEntry()) {
      history.back();
      return;
    }
    stopSettingsResetHold();
    stopDeckCardResetHold();
    resetSettingsResetHoldVisuals();
    const finish = () => {
      modal.classList.add("hidden");
      modal.classList.remove("is-closing");
      delete modal.dataset.overlay;
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("shell-modal-open");
      if (modalBody) modalBody.innerHTML = "";
      const returnTarget = overlayReturnFocus;
      overlayReturnFocus = null;
      if (returnTarget?.isConnected) returnTarget.focus?.({ preventScroll: true });
    };
    if (!animated) {
      finish();
      return;
    }
    modal.classList.add("is-closing");
    window.setTimeout(finish, 210);
  }

  function renderOverlay(type, options = {}) {
    if (!modalBody) return;
    if (type === "confirm-exit") {
      const daily = typeof state !== "undefined" && state.runMode === "daily" && !state.gameOver;
      if (daily) document.getElementById("shell-modal-title").innerText = "Pause Daily?";
      modalBody.innerHTML = `
        <div class="confirm-exit-panel">
          <p class="confirm-exit-copy">${daily ? "Return home and resume this hand later today?" : "Leave this run and return home?"}</p>
          <div class="confirm-exit-actions">
            <button class="secondary-btn" id="confirm-exit-cancel" type="button">Stay</button>
            <button class="primary-btn" id="confirm-exit-confirm" type="button">${daily ? "Save &amp; leave" : "End Run"}</button>
          </div>
        </div>`;
      document.getElementById("confirm-exit-cancel")?.addEventListener("click", () => closeOverlay());
      document.getElementById("confirm-exit-confirm")?.addEventListener("click", exitRunToHome);
      return;
    }
    if (type === "shop") {
      modalBody.innerHTML = '<div id="shop-body" class="panel-body shop-layout modal-panel-body"></div>';
      renderShop();
      return;
    }
    if (type === "profile") {
      app.profileTab = options.tab === "deck" ? "deck" : "stats";
      modalBody.innerHTML = '<div id="profile-body" class="panel-body modal-panel-body"></div>';
      renderProfile({ tab: app.profileTab });
      return;
    }
    if (type === "settings") {
      modalBody.innerHTML = '<div id="settings-body" class="panel-body modal-panel-body"></div>';
      renderSettings();
      return;
    }
    if (type === "scores") {
      app.scoresTab = ["daily", "heroes"].includes(options.tab) ? options.tab : app.scoresTab;
      modalBody.innerHTML = '<div id="scores-body" class="panel-body modal-panel-body"></div>';
      renderScoresOverlay();
      return;
    }
    modalBody.innerHTML = '<div id="help-body" class="panel-body modal-panel-body"></div>';
    renderHelp();
  }

  function renderShop() {
    drawAlbum(getRenderHost("shop-body"), "back", true);
  }

  function renderBoardPage(entries, listId, labelId, prevId, nextId, page, setPage, mapRow, pageSize = PAGE_SIZE) {
    const list = document.getElementById(listId);
    const label = document.getElementById(labelId);
    const safePageSize = Math.max(1, Math.floor(Number(pageSize) || PAGE_SIZE));
    const pageCount = Math.max(1, Math.ceil(entries.length / safePageSize));
    const safePage = Math.max(0, Math.min(page, pageCount - 1));
    const rows = entries.slice(safePage * safePageSize, safePage * safePageSize + safePageSize);
    if (list) {
      list.innerHTML = rows.length
        ? rows.map((entry) => {
          const cells = mapRow(entry);
          return `<div class="board-row"><span>${cells[0]}</span><span>${escapeHtml(String(cells[1] || ""))}</span><span>${cells[2]}</span></div>`;
        }).join("")
        : '<div class="app-loading">Empty</div>';
    }
    if (label) label.textContent = `${safePage + 1}/${pageCount}`;
    const prev = document.getElementById(prevId);
    const next = document.getElementById(nextId);
    if (prev) prev.disabled = safePage <= 0;
    if (next) next.disabled = safePage >= pageCount - 1;
    prev?.addEventListener("click", () => setPage(Math.max(0, safePage - 1)));
    next?.addEventListener("click", () => setPage(Math.min(pageCount - 1, safePage + 1)));
  }

  function getHeroBoardKey(entry, absoluteIndex) {
    const baseKey = typeof getHeroEntryKey === "function"
      ? getHeroEntryKey(entry)
      : `${entry?.seed || ""}::${entry?.deck || ""}::${entry?.deckLevel || ""}`;
    return `${baseKey}::${entry?.createdAt || ""}::${absoluteIndex}`;
  }

  function getHeroLevelLabel(entry = {}) {
    const deck = String(entry.deck || "-").trim() || "-";
    const level = entry.hasExplicitDeckLevel ? `L${entry.deckLevel || 1}` : "L?";
    return deck === "-" ? level : `${deck} ${level}`;
  }

  function getHeroPowerLabel(entry = {}) {
    const power = String(entry.startingPower || "-").trim();
    return power && power !== "-" ? power : "-";
  }

  function renderHeroBoardPage(entries, pageSize = PAGE_SIZE) {
    const list = document.getElementById("scores-board-list");
    const label = document.getElementById("scores-page-label");
    const safePageSize = Math.max(1, Math.floor(Number(pageSize) || PAGE_SIZE));
    const pageCount = Math.max(1, Math.ceil(entries.length / safePageSize));
    const safePage = Math.max(0, Math.min(app.scoresPage, pageCount - 1));
    const rows = entries.slice(safePage * safePageSize, safePage * safePageSize + safePageSize);
    app.scoresPage = safePage;

    if (list) {
      list.innerHTML = rows.length
        ? rows.map((entry, index) => {
          const absoluteIndex = safePage * safePageSize + index;
          const key = getHeroBoardKey(entry, absoluteIndex);
          const selected = app.selectedHeroKey === key;
          const name = typeof formatNameWithCrownsHtml === "function"
            ? formatNameWithCrownsHtml(entry.playerName || "Unknown", entry)
            : escapeHtml(entry.playerName || "Unknown");
          const seed = String(entry.seed || "-").trim() || "-";
          return `
            <button class="board-row hero-board-row ${selected ? "active" : ""}" data-hero-key="${escapeHtml(key)}" type="button">
              <span class="hero-board-name">${name}</span>
              <span>${escapeHtml(getHeroLevelLabel(entry))}</span>
              <span>${escapeHtml(getHeroPowerLabel(entry))}</span>
            </button>
            ${selected ? `
              <div class="hero-detail-row">
                <span>Date <strong>${escapeHtml(formatHeroDate(entry.createdAt))}</strong></span>
                <button class="hero-seed-copy" data-copy-seed="${escapeHtml(seed)}" type="button">
                  <span>Seed</span>
                  <strong>${escapeHtml(seed)}</strong>
                </button>
              </div>` : ""}
          `;
        }).join("")
        : '<div class="app-loading">Empty</div>';
    }

    if (label) label.textContent = `${safePage + 1}/${pageCount}`;
    const prev = document.getElementById("scores-page-prev");
    const next = document.getElementById("scores-page-next");
    if (prev) prev.disabled = safePage <= 0;
    if (next) next.disabled = safePage >= pageCount - 1;
    prev?.addEventListener("click", () => {
      app.scoresPage = Math.max(0, safePage - 1);
      app.selectedHeroKey = "";
      renderScoresOverlay();
    });
    next?.addEventListener("click", () => {
      app.scoresPage = Math.min(pageCount - 1, safePage + 1);
      app.selectedHeroKey = "";
      renderScoresOverlay();
    });
    list?.querySelectorAll("[data-hero-key]").forEach((button) => button.addEventListener("click", () => {
      app.selectedHeroKey = app.selectedHeroKey === button.dataset.heroKey ? "" : button.dataset.heroKey;
      renderHeroBoardPage(entries, pageSize);
    }));
    list?.querySelectorAll("[data-copy-seed]").forEach((button) => button.addEventListener("click", async (event) => {
      event.stopPropagation();
      const seed = button.dataset.copySeed || "";
      try {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(seed);
        button.querySelector("span").textContent = "Copied";
      } catch {
        button.querySelector("span").textContent = "Copy unavailable";
      }
    }));
  }

  function getProfileBestRun() {
    if (typeof loadBestScoreMap !== "function") return loadBestScore() || 0;
    const scores = loadBestScoreMap();
    return Math.max(0, ...Object.values(scores || {}).map((value) => Number(value) || 0));
  }

  function getProfileStatRows(stats, wins) {
    return [
      ["Best Run", getProfileBestRun()],
      ["Total Correct", stats.totalCorrectGuesses || 0],
      ["Decks Beaten", stats.totalDecksCleared || 0],
      ["Runs Started", stats.runsStarted || 0],
      ["Blue Clears", wins.blue || 0],
      ["Orange Clears", wins.orange || 0],
      ["Green Clears", wins.green || 0],
      ["Yellow Clears", wins.yellow || 0],
      ["Blue Runs", stats.blueRunsStarted || 0],
      ["Orange Runs", stats.orangeRunsStarted || 0],
      ["Green Runs", stats.greenRunsStarted || 0],
      ["Yellow Runs", stats.yellowRunsStarted || 0],
      ["Daily Attempts", stats.dailyAttempts || 0],
      ["Dailies Cleared", stats.dailyClears || 0],
    ];
  }

  function getProfileAchievements(stats, wins) {
    return [
      ["First Deck Cleared", (stats.totalDecksCleared || 0) >= 1],
      ["Blue Deck Cleared", (wins.blue || 0) >= 1],
      ["Orange Deck Cleared", (wins.orange || 0) >= 1],
      ["Green Deck Cleared", (wins.green || 0) >= 1],
      ["Yellow Deck Cleared", (wins.yellow || 0) >= 1],
      ["100 Correct Guesses", (stats.totalCorrectGuesses || 0) >= 100],
      ["10 Decks Beaten", (stats.totalDecksCleared || 0) >= 10],
      ["Daily Starter", (stats.dailyAttempts || 0) >= 1],
      ["Daily Completed", (stats.dailyClears || 0) >= 1],
    ];
  }

  function getProfileTabLabel(tab) {
    if (tab === "achievements") return "Achievements";
    if (tab === "deck") return "Deck";
    return "Stats";
  }

  async function renderProfile(options = {}) {
    app.profileTab = ["stats", "achievements", "deck"].includes(options.tab) ? options.tab : app.profileTab;
    const host = getRenderHost("profile-body");
    if (!host) return;
    const stats = loadProfileStats();
    const wins = loadDeckWins();
    const crowns = typeof getCrownBadgesHtml === "function" ? getCrownBadgesHtml(getLocalCrownSnapshot()) : "";
    host.innerHTML = `
      <div class="fixed-card profile-name-card">
        <div class="form-row"><input id="profile-name-shell" maxlength="24" value="${escapeHtml(loadPreferredPlayerName())}" aria-label="Player name" placeholder="Player"></div>
        <div class="profile-crowns">${crowns || ""}</div>
      </div>
      <div class="segment-row">
        ${["stats", "achievements", "deck"].map((tab) => `<button class="segment-btn ${app.profileTab === tab ? "active" : ""}" data-tab="${tab}" type="button">${getProfileTabLabel(tab)}</button>`).join("")}
      </div>
      <div class="fixed-card profile-panel"><div id="profile-tab-body" style="min-height:0;display:grid;overflow:hidden;"></div></div>
    `;
    document.getElementById("profile-name-shell")?.addEventListener("input", (event) => {
      savePreferredPlayerName(event.target.value);
      if (typeof savePreferredHeroName === "function") savePreferredHeroName(event.target.value);
    });
    host.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
      app.profileTab = button.dataset.tab;
      app.boardPage = 0;
      renderProfile({ tab: app.profileTab });
    }));
    const tabBody = document.getElementById("profile-tab-body");
    if (app.profileTab === "stats") {
      tabBody.innerHTML = `
        <div class="profile-grid profile-stats-grid">
          ${getProfileStatRows(stats, wins).map(([label, value]) => `<div class="stat-cell profile-stat-cell"><strong>${value}</strong><span>${label}</span></div>`).join("")}
        </div>`;
      return;
    }
    if (app.profileTab === "achievements") {
      tabBody.innerHTML = `
        <div class="profile-achievement-grid">
          ${getProfileAchievements(stats, wins).map(([label, unlocked]) => `
            <div class="profile-achievement ${unlocked ? "unlocked" : "locked"}">
              <strong>${unlocked ? "Stamped" : "Locked"}</strong>
              <span>${unlocked ? label : "???"}</span>
            </div>
          `).join("")}
        </div>`;
      return;
    }
    renderDeckStateInto(tabBody);
  }

  async function renderScoresOverlay() {
    const host = getRenderHost("scores-body");
    if (!host) return;
    host.innerHTML = `
      <div class="segment-row">
        ${["daily", "heroes"].map((tab) => `<button class="segment-btn ${app.scoresTab === tab ? "active" : ""}" data-score-tab="${tab}" type="button">${tab}</button>`).join("")}
      </div>
      <div class="fixed-card scores-panel">
        <div class="board-list" id="scores-board-list"><div class="app-loading">Loading...</div></div>
        <div class="pager-row"><button class="pager-btn" aria-label="Previous scores" id="scores-page-prev" type="button">${Pips.icon("left")}</button><span id="scores-page-label"></span><button class="pager-btn" aria-label="More scores" id="scores-page-next" type="button">${Pips.icon("right")}</button></div>
      </div>
    `;
    host.querySelectorAll("[data-score-tab]").forEach((button) => button.addEventListener("click", () => {
      app.scoresTab = button.dataset.scoreTab;
      app.scoresPage = 0;
      app.selectedHeroKey = "";
      renderScoresOverlay();
    }));
    const entries = app.scoresTab === "heroes"
      ? await fetchHeroes(120)
      : rankEntries(await fetchDailyLeaderboard(getTodayKey(), 120, "normal"));
    if (app.scoresTab === "heroes") {
      renderHeroBoardPage(entries);
      return;
    }
    renderBoardPage(entries, "scores-board-list", "scores-page-label", "scores-page-prev", "scores-page-next", app.scoresPage, (nextPage) => {
      app.scoresPage = nextPage;
      renderScoresOverlay();
    }, (entry) => [entry.dailyDisplayRank || "-", entry.playerName || "Unknown", Math.max(0, Number(entry.cardsCleared ?? entry.score) || 0)]);
  }

  function getTutorialCompletedKey() {
    return typeof TUTORIAL_COMPLETED_KEY === "string"
      ? TUTORIAL_COMPLETED_KEY
      : "hl_prototype_tutorial_completed_v1";
  }

  function getTutorialForceReplayKey() {
    return typeof TUTORIAL_FORCE_REPLAY_KEY === "string"
      ? TUTORIAL_FORCE_REPLAY_KEY
      : "hl_prototype_tutorial_force_replay_v1";
  }

  function isTutorialToggleOn() {
    return sessionStorage.getItem(getTutorialForceReplayKey()) === "1" || localStorage.getItem(getTutorialCompletedKey()) !== "1";
  }

  function setSettingsStatus(message = "") {
    const status = document.getElementById("shell-settings-status");
    if (status) status.textContent = message;
  }

  function renderGameIfLoaded() {
    if (typeof render === "function") render();
  }

  function getLatestRunLogEntries() {
    if (typeof loadRunDebugLog !== "function") return [];
    const entries = loadRunDebugLog();
    return Array.isArray(entries) ? entries : [];
  }

  function buildRunLogDownloadPayload() {
    const entries = getLatestRunLogEntries();
    if (!entries.length) return null;
    const latestEntry = entries[entries.length - 1] || {};
    return {
      exportedAt: new Date().toISOString(),
      gameVersion: typeof GAME_VERSION === "string" ? GAME_VERSION : "",
      seed: latestEntry.runSeed || "",
      runMode: latestEntry.runMode || "standard",
      deck: latestEntry.deck || "blue",
      level: latestEntry.level || DEFAULT_LEVEL_NUMBER,
      eventCount: entries.length,
      userAgent: navigator.userAgent,
      entries,
    };
  }

  function buildRunLogFilename(payload) {
    const seedPart = String(payload.seed || "unknown").replace(/[^A-Z0-9_-]+/gi, "-");
    const deckPart = String(payload.deck || "blue");
    const levelPart = `L${Number(payload.level || DEFAULT_LEVEL_NUMBER)}`;
    return `52-run-log-${deckPart}-${levelPart}-${seedPart}.json`;
  }

  function downloadLatestRunLog() {
    const payload = buildRunLogDownloadPayload();
    if (!payload) {
      setSettingsStatus("No run log found yet. Start a run first.");
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildRunLogFilename(payload);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSettingsStatus("Run log downloaded.");
  }

  async function shareLatestRunLog() {
    const payload = buildRunLogDownloadPayload();
    if (!payload) {
      setSettingsStatus("No run log found yet. Start a run first.");
      return;
    }
    if (typeof navigator.share !== "function") {
      downloadLatestRunLog();
      return;
    }
    const file = new File([JSON.stringify(payload, null, 2)], buildRunLogFilename(payload), { type: "application/json" });
    try {
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "52! Run Log",
          text: `52! run log for ${payload.deck} Level ${payload.level}, seed ${payload.seed || "unknown"}.`,
          files: [file],
        });
        setSettingsStatus("Run log shared.");
        return;
      }
      await navigator.share({
        title: "52! Run Log",
        text: `52! run log for ${payload.deck} Level ${payload.level}, seed ${payload.seed || "unknown"}.`,
      });
      setSettingsStatus("Run log shared.");
    } catch (error) {
      if (error?.name === "AbortError") {
        setSettingsStatus("Share cancelled.");
        return;
      }
      downloadLatestRunLog();
    }
  }

  function setDeckResetStatus(message = "") {
    const status = document.getElementById("deck-reset-shell-status");
    if (status) status.textContent = message;
  }

  function setSettingsResetHoldProgress(progress) {
    const fill = document.getElementById("deck-reset-shell-fill");
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, progress * 100))}%`;
  }

  function resetSettingsResetHoldVisuals() {
    const label = document.getElementById("deck-reset-shell-label");
    setSettingsResetHoldProgress(0);
    if (label) label.textContent = "Hold To Reset";
  }

  function stopSettingsResetHold() {
    if (app.settingsResetTimer) {
      clearTimeout(app.settingsResetTimer);
      app.settingsResetTimer = null;
    }
    if (app.settingsResetRaf) {
      cancelAnimationFrame(app.settingsResetRaf);
      app.settingsResetRaf = 0;
    }
  }

  function stopDeckCardResetHold() {
    if (app.deckCardResetTimer) {
      clearTimeout(app.deckCardResetTimer);
      app.deckCardResetTimer = null;
    }
    app.deckCardResetCell?.classList.remove("restore-hold-active");
    app.deckCardResetCell = null;
  }

  function isAlteredCardStatus(status) {
    return !!(status?.tornCorner || status?.enchanted || (status?.backColor && status.backColor !== "blue"));
  }

  function syncDeckStateSnapshotCardStatus(cardId, status) {
    if (!cardId || typeof sessionStorage === "undefined" || typeof GAME_STATE_SNAPSHOT_KEY === "undefined") return;
    const raw = sessionStorage.getItem(GAME_STATE_SNAPSHOT_KEY);
    if (!raw) return;
    try {
      const snapshot = JSON.parse(raw);
      if (!snapshot || typeof snapshot !== "object") return;
      const statuses = snapshot.cardBackStatuses && typeof snapshot.cardBackStatuses === "object"
        ? snapshot.cardBackStatuses
        : {};
      if (status) statuses[cardId] = status;
      else delete statuses[cardId];
      snapshot.cardBackStatuses = statuses;
      sessionStorage.setItem(GAME_STATE_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      // Persistent storage remains the source of truth.
    }
  }

  function resetDeckStateCard(cardId) {
    if (!cardId || typeof loadCardBackStatuses !== "function" || typeof saveCardBackStatuses !== "function") return false;
    const statuses = loadCardBackStatuses();
    if (!isAlteredCardStatus(statuses?.[cardId])) return false;
    delete statuses[cardId];
    saveCardBackStatuses(statuses);
    syncDeckStateSnapshotCardStatus(cardId, null);
    try {
      if (typeof state === "object" && state?.cardBackStatuses) delete state.cardBackStatuses[cardId];
    } catch {
      // State may not be loaded in shell-only views.
    }
    renderGameIfLoaded();
    return true;
  }

  function beginDeckCardResetHold(cell, event) {
    if (!cell || cell.dataset.marked !== "true") return;
    if (event?.button !== undefined && event.button !== 0) return;
    stopDeckCardResetHold();
    event?.preventDefault?.();
    event?.currentTarget?.setPointerCapture?.(event.pointerId);
    app.deckCardResetCell = cell;
    cell.classList.add("restore-hold-active");
    setDeckResetStatus("Keep holding to reset this card.");
    app.deckCardResetTimer = setTimeout(() => {
      const cardId = cell.dataset.cardId || "";
      const label = cell.dataset.cardLabel || "Card";
      const restored = resetDeckStateCard(cardId);
      stopDeckCardResetHold();
      setDeckResetStatus(restored ? `${label} reset.` : "That card has no marks.");
      renderDeckStateInto(getRenderHost("profile-tab-body") || getRenderHost("deck-body"));
    }, 1800);
  }

  function updateSettingsResetHoldProgress() {
    if (!app.settingsResetStartedAt || app.settingsResetTriggered) return;
    const elapsed = performance.now() - app.settingsResetStartedAt;
    const progress = Math.min(1, elapsed / 5000);
    const label = document.getElementById("deck-reset-shell-label");
    setSettingsResetHoldProgress(progress);
    if (label) label.textContent = progress >= 1 ? "Deck Reset" : `Hold ${Math.max(0, Math.ceil((5000 - elapsed) / 1000))}s`;
    if (progress < 1) app.settingsResetRaf = requestAnimationFrame(updateSettingsResetHoldProgress);
  }

  function triggerSettingsDeckReset() {
    app.settingsResetTriggered = true;
    stopSettingsResetHold();
    stopDeckCardResetHold();
    if (typeof resetDeckAlterations === "function") resetDeckAlterations();
    else localStorage.removeItem(typeof CARD_BACK_STATUS_KEY === "string" ? CARD_BACK_STATUS_KEY : "hl_prototype_card_back_status_v1");
    if (typeof state === "object" && state) state.cardBackStatuses = {};
    setSettingsResetHoldProgress(1);
    const label = document.getElementById("deck-reset-shell-label");
    if (label) label.textContent = "Deck Reset";
    setDeckResetStatus("Deck physical changes cleared.");
    document.querySelectorAll("#profile-tab-body .deck-state-card.marked").forEach((card) => card.classList.remove("marked"));
    renderGameIfLoaded();
  }

  function beginSettingsResetHold(event) {
    if (event?.button !== undefined && event.button !== 0) return;
    stopSettingsResetHold();
    app.settingsResetTriggered = false;
    app.settingsResetStartedAt = performance.now();
    setDeckResetStatus("Keep holding to reset the deck.");
    app.settingsResetTimer = setTimeout(triggerSettingsDeckReset, 5000);
    app.settingsResetRaf = requestAnimationFrame(updateSettingsResetHoldProgress);
  }

  function cancelSettingsResetHold() {
    if (app.settingsResetTriggered) return;
    stopSettingsResetHold();
    app.settingsResetStartedAt = 0;
    resetSettingsResetHoldVisuals();
    setDeckResetStatus("");
  }

  function renderSettings() {
    const host = getRenderHost("settings-body");
    if (!host) return;
    const hasLog = getLatestRunLogEntries().length > 0;
    host.innerHTML = `
      <div class="shell-settings-form">
        <div class="shell-settings-rows">
          <label class="shell-settings-row" for="shell-settings-sound"><span>Sound</span><input class="shell-toggle-input" id="shell-settings-sound" type="checkbox" ${loadSoundEnabled() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-haptics"><span>Haptics</span><input class="shell-toggle-input" id="shell-settings-haptics" type="checkbox" ${loadHapticsEnabled() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-fast-reveal"><span>Fast Reveal</span><input class="shell-toggle-input" id="shell-settings-fast-reveal" type="checkbox" ${loadFastRevealEnabled() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-animated-backs">
            <span>Animate Card Backs<small class="back-motion-hint">Paused by reduced motion</small></span>
            <input class="shell-toggle-input" data-animate-backs id="shell-settings-animated-backs" type="checkbox" ${loadAnimatedBacks() ? "checked" : ""}>
            <span class="shell-toggle" aria-hidden="true"></span>
          </label>
          <label class="shell-settings-row" for="shell-settings-reduced-effects"><span>Reduced Effects</span><input class="shell-toggle-input" id="shell-settings-reduced-effects" type="checkbox" ${loadEffectsPreference() === "reduced" ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-tutorial"><span>Tutorial</span><input class="shell-toggle-input" id="shell-settings-tutorial" type="checkbox" ${isTutorialToggleOn() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-buttons"><span>Flip Buttons</span><input class="shell-toggle-input" id="shell-settings-buttons" type="checkbox" ${loadGuessButtonOrder() === "higher-lower" ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-nudges"><span>Flip Nudges</span><input class="shell-toggle-input" id="shell-settings-nudges" type="checkbox" ${loadNudgeButtonOrder() === "up-down" ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-xp"><span>Experience</span><input class="shell-toggle-input" id="shell-settings-xp" type="checkbox" ${loadExperienceDisplayEnabled() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
          <label class="shell-settings-row" for="shell-settings-unlock"><span>Unlock Decks</span><input class="shell-toggle-input" id="shell-settings-unlock" type="checkbox" ${loadUnlockDecks() ? "checked" : ""}><span class="shell-toggle" aria-hidden="true"></span></label>
        </div>
        <div class="shell-settings-actions">
          <button id="shell-settings-download-log" class="settings-action-btn" type="button" ${hasLog ? "" : "disabled"}>Download Run Log</button>
          <button id="shell-settings-share-log" class="settings-action-btn" type="button" ${hasLog && typeof navigator.share === "function" ? "" : "disabled"}>Share Run Log</button>
        </div>
        ${window.Capacitor?.isNativePlatform?.() ? "" : '<a class="settings-repair" href="repair.html">Refresh game files</a>'}
        <p id="shell-settings-status" class="shell-settings-status"></p>
      </div>
    `;
    const buttonOrder = document.getElementById("shell-settings-buttons");
    const nudgeOrder = document.getElementById("shell-settings-nudges");
    document.getElementById("shell-settings-sound")?.addEventListener("change", (event) => {
      saveSoundEnabled(!!event.target.checked);
      setSettingsStatus(event.target.checked ? "Sound enabled." : "Sound disabled.");
    });
    document.getElementById("shell-settings-haptics")?.addEventListener("change", (event) => {
      saveHapticsEnabled(!!event.target.checked);
      setSettingsStatus(event.target.checked ? "Haptics enabled." : "Haptics disabled.");
    });
    document.getElementById("shell-settings-fast-reveal")?.addEventListener("change", (event) => {
      saveFastRevealEnabled(!!event.target.checked);
      if (typeof applyEffectsPreference === "function") applyEffectsPreference();
      setSettingsStatus(event.target.checked ? "Fast reveal enabled." : "Standard reveal enabled.");
    });
    document.getElementById("shell-settings-reduced-effects")?.addEventListener("change", (event) => {
      saveEffectsPreference(event.target.checked ? "reduced" : "full");
      syncPipsEffects();
      if (typeof applyEffectsPreference === "function") applyEffectsPreference();
      renderGameIfLoaded();
      setSettingsStatus(event.target.checked ? "Reduced effects enabled." : "Full effects enabled.");
    });
    document.getElementById("shell-settings-tutorial")?.addEventListener("change", (event) => {
      if (event.target.checked) {
        sessionStorage.setItem(getTutorialForceReplayKey(), "1");
        if (typeof createTutorialController === "function") window.tutorialController = createTutorialController();
        setSettingsStatus("Tutorial enabled for the next run.");
        return;
      }
      localStorage.setItem(getTutorialCompletedKey(), "1");
      sessionStorage.removeItem(getTutorialForceReplayKey());
      window.tutorialController?.closeAndComplete?.();
      renderHome();
      setSettingsStatus("Tutorial disabled.");
    });
    buttonOrder?.addEventListener("change", (event) => {
      saveGuessButtonOrder(event.target.checked ? "higher-lower" : "lower-higher");
      renderGameIfLoaded();
      setSettingsStatus(event.target.checked ? "Guess buttons flipped." : "Guess buttons set to Lower / Higher.");
    });
    nudgeOrder?.addEventListener("change", (event) => {
      saveNudgeButtonOrder(event.target.checked ? "up-down" : "down-up");
      renderGameIfLoaded();
      setSettingsStatus(event.target.checked ? "Nudges flipped." : "Nudges set to Down / Up.");
    });
    document.getElementById("shell-settings-xp")?.addEventListener("change", (event) => {
      const enabled = saveExperienceDisplayEnabled(!!event.target.checked);
      if (!enabled && typeof completeExperienceBankingAnimation === "function") completeExperienceBankingAnimation({ fade: true });
      renderGameIfLoaded();
      refreshTopBar();
      setSettingsStatus(enabled ? "Experience display enabled." : "Experience is still tracked, but hidden in the run.");
    });
    document.getElementById("shell-settings-unlock")?.addEventListener("change", (event) => {
      saveUnlockDecks(!!event.target.checked);
      setSettingsStatus(event.target.checked ? "All decks are unlocked on this device." : "Normal deck progression restored.");
    });
    document.getElementById("shell-settings-download-log")?.addEventListener("click", downloadLatestRunLog);
    document.getElementById("shell-settings-share-log")?.addEventListener("click", shareLatestRunLog);
  }

  function renderDeckStateInto(host) {
    if (!host) return;
    const statuses = loadCardBackStatuses();
    const marked = new Set(Object.entries(statuses).filter(([, status]) => isAlteredCardStatus(status)).map(([id]) => id));
    const markCount = marked.size;
    host.innerHTML = `<div class="deck-state-grid">${SUITS.map((suit) => RANKS.map((rank) => {
      const id = getCardId(suit, rank.r);
      const red = suit === "♥" || suit === "♦";
      const isMarked = marked.has(id);
      return `<button class="deck-state-card ${red ? "red" : ""} ${isMarked ? "marked" : ""}" type="button" data-card-id="${id}" data-card-label="${rank.r}${suit}" data-marked="${isMarked ? "true" : "false"}" aria-label="${rank.r}${suit}${isMarked ? " marked. Hold to reset this card." : " unmarked."}">${rank.r}${Pips.suitIcon(suit)}</button>`;
    }).join("")).join("")}</div><button class="shell-settings-reset" id="deck-reset-shell" type="button"><span id="deck-reset-shell-label">Hold To Reset</span><span id="deck-reset-shell-fill" class="shell-settings-reset-fill"></span></button><p id="deck-reset-shell-status" class="shell-settings-status">${markCount ? "Hold a marked card to reset it." : "No card marks currently active."}</p>`;
    host.querySelectorAll(".deck-state-card.marked").forEach((cell) => {
      cell.addEventListener("pointerdown", (event) => beginDeckCardResetHold(cell, event));
      cell.addEventListener("pointerup", stopDeckCardResetHold);
      cell.addEventListener("pointercancel", stopDeckCardResetHold);
      cell.addEventListener("pointerleave", stopDeckCardResetHold);
    });
    const resetDeckBtn = document.getElementById("deck-reset-shell");
    resetDeckBtn?.addEventListener("pointerdown", beginSettingsResetHold);
    resetDeckBtn?.addEventListener("pointerup", cancelSettingsResetHold);
    resetDeckBtn?.addEventListener("pointercancel", cancelSettingsResetHold);
    resetDeckBtn?.addEventListener("pointerleave", cancelSettingsResetHold);
  }

  function renderDeckState() {
    renderDeckStateInto(getRenderHost("deck-body"));
  }

  function renderHelp() {
    const host = getRenderHost("help-body");
    if (!host) return;
    host.innerHTML = `
      <div class="rules-strip">
        <div class="rule-chip"><strong>A</strong><span>Aces are low. Kings are high.</span></div>
        <div class="rule-chip"><strong>=</strong><span>Ties are safe either way.</span></div>
        <div class="rule-chip"><strong>±</strong><span>Use a Nudge to change the face-up card before you guess.</span></div>
      </div>
      <div class="fixed-card help-copy-grid">
        <section><h3>Clear the deck</h3><p>Guess whether the next card is higher or lower. A wrong guess ends the run unless something saves you. The grid shows the cards you’ve found.</p></section>
        <section><h3>Fill the stars</h3><p>Start with a Power. Correct guesses fill the stars and earn you a choice of Cheats. Tap one to preview it, then Collect. Hold a Cheat in your hand to see what it does.</p></section>
        <section><h3>Build your collection</h3><p>Look for gold NEW stickers on your finds. Open each one in Collection to see its details. Earn one crown per deck and one for the Daily. Clear Black to earn the rarest crown. Unlock card backs at milestones or buy them with XP.</p></section>
        <section><h3>Daily</h3><p>Everyone plays the same deck. Try Normal first to unlock Hard for that day.</p></section>
        <section class="keyboard-help"><h3>Keyboard</h3><p>Press ↑ for Higher or ↓ for Lower.</p></section>
      </div>`;
  }

  function isRunExitConfirmationNeeded() {
    if (app.view !== "play") return false;
    const isVisible = (el) => !!(
      el &&
      !el.hidden &&
      el.getAttribute("aria-hidden") !== "true" &&
      getComputedStyle(el).display !== "none" &&
      getComputedStyle(el).visibility !== "hidden"
    );
    if (isVisible(document.getElementById("higher-btn")) || isVisible(document.getElementById("lower-btn"))) return true;
    if (isVisible(document.getElementById("restart-btn"))) return false;
    try {
      return typeof state === "object" && !!state && !state.gameOver && !!state.current;
    } catch {
      return false;
    }
  }

  function exitRunToHome() {
    closeShellMenu();
    discardOverlayHistoryEntry();
    closeOverlay(false, { useHistory: false });
    window.skipAutoSnapshot = true;
    if (typeof state !== "undefined" && state.runMode === "daily") saveActiveDaily();
    else if (typeof clearGameStateSnapshot === "function") clearGameStateSnapshot();
    // A new document retires the old game timers and overlays.
    window.location.replace(buildUrl("home"));
  }

  window.appShellExitRun = exitRunToHome;

  function requestHomeNavigation() {
    closeShellMenu();
    if (app.view === "home") return;
    if (isRunExitConfirmationNeeded()) {
      openOverlay("confirm-exit");
      return;
    }
    discardOverlayHistoryEntry();
    closeOverlay(false, { useHistory: false });
    navigate("home");
  }

  function requestRunExit() {
    closeShellMenu();
    if (isRunExitConfirmationNeeded()) {
      openOverlay("confirm-exit");
      return;
    }
    exitRunToHome();
  }

  document.getElementById("home-play-btn")?.addEventListener("click", () => navigate("setup"));
  document.getElementById("home-daily-btn")?.addEventListener("click", () => navigate("daily", { date: getTodayKey() }));
  document.getElementById("home-collection-btn")?.addEventListener("click", event => {
    const type = event.currentTarget.dataset.firstNew;
    navigate("collection", type ? {type} : {});
  });
  topCrownsEl?.addEventListener("click", event => {
    if (app.view === "home" && event.target.closest(".crown-link")) navigate("collection", {type:"crown"});
  });
  homeBtn?.addEventListener("click", requestHomeNavigation);
  document.getElementById("top-shop-btn")?.addEventListener("click", () => openOverlay("shop"));
  document.getElementById("top-profile-btn")?.addEventListener("click", () => openOverlay("profile", { tab: "stats" }));
  menuBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleShellMenu();
  });
  document.getElementById("menu-help-btn")?.addEventListener("click", () => openOverlay("help"));
  document.getElementById("menu-scores-btn")?.addEventListener("click", () => openOverlay("scores"));
  document.getElementById("menu-settings-btn")?.addEventListener("click", () => openOverlay("settings"));
  document.getElementById("menu-exit-btn")?.addEventListener("click", requestRunExit);
  shellMenuBackdrop?.addEventListener("click", closeShellMenu);
  document.getElementById("shell-modal-backdrop")?.addEventListener("click", () => closeOverlay());
  document.getElementById("shell-modal-close")?.addEventListener("click", () => closeOverlay());
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".app-menu-wrap")) closeShellMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Tab" && modal && !modal.classList.contains("hidden")) {
      const focusable = Array.from(modal.querySelectorAll("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"))
        .filter((el) => el.getClientRects().length > 0);
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
          return;
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
          return;
        }
      }
    }
    const target = event.target;
    const isTyping = target?.matches?.("input, textarea, select, [contenteditable='true']");
    if (!isTyping && event.shiftKey) {
      const key = event.key.toLowerCase();
      if (app.view === "daily" && key === "t") {
        event.preventDefault();
        seedDailyCalendarDebugData();
        return;
      }
      if (key === "u") {
        event.preventDefault();
        unlockSetupForDebug();
        return;
      }
      if (key === "r") {
        event.preventDefault();
        resetSetupProgressForDebug();
        return;
      }
    }
    if (event.key !== "Escape") return;
    closeShellMenu();
    closeOverlay();
  });
  window.addEventListener("popstate", () => {
    if (hasOverlayHistoryEntry()) {
      openOverlay(history.state.overlay, {}, { useHistory: false });
      return;
    }
    closeOverlay(false, { useHistory: false });
    const route = routeFromLocation();
    if (route.view === app.view) {
      // Just unwinding an overlay (e.g. Collection/Deck) back onto the
      // view we never actually left - re-running renderRoute here would
      // re-init the view (e.g. restart an in-progress run).
      app.routeToken += 1;
      activateView(route.view);
      appViewsEl?.classList.remove("is-fading-out");
      return;
    }
    renderRoute(route.view, route.options);
  });

  function syncPipsEffects() {
    document.body.dataset.effects = PipsFX.reduced() ? "reduced" : "full";
    PipsFX.syncBackMotion();
    if (PipsFX.reduced()) PipsFX.clear();
  }
  syncPipsEffects();
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", syncPipsEffects);
  initializeCollectionViews();
  grantEarnedCardBacks();
  document.querySelector(".app-xp").insertAdjacentHTML("afterbegin", Pips.icon("star"));
  for (const [id, icon] of Object.entries({
    "top-shop-btn": "back", "top-profile-btn": "user", "top-menu-btn": "menu", "shell-modal-close": "close",
  })) document.getElementById(id).innerHTML = Pips.icon(icon);
  for (const [id, icon] of Object.entries({play: "play", daily: "calendar", collection: "album"})) {
    document.getElementById(`home-${id}-btn`).insertAdjacentHTML("afterbegin", Pips.icon(icon));
  }
  const initialRoute = routeFromLocation();
  history.replaceState({ view: initialRoute.view, options: initialRoute.options }, "", buildUrl(initialRoute.view, initialRoute.options));
  renderRoute(initialRoute.view, initialRoute.options);
  // Keep the home button and next challenge current after playing in another tab.
  const homeKeys = new Set([COLLECTION_VIEWED_KEY, CARD_BACK_COSMETICS_KEY, ITEM_STATS_KEY,
    DISCOVERED_CHEATS_KEY, DISCOVERED_POWERS_KEY, DISCOVERED_JOKERS_KEY, BEST_SCORES_BY_MODE_KEY,
    PROFILE_STATS_KEY, DECK_WINS_KEY, DECK_LEVEL_CLEARS_KEY, DAILY_LOCAL_KEY,
    dailyCheckpointKey("normal"), dailyCheckpointKey("hard")]);
  let homeSync;
  window.addEventListener("storage", event => {
    if (event.key && !homeKeys.has(event.key)) return;
    if (app.view === "collection" && event.key === COLLECTION_VIEWED_KEY) renderCollection();
    if (app.view !== "home" || homeSync) return;
    homeSync = requestAnimationFrame(() => {
      homeSync = null;
      if (app.view !== "home") return;
      syncCollectionButton(makeAlbum());
      refreshHomeGoal();
      refreshTopBar();
    });
  });
  window.setInterval(refreshTopBar, 750);
})();
