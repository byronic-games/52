function getDeckBackColor(deckKey) {
  const normalizedDeck = normalizeDeckKey(deckKey || "blue");
  if (normalizedDeck === "red") return "pink";
  if (normalizedDeck === "orange") return "orange";
  if (normalizedDeck === "green") return "green";
  if (normalizedDeck === "yellow") return "yellow";
  if (normalizedDeck === "black") return "black";
  return "blue";
}

let revealAnimationResetTimer = null;
let revealGameOverTimer = null;
let messageExpiryTimer = null;
let messageFadeTimer = null;
let cheatChoiceAnimationTimer = null;
let powerChoiceAnimationTimer = null;
let powerChoiceAnimationFrame = 0;
let preservePowerChoiceFlyoutUntilShellSync = false;
let powerChoiceFlyoutHomeParent = null;
let powerChoiceFlyoutHomeNextSibling = null;
let experienceBankingStartTimer = null;
let experienceBankingAnimationFrame = null;
let experiencePreviewResetTimer = null;
let lastRenderedCheatCounts = new Map();
let seenGridRenderedElement = null;
let seenGridCells = new Map();
let cheatChoiceConfirmIndex = -1;
let cheatChoiceConfirmAfter = 0;
let cheatUseLockedUntil = 0;
const CHEAT_CHOICE_CLOSE_MS = 126;
const CHEAT_CHOICE_FLY_MS = 270;
const POWER_CHOICE_CLOSE_MS = 162;
const POWER_CHOICE_FLY_MS = 288;
const CHEAT_CHOICE_CONFIRM_BUFFER_MS = 405;
const CHEAT_USE_BUFFER_MS = 378;
const REVEAL_FLIP_MS = 378;
const REVEAL_HOLD_MS = 144;
const REVEAL_SLIDE_MS = 360;
const REVEAL_FAILURE_HOLD_MS = 162;
const FAST_REVEAL_FLIP_MS = 210;
const FAST_REVEAL_HOLD_MS = 48;
const FAST_REVEAL_SLIDE_MS = 170;
const FAST_REVEAL_FAILURE_HOLD_MS = 96;
const EXPERIENCE_BANKING_BEAT_MS = 430;
const EXPERIENCE_CARD_STAGGER_MS = 82;
const EXPERIENCE_CARD_FLIGHT_MS = 560;
const EXPERIENCE_DECK_CLEAR_BONUS = 100;
const EXPERIENCE_UNUSED_CHEAT_BONUS = 20;
const EXPERIENCE_UNUSED_CHEAT_STAGGER_MS = 250;
const EXPERIENCE_CARD_MILESTONES = Object.freeze([
  { count: 13, bonus: 10 },
  { count: 26, bonus: 25 },
  { count: 39, bonus: 50 },
]);
let feedbackAudioContext = null;

function shouldUseReducedEffects() {
  return loadEffectsPreference() === "reduced" || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
}

function applyEffectsPreference() {
  const reduced = shouldUseReducedEffects();
  document.body.dataset.effects = reduced ? "reduced" : "full";
  PipsFX.syncBackMotion();
  if (reduced) PipsFX.endPlay();
  if (reduced && state?.experienceBanking) completeExperienceBankingAnimation({ fade: false });
  document.body.dataset.fastReveal = loadFastRevealEnabled() ? "true" : "false";
}

window.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change", applyEffectsPreference);

function getRevealTiming() {
  if (shouldUseReducedEffects()) {
    return { flip: 1, hold: 1, slide: 1, failureHold: 1 };
  }
  if (loadFastRevealEnabled()) {
    return {
      flip: FAST_REVEAL_FLIP_MS,
      hold: FAST_REVEAL_HOLD_MS,
      slide: FAST_REVEAL_SLIDE_MS,
      failureHold: FAST_REVEAL_FAILURE_HOLD_MS,
    };
  }
  return {
    flip: REVEAL_FLIP_MS,
    hold: REVEAL_HOLD_MS,
    slide: REVEAL_SLIDE_MS,
    failureHold: REVEAL_FAILURE_HOLD_MS,
  };
}

function getFeedbackAudioContext() {
  if (feedbackAudioContext) return feedbackAudioContext;
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) return null;
  try {
    feedbackAudioContext = new AudioContextCtor();
  } catch (_) {
    return null;
  }
  return feedbackAudioContext;
}

function playFeedbackSound(kind) {
  if (!loadSoundEnabled()) return;
  const context = getFeedbackAudioContext();
  if (!context) return;
  if (context.state === "suspended") context.resume().catch(() => {});

  const tones = {
    guess: [[420, 0.045, "sine"]],
    nudge: [[560, 0.055, "triangle"]],
    correct: [[620, 0.06, "sine"], [820, 0.08, "sine", 0.055]],
    wrong: [[170, 0.12, "sawtooth"]],
    victory: [[523, 0.07, "sine"], [659, 0.07, "sine", 0.075], [784, 0.11, "sine", 0.15]],
  };
  const sequence = tones[kind] || [];
  const startAt = context.currentTime;
  sequence.forEach(([frequency, duration, type, delay = 0]) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = startAt + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.045, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.015);
  });
}

function triggerInteractionFeedback(kind) {
  playFeedbackSound(kind);
  if (!loadHapticsEnabled() || typeof navigator.vibrate !== "function") return;
  const patterns = {
    guess: 8,
    nudge: 10,
    correct: [10, 28, 12],
    wrong: [28, 32, 44],
    victory: [12, 34, 12, 34, 24],
  };
  const pattern = patterns[kind];
  if (pattern) navigator.vibrate(pattern);
}

// Effects live outside the card DOM, which is rebuilt during a flip.
function animateGameplayAccent(el, frames, duration, onFinish = () => el.remove()) {
  if (typeof el.animate !== "function") {
    window.setTimeout(onFinish, duration);
    return;
  }
  const animation = el.animate(frames, { duration, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" });
  animation.finished.then(() => { animation.cancel(); onFinish(); }, onFinish);
}

function createGameplayAccent(className, rect, text = "") {
  const el = document.createElement("div");
  el.className = `gameplay-accent ${className}`;
  el.setAttribute("aria-hidden", "true");
  el.textContent = text;
  Object.assign(el.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.appendChild(el);
  return el;
}

function playRescueAccent(pending) {
  if (!pending.rescue || shouldUseReducedEffects()) return;
  const card = document.getElementById("current-card");
  const target = document.getElementById("reveal-overlay");
  if (!card || !target) return;
  const rect = (target.closest(".card-slot") || target).getBoundingClientRect();
  const {flip, hold} = getRevealTiming();
  const duration = flip / 2 + hold;
  const ring = createGameplayAccent("rescue-accent", rect);
  animateGameplayAccent(ring, [
    { opacity: 0, transform: "scale(.94)" },
    { opacity: 1, transform: "scale(1.045)", offset: .58 },
    { opacity: 1, transform: "scale(1)", offset: .91 },
    { opacity: 0, transform: "scale(1.04)" },
  ], duration);

  const {power} = pending.rescue;
  const item = PipsFeedback.rescueItem(pending.rescue);
  const badge = card.querySelector(`[data-badge="${CSS.escape(item)}"]`);
  const source = (power && getPowerChoiceFlightTargetRect(power)) || badge?.getBoundingClientRect();
  const from = card.getBoundingClientRect();
  const x = source ? source.left + source.width / 2 : from.left + 16;
  const y = source ? source.top + source.height / 2 : from.bottom - 12;
  if (badge && !power) badge.style.visibility = "hidden";
  const token = createGameplayAccent("rescue-token", {left:x-14, top:y-14, width:28, height:28});
  token.innerHTML = item ? PipsItem.draw(item) : Pips.icon("star");
  const dx = rect.left + 15 - x;
  const dy = rect.bottom - 13 - y;
  animateGameplayAccent(token, [
    { transform: "scale(1)" },
    { transform: `translate(${dx*.5}px,${dy*.5-22}px) rotate(-15deg) scale(1.45)`, offset: .39 },
    { transform: `translate(${dx}px,${dy}px) rotate(8deg) scale(1.8)`, offset: .78 },
    { transform: `translate(${dx}px,${dy}px) rotate(0deg) scale(1.4)`, opacity: 1, offset: .94 },
    { transform: `translate(${dx}px,${dy}px) scale(.7)`, opacity: 0 },
  ], duration);
}

function playRevealGridAccent(pending) {
  if (pending.outcome !== "correct" || !pending.revealCard || isJokerCard(pending.revealCard)) return;
  const cell = seenGridCells.get(pending.revealCard.id);
  const source = document.getElementById("current-card");
  if (!cell || !source || cell.dataset.seen !== "true") return;
  const stamp = () => {
    if (!cell.isConnected || cell.dataset.seen !== "true") return;
    animateGameplayAccent(cell, shouldUseReducedEffects() ? [
      { outline: "2px solid #fde68a" }, { outline: "0px solid transparent" },
    ] : [
      { transform: "scale(1.22)", filter: "brightness(1.7)" },
      { transform: "scale(.94)", offset: .65 },
      { transform: "scale(1)", filter: "brightness(1)" },
    ], 220, () => {});
  };
  if (shouldUseReducedEffects()) { stamp(); return; }
  const from = source.getBoundingClientRect();
  const to = cell.getBoundingClientRect();
  const size = 24;
  const left = from.left + from.width / 2 - size / 2;
  const top = from.top + from.height / 2 - size / 2;
  const token = createGameplayAccent("grid-suit-trail", { left, top, width: size, height: size });
  token.innerHTML = Pips.suitIcon(pending.revealCard.suit);
  const dx = to.left + to.width / 2 - size / 2 - left;
  const dy = to.top + to.height / 2 - size / 2 - top;
  animateGameplayAccent(token, [
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * .5}px,${dy * .4}px) scale(1.2)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px,${dy}px) scale(.5)`, opacity: 0 },
  ], loadFastRevealEnabled() ? 160 : 300, () => { token.remove(); stamp(); });
}

function renderCheatProgress() {
  const meter = document.getElementById("cheat-progress");
  if (!meter) return;
  const threshold = getCheatRewardThreshold();
  meter.hidden = normalizeDeckKey(state.currentDeckKey) === "black" || !state.current ||
    (state.gameOver && !isRevealConcealed()) || threshold >= 999;
  if (meter.hidden) return;
  const pending = state.pendingRevealAnimation;
  const rewardReady = !!pending?.cheatRewardEarned && !!pending.messageReleased;
  const value = Math.min(threshold, Math.max(0, pending && !pending.messageReleased
    ? pending.cheatProgressBefore : rewardReady ? threshold : state.streak || 0));
  meter.setAttribute("aria-valuemax", String(threshold));
  meter.setAttribute("aria-valuenow", String(value));
  meter.setAttribute("aria-valuetext", rewardReady ? "Cheat earned" : `${threshold - value} correct reveals until next Cheat`);
  meter.title = rewardReady ? "Cheat earned!" : `Next Cheat: ${value}/${threshold} correct reveals`;
  if (meter.childElementCount !== threshold) {
    meter.style.setProperty("--stars", threshold);
    meter.innerHTML = Pips.icon("star").repeat(threshold);
  }
  Array.from(meter.children).forEach((segment, index) => {
    segment.classList.toggle("is-filled", index < value);
  });
  if (rewardReady && !meter.classList.contains("is-ready")) PipsFX.burst(meter, "hit", "gold");
  meter.classList.toggle("is-ready", rewardReady);
}

function clearPendingRevealTimers() {
  if (revealAnimationResetTimer) {
    clearTimeout(revealAnimationResetTimer);
    revealAnimationResetTimer = null;
  }
  if (revealGameOverTimer) {
    clearTimeout(revealGameOverTimer);
    revealGameOverTimer = null;
  }
}

function clearPendingCheatChoiceTimer() {
  if (cheatChoiceAnimationTimer) {
    clearTimeout(cheatChoiceAnimationTimer);
    cheatChoiceAnimationTimer = null;
  }
}

function clearPendingPowerChoiceTimer() {
  if (powerChoiceAnimationTimer) {
    clearTimeout(powerChoiceAnimationTimer);
    powerChoiceAnimationTimer = null;
  }
  if (powerChoiceAnimationFrame) {
    cancelAnimationFrame(powerChoiceAnimationFrame);
    powerChoiceAnimationFrame = 0;
  }
}

function canUseHoverTooltips() {
  return window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches === true;
}

function sanitizeRevealEffectId(effectId) {
  return String(effectId || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function getRevealEffectClass(effectId) {
  const safeId = sanitizeRevealEffectId(effectId);
  return safeId ? `reveal-effect-${safeId}` : "";
}

function removeRevealStateClasses(el) {
  if (!el) return;
  const effectClasses = Array.from(el.classList).filter((name) => name.startsWith("reveal-effect-"));
  if (effectClasses.length) {
    el.classList.remove(...effectClasses);
  }
  el.classList.remove(
    "reveal-flip",
    "reveal-flip-out",
    "reveal-flip-in",
    "reveal-flip-180",
    "reveal-promote",
    "reveal-settle",
    "reveal-fail",
    "reveal-slide-over"
  );
  el.style.removeProperty("--reveal-slide-x");
  el.style.removeProperty("--reveal-slide-y");
}

function getPreservedTutorialFocusClass(el) {
  return el?.classList?.contains("tutorial-focus-target") ? " tutorial-focus-target" : "";
}

function setRevealOverlayHidden(hidden) {
  const overlayEl = document.getElementById("reveal-overlay");
  if (!overlayEl) return;
  overlayEl.classList.toggle("hidden", !!hidden);
  overlayEl.setAttribute("aria-hidden", hidden ? "true" : "false");
  if (hidden) {
    overlayEl.innerHTML = "";
  }
}

function renderRevealOverlayCard(pending, showFace) {
  const overlayEl = document.getElementById("reveal-overlay");
  if (!overlayEl || !pending?.revealCard) return null;

  const revealCard = pending.revealCard;
  const revealStatus = getCardBackStatus(revealCard.id);
  const storedTemporaryValue = typeof getTemporaryCardValue === "function"
    ? getTemporaryCardValue(revealCard)
    : null;
  const revealValue = Number.isFinite(pending.revealEffectiveValue)
    ? pending.revealEffectiveValue
    : Number.isFinite(storedTemporaryValue)
      ? storedTemporaryValue
      : revealCard.value;
  const revealIsTemp = !!pending.revealIsTemp || Number.isFinite(storedTemporaryValue);
  const revealIsEnchanted = !!revealStatus.enchanted || state.recentEnchantedRevealCardId === revealCard.id;
  const revealBackColor = getDeckBackColor(state.currentDeckKey || state.selectedDeckKey);

  overlayEl.innerHTML = "";
  if (showFace) {
    overlayEl.className = `reveal-overlay card-face ${isJokerCard(revealCard) ? "joker-card-face" : (isRed(revealCard) ? "red" : "black")} ${revealStatus.tornCorner ? "torn-corner-face" : ""} ${revealIsEnchanted ? "enchanted-card-face" : ""} ${revealIsTemp ? "temporary-value" : ""}`.trim();
    overlayEl.innerHTML = renderCardFaceMarkup(
      revealCard,
      revealValue,
      revealIsTemp,
      revealStatus.tornCorner,
      { isEnchanted: revealIsEnchanted }
    );
  } else {
    overlayEl.className = `reveal-overlay card-back card-back-${revealBackColor} ${revealStatus.tornCorner ? "torn-corner" : ""}`.trim();
    applyCardBackCosmeticToElement(overlayEl);
    // Turn the actual top illustration. A blink or tail flick can finish in
    // place during the flip, while a fresh back is already underneath.
    const stack = document.getElementById("face-down-deck");
    const top = stack?.firstElementChild;
    if (top?.classList.contains("pip-back") && stack.dataset.design === overlayEl.dataset.design) {
      stack.replaceChild(overlayEl.firstElementChild, top);
      overlayEl.appendChild(top);
    }
    const temporaryMark = state.temporaryCardBackMarks?.[revealCard.id] || "";
    if (temporaryMark) {
      const mark = document.createElement("div");
      mark.className = "temporary-card-back-mark";
      mark.innerText = temporaryMark;
      overlayEl.appendChild(mark);
    }
    if (revealStatus.tornCorner) {
      const tear = document.createElement("div");
      tear.className = "tear-mark-back";
      overlayEl.appendChild(tear);
    }
  }

  overlayEl.classList.remove("hidden");
  overlayEl.setAttribute("aria-hidden", "false");
  return overlayEl;
}

function finalizePendingReveal(pending) {
  const currentCardEl = document.getElementById("current-card");
  const faceDownDeckEl = document.getElementById("face-down-deck");
  const overlayEl = document.getElementById("reveal-overlay");
  removeRevealStateClasses(currentCardEl);
  removeRevealStateClasses(faceDownDeckEl);
  removeRevealStateClasses(overlayEl);
  setRevealOverlayHidden(true);

  if (pending.outcome === "correct") {
    if (pending.initialDeal && pending.revealCard) {
      state.current = pending.revealCard;
      const dealtIndex = Array.isArray(state.deck)
        ? state.deck.findIndex((card) => card?.id === pending.revealCard?.id)
        : -1;
      state.index = dealtIndex >= 0 ? dealtIndex : 0;
    }
    markCardSeen(pending.revealCard);
    if (state.seenCardIds instanceof Set) {
      awardExperienceMilestonesForFoundCount(state.seenCardIds.size);
    }
  }

  if (pending.triggerGameOver && state.gameOver) {
    state.gameOverDisplayCards = {
      leftCard: pending.fromCard || null,
      leftEffectiveValue: Number.isFinite(pending.fromEffectiveValue) ? pending.fromEffectiveValue : pending.fromCard?.value ?? null,
      leftIsTemp: !!pending.fromIsTemp,
      rightCard: pending.revealCard || null,
      rightEffectiveValue: Number.isFinite(pending.revealEffectiveValue) ? pending.revealEffectiveValue : pending.revealCard?.value ?? null,
      rightIsTemp: !!pending.revealIsTemp,
    };
  } else {
    state.gameOverDisplayCards = null;
    const feedbackEffect = pending.feedbackEffect || pending.outcome;
    if (feedbackEffect === "correct" || feedbackEffect === "wrong") {
      if (typeof setCurrentCardFeedback === "function") setCurrentCardFeedback(feedbackEffect);
      if (feedbackEffect === "wrong" && typeof flashGameShell === "function") {
        flashGameShell(feedbackEffect);
      }
    }
  }

  if (pending.clearSuitedAndBootedOnFinalize) {
    state.suitedAndBootedArmed = false;
    state.suitedAndBootedSuit = "";
  }

  if (state.pendingRevealAnimation && state.pendingRevealAnimation.id === pending.id) {
    state.pendingRevealAnimation = null;
  }

  if (pending.initialDeal && state.powerChoiceRevealPending && typeof revealPowerChoiceAfterOpeningDeal === "function") {
    revealPowerChoiceAfterOpeningDeal();
  }

  if (pending.triggerGameOver && state.gameOver) {
    clearGameOverEffects();
    revealGameOverTimer = setTimeout(() => {
      triggerGameOverEffect(pending.gameOverDetail || "");
      revealGameOverTimer = null;
    }, 40);
  }

  render();
  playRevealGridAccent(pending);
}

function setRevealSlideOffset(revealingDeckEl, currentCardEl) {
  if (!revealingDeckEl || !currentCardEl) return;

  const revealRect = revealingDeckEl.getBoundingClientRect();
  const currentRect = currentCardEl.getBoundingClientRect();
  const deltaX = currentRect.left - revealRect.left;
  const deltaY = currentRect.top - revealRect.top;

  revealingDeckEl.style.setProperty("--reveal-slide-x", `${deltaX}px`);
  revealingDeckEl.style.setProperty("--reveal-slide-y", `${deltaY}px`);
}

function playPendingCardRevealAnimation() {
  const pending = state.pendingRevealAnimation;
  if (!pending) return;

  const currentCardEl = document.getElementById("current-card");
  const faceDownDeckEl = document.getElementById("face-down-deck");
  const overlayEl = document.getElementById("reveal-overlay");
  if (!currentCardEl || !faceDownDeckEl || !overlayEl) return;
  const effectClass = getRevealEffectClass(pending.effectId);
  const timing = getRevealTiming();

  if (pending.phase === "revealing") {
    if (pending.started) return;

    pending.started = true;
    pending.revealSwapDone = false;
    clearPendingRevealTimers();
    clearGameOverEffects();
    removeRevealStateClasses(currentCardEl);
    removeRevealStateClasses(faceDownDeckEl);
    removeRevealStateClasses(overlayEl);
    const halfFlipMs = Math.max(1, Math.floor(timing.flip / 2));
    const revealingOverlayEl = renderRevealOverlayCard(pending, false);
    if (!revealingOverlayEl) return;
    revealingOverlayEl.style.animation = "none";
    void revealingOverlayEl.offsetWidth;
    revealingOverlayEl.style.animation = "";
    revealingOverlayEl.classList.add("reveal-flip-out");
    if (effectClass) revealingOverlayEl.classList.add(effectClass);

    revealAnimationResetTimer = setTimeout(() => {
      revealAnimationResetTimer = null;
      if (!state.pendingRevealAnimation || state.pendingRevealAnimation.id !== pending.id) return;
      state.pendingRevealAnimation.revealSwapDone = true;
      const flipInOverlayEl = renderRevealOverlayCard(pending, true);
      if (flipInOverlayEl) {
        removeRevealStateClasses(flipInOverlayEl);
        flipInOverlayEl.style.animation = "none";
        void flipInOverlayEl.offsetWidth;
        flipInOverlayEl.style.animation = "";
        flipInOverlayEl.classList.add("reveal-flip-in");
        if (effectClass) flipInOverlayEl.classList.add(effectClass);
        playRescueAccent(pending);
        if (!pending.initialDeal) {
          const kind = pending.outcome === "wrong" ? "miss" : pending.cheatRewardEarned ? "streak" : "hit";
          PipsFX.burst(faceDownDeckEl, kind, pending.rescue ? "guard" : isJokerCard(pending.revealCard) ? "joker" : "");
        }
      }

      revealAnimationResetTimer = setTimeout(() => {
        revealAnimationResetTimer = null;
        if (!state.pendingRevealAnimation || state.pendingRevealAnimation.id !== pending.id) return;
        state.pendingRevealAnimation.phase = pending.outcome === "correct" ? "sliding" : "finishing";
        state.pendingRevealAnimation.messageReleased = true;
        state.pendingRevealAnimation.messageJustReleased = true;
        state.pendingRevealAnimation.started = false;
        if (pending.victoryTitle) triggerVictoryEffect(pending.victoryTitle);
        render();
      }, halfFlipMs + timing.hold);
    }, halfFlipMs);
    return;
  }

  if (pending.phase === "sliding") {
    if (pending.started) return;

    pending.started = true;
    clearPendingRevealTimers();
    removeRevealStateClasses(overlayEl);
    const slidingDeckEl = renderRevealOverlayCard(pending, true);
    const slidingCurrentEl = document.getElementById("current-card");
    if (!slidingDeckEl || !slidingCurrentEl) return;
    setRevealSlideOffset(slidingDeckEl, slidingCurrentEl);
    slidingDeckEl.style.animation = "none";
    void slidingDeckEl.offsetWidth;
    slidingDeckEl.style.animation = "";
    slidingDeckEl.classList.add("reveal-slide-over");
    if (effectClass) slidingDeckEl.classList.add(effectClass);

    revealAnimationResetTimer = setTimeout(() => {
      revealAnimationResetTimer = null;
      if (!state.pendingRevealAnimation || state.pendingRevealAnimation.id !== pending.id) return;
      finalizePendingReveal(pending);
    }, timing.slide + 30);
    return;
  }

  if (pending.phase !== "finishing" || pending.started) return;

  pending.started = true;
  clearPendingRevealTimers();
  removeRevealStateClasses(overlayEl);
  const finishingOverlayEl = renderRevealOverlayCard(pending, true);
  if (effectClass) {
    finishingOverlayEl?.classList.add(effectClass);
  }

  revealAnimationResetTimer = setTimeout(() => {
    revealAnimationResetTimer = null;
    if (!state.pendingRevealAnimation || state.pendingRevealAnimation.id !== pending.id) return;
    finalizePendingReveal(pending);
  }, getRevealTiming().failureHold);
}

function getStoredExperienceValue() {
  if (Number.isFinite(Number(state.experience))) {
    return Math.max(0, Math.floor(Number(state.experience)));
  }
  return typeof loadExperience === "function" ? loadExperience() : 0;
}

function getDisplayedExperienceValue() {
  if (state.experienceBanking && Number.isFinite(Number(state.displayExperience))) {
    return Math.max(0, Math.floor(Number(state.displayExperience)));
  }
  if (
    Number.isFinite(Number(state.experiencePreviewUntil)) &&
    Date.now() < Number(state.experiencePreviewUntil) &&
    Number.isFinite(Number(state.displayExperience))
  ) {
    return Math.max(0, Math.floor(Number(state.displayExperience)));
  }
  return getStoredExperienceValue();
}

function getExperienceCounterTarget() {
  const shellEl = document.getElementById("top-experience-value");
  if (shellEl) {
    return {
      el: shellEl,
      wrap: shellEl.closest(".app-xp") || shellEl,
      hideWhenDisabled: false,
    };
  }

  const xpEl = document.getElementById("experience-value");
  return {
    el: xpEl,
    wrap: document.getElementById("header-experience"),
    hideWhenDisabled: true,
  };
}

function renderExperienceCounter(pop = false) {
  const { el: xpEl, wrap: xpWrap, hideWhenDisabled } = getExperienceCounterTarget();
  if (!xpEl || !xpWrap) return;

  const enabled = typeof loadExperienceDisplayEnabled !== "function" || loadExperienceDisplayEnabled();
  if (hideWhenDisabled) {
    xpWrap.hidden = !enabled;
    xpWrap.setAttribute("aria-hidden", enabled ? "false" : "true");
  }
  state.experience = typeof loadExperience === "function" ? loadExperience() : getStoredExperienceValue();
  if (!enabled) {
    xpWrap.classList.remove("xp-pop");
    setAnimatedText(xpEl, state.experience);
    return;
  }

  setAnimatedText(xpEl, getDisplayedExperienceValue());
  if (pop) {
    xpWrap.classList.remove("xp-pop");
    void xpWrap.offsetWidth;
    xpWrap.classList.add("xp-pop");
  }
}

function clearExperienceBankingTimers() {
  if (experienceBankingStartTimer) {
    clearTimeout(experienceBankingStartTimer);
    experienceBankingStartTimer = null;
  }
  if (experienceBankingAnimationFrame) {
    cancelAnimationFrame(experienceBankingAnimationFrame);
    experienceBankingAnimationFrame = null;
  }
  if (experiencePreviewResetTimer) {
    clearTimeout(experiencePreviewResetTimer);
    experiencePreviewResetTimer = null;
  }
}

function getRunExperienceReward() {
  const foundCount = state.seenCardIds instanceof Set ? state.seenCardIds.size : 0;
  const scoreCount = typeof getRunScoreFromCorrectAnswers === "function"
    ? getRunScoreFromCorrectAnswers(state.correctAnswers)
    : 0;
  return Math.min(52, Math.max(foundCount, scoreCount));
}

function getDeckCompletionExperienceBonus() {
  return state.gameOver && state.deckCleared ? EXPERIENCE_DECK_CLEAR_BONUS : 0;
}

function finishExperienceBanking(banking, pop = false) {
  const isPreview = !!banking?.preview;
  state.displayExperience = banking.finalValue;
  state.experience = isPreview ? getStoredExperienceValue() : banking.finalValue;
  state.experienceBanking = null;
  state.experienceBankedCardIds = new Set();
  document.querySelectorAll("#seen-grid .xp-banked-source").forEach(cell => cell.classList.remove("xp-banked-source"));

  if (isPreview) {
    state.experiencePreviewUntil = Date.now() + 1600;
    renderExperienceCounter(pop);
    window.setTimeout(flushPendingExperienceBonusesIfReady, 120);
    experiencePreviewResetTimer = setTimeout(() => {
      experiencePreviewResetTimer = null;
      if (Date.now() < Number(state.experiencePreviewUntil || 0)) return;
      state.displayExperience = null;
      state.experiencePreviewUntil = 0;
      renderExperienceCounter(false);
    }, 1620);
    return;
  }

  if (banking?.persistOnFinish && typeof saveExperience === "function") {
    state.displayExperience = saveExperience(banking.finalValue);
    state.experience = state.displayExperience;
  }

  state.experiencePreviewUntil = 0;
  renderExperienceCounter(pop);
  window.setTimeout(flushPendingExperienceBonusesIfReady, 120);
}

function getExperienceMilestoneSet() {
  if (state.experienceMilestonesAwarded instanceof Set) return state.experienceMilestonesAwarded;
  state.experienceMilestonesAwarded = new Set(Array.isArray(state.experienceMilestonesAwarded) ? state.experienceMilestonesAwarded : []);
  return state.experienceMilestonesAwarded;
}

function experienceBonusIsBlockedByChoiceFlow() {
  return !!(
    state.pauseForCheat ||
    state.cheatChoiceAnimating ||
    state.powerChoiceAnimating ||
    (Array.isArray(state.pendingCheatOptions) && state.pendingCheatOptions.length > 0) ||
    (Array.isArray(state.pendingPowerOptions) && state.pendingPowerOptions.length > 0)
  );
}

function queueExperienceBonus(amount, options = {}) {
  if (!Array.isArray(state.pendingExperienceBonuses)) {
    state.pendingExperienceBonuses = [];
  }
  state.pendingExperienceBonuses.push({
    amount: Math.max(0, Math.floor(Number(amount) || 0)),
    type: options.type || "milestone_bonus",
    animate: options.animate !== false,
    allowDevPreview: !!options.allowDevPreview,
    persist: options.persist !== false,
    sourceCheatIds: Array.isArray(options.sourceCheatIds) ? options.sourceCheatIds : [],
    unitValue: Math.max(1, Math.floor(Number(options.unitValue) || 1)),
  });
}

function flushPendingExperienceBonusesIfReady() {
  if (!Array.isArray(state.pendingExperienceBonuses) || state.pendingExperienceBonuses.length === 0) return false;
  if (experienceBonusIsBlockedByChoiceFlow() || state.experienceBanking) return false;

  const nextBonus = state.pendingExperienceBonuses.shift();
  awardExperienceBonus(nextBonus.amount, nextBonus);
  return true;
}

function awardOrQueueExperienceBonus(amount, options = {}) {
  if (experienceBonusIsBlockedByChoiceFlow() || state.experienceBanking) {
    queueExperienceBonus(amount, options);
    return true;
  }
  return awardExperienceBonus(amount, options);
}

function awardExperienceBonus(amount, options = {}) {
  const bonus = Math.max(0, Math.floor(Number(amount) || 0));
  if (bonus <= 0) return false;

  const devPreview = !!options.allowDevPreview && typeof isDevModeRun === "function" && isDevModeRun();
  if (typeof isDevModeRun === "function" && isDevModeRun() && !devPreview) return false;

  if (experiencePreviewResetTimer) {
    clearTimeout(experiencePreviewResetTimer);
    experiencePreviewResetTimer = null;
  }

  if (state.experienceBanking) {
    completeExperienceBankingAnimation({ fade: false });
  }

  const startValue = typeof loadExperience === "function" ? loadExperience() : getStoredExperienceValue();
  const finalValue = startValue + bonus;
  const displayEnabled = typeof loadExperienceDisplayEnabled !== "function" || loadExperienceDisplayEnabled();
  const shouldPersist = options.persist !== false && !devPreview;

  if (!displayEnabled || shouldUseReducedEffects() || options.animate === false) {
    if (shouldPersist && typeof saveExperience === "function") {
      state.experience = saveExperience(finalValue);
    } else {
      state.experience = getStoredExperienceValue();
    }
    state.displayExperience = null;
    state.experienceBanking = null;
    state.experiencePreviewUntil = 0;
    renderExperienceCounter(false);
    window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
    return true;
  }

  state.displayExperience = startValue;
  state.experienceBanking = {
    type: options.type || "milestone_bonus",
    active: true,
    gained: bonus,
    startValue,
    finalValue,
    delivered: 0,
    launched: 0,
    cards: [],
    startedAt: 0,
    preview: !shouldPersist,
    persistOnFinish: shouldPersist,
    sourceCheatIds: Array.isArray(options.sourceCheatIds) ? options.sourceCheatIds : [],
    unitValue: Math.max(1, Math.floor(Number(options.unitValue) || 1)),
  };
  renderExperienceCounter(false);
  startExperienceBankingAnimation();
  return true;
}

function awardUnusedCheatExperienceForRunEnd() {
  if (state.unusedCheatExperienceAwarded) return false;
  if (getDeckCompletionExperienceBonus() <= 0) return false;
  const cheatIds = Array.isArray(state.cheats)
    ? state.cheats
        .map((cheat) => cheat?.id)
        .filter((id) => id && id !== "nudge_up" && id !== "nudge_down")
    : [];
  if (!cheatIds.length) return false;

  state.unusedCheatExperienceAwarded = true;
  return awardOrQueueExperienceBonus(cheatIds.length * EXPERIENCE_UNUSED_CHEAT_BONUS, {
    type: "unused_cheats_bonus",
    animate: true,
    allowDevPreview: true,
    persist: !(typeof isDevModeRun === "function" && isDevModeRun()),
    sourceCheatIds: cheatIds,
    unitValue: EXPERIENCE_UNUSED_CHEAT_BONUS,
  });
}

function awardExperienceMilestonesForFoundCount(foundCount) {
  const count = Math.max(0, Math.floor(Number(foundCount) || 0));
  if (count <= 0) return;

  const awarded = getExperienceMilestoneSet();
  EXPERIENCE_CARD_MILESTONES.forEach((milestone) => {
    const milestoneKey = String(milestone.count);
    if (count < milestone.count || awarded.has(milestoneKey)) return;
    awarded.add(milestoneKey);
    awardOrQueueExperienceBonus(milestone.bonus, {
      type: "milestone_bonus",
      animate: true,
      allowDevPreview: true,
      persist: !(typeof isDevModeRun === "function" && isDevModeRun()),
    });
  });
}

function completeExperienceBankingAnimation(options = {}) {
  const banking = state.experienceBanking;
  const hadPendingStart = !!experienceBankingStartTimer;
  clearExperienceBankingTimers();
  if (!banking && hadPendingStart && state.gameOver && !state.experienceAwardedForRun) {
    awardExperienceForCurrentRun({ animate: false, pulse: false });
    return true;
  }
  if (!banking) return false;

  finishExperienceBanking(banking, false);

  const clones = Array.from(document.querySelectorAll(".xp-fly-card, .xp-bonus-fly, .xp-cheat-fly"));
  clones.forEach((clone) => {
    if (options.fade !== false) {
      clone.classList.add("is-fading");
      window.setTimeout(() => clone.remove(), 170);
    } else {
      clone.remove();
    }
  });
  return true;
}

function awardExperienceForCurrentRun(options = {}) {
  const devPreview = !!options.allowDevPreview && typeof isDevModeRun === "function" && isDevModeRun();
  if (state.experienceAwardedForRun || (typeof isDevModeRun === "function" && isDevModeRun() && !devPreview)) return false;

  const runReward = getRunExperienceReward();
  const completionBonus = getDeckCompletionExperienceBonus();
  const gained = runReward + completionBonus;
  if (gained <= 0) return false;

  const startValue = typeof loadExperience === "function" ? loadExperience() : getStoredExperienceValue();
  const shouldPersist = options.persist !== false && !devPreview;
  const finalValue = shouldPersist && typeof saveExperience === "function"
    ? saveExperience(startValue + gained)
    : startValue + gained;

  state.experienceAwardedForRun = true;
  state.experience = finalValue;

  const displayEnabled = typeof loadExperienceDisplayEnabled !== "function" || loadExperienceDisplayEnabled();
  if (displayEnabled && !shouldUseReducedEffects() && options.animateCompletionBonus && completionBonus > 0) {
    state.displayExperience = finalValue - completionBonus;
    state.experienceBanking = {
      type: "completion_bonus",
      active: true,
      gained: completionBonus,
      startValue: finalValue - completionBonus,
      finalValue,
      delivered: 0,
      launched: 0,
      cards: [],
      startedAt: 0,
      preview: !shouldPersist,
    };
    awardUnusedCheatExperienceForRunEnd();
    renderExperienceCounter(false);
    startExperienceBankingAnimation();
    return true;
  }

  if (!options.animate || shouldUseReducedEffects()) {
    state.displayExperience = finalValue;
    state.experienceBanking = null;
    state.experienceBankedCardIds = new Set();
    renderExperienceCounter(!!options.pulse);
    awardUnusedCheatExperienceForRunEnd();
    return true;
  }

  state.displayExperience = startValue;
  state.experienceBanking = {
    active: true,
    gained,
    startValue,
    finalValue,
    delivered: 0,
    launched: 0,
    cards: [],
    startedAt: 0,
    preview: !shouldPersist,
  };
  awardUnusedCheatExperienceForRunEnd();
  renderExperienceCounter(false);
  if (options.delayStart) {
    experienceBankingStartTimer = setTimeout(() => {
      experienceBankingStartTimer = null;
      startExperienceBankingAnimation();
    }, EXPERIENCE_BANKING_BEAT_MS);
    return true;
  }
  startExperienceBankingAnimation();
  return true;
}

function scheduleExperienceBankingAfterGameOver() {
  if (state.experienceBanking) return;
  clearExperienceBankingTimers();
  if (state.experienceAwardedForRun || !state.gameOver) return;
  if (typeof loadExperienceDisplayEnabled === "function" && !loadExperienceDisplayEnabled()) {
    awardExperienceForCurrentRun({ animate: false, pulse: false });
    return;
  }
  awardExperienceForCurrentRun({ animate: true, delayStart: true });
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function startCompletionBonusExperienceAnimation(banking, targetX, targetY) {
  const statsEl = document.getElementById("seen-grid-stats");
  const sourceRect = statsEl?.getBoundingClientRect();
  if (!sourceRect?.width || !sourceRect?.height) {
    completeExperienceBankingAnimation({ fade: false });
    return;
  }

  const startX = sourceRect.left + sourceRect.width / 2;
  const startY = sourceRect.top + sourceRect.height / 2;
  const marker = document.createElement("div");
  marker.className = "xp-bonus-fly";
  marker.textContent = `+${banking.gained}`;
  marker.style.transform = `translate3d(${startX}px, ${startY}px, 0) translate(-50%, -50%) scale(0.72)`;
  marker.style.opacity = "0";
  document.body.appendChild(marker);

  banking.startedAt = performance.now();
  const duration = 760;
  const midpointX = (startX + targetX) / 2 + 28;
  const midpointY = (startY + targetY) / 2 - 76;

  const tick = (timestamp) => {
    const activeBanking = state.experienceBanking;
    if (!activeBanking || activeBanking !== banking) {
      marker.remove();
      experienceBankingAnimationFrame = null;
      return;
    }

    const progress = Math.min(1, (timestamp - banking.startedAt) / duration);
    const eased = easeInOutSine(progress);
    const inverse = 1 - eased;
    const centerX =
      (inverse * inverse * startX) +
      (2 * inverse * eased * midpointX) +
      (eased * eased * targetX);
    const centerY =
      (inverse * inverse * startY) +
      (2 * inverse * eased * midpointY) +
      (eased * eased * targetY);
    const scale = 0.72 + Math.sin(Math.PI * eased) * 0.22 - eased * 0.12;
    marker.style.opacity = String(progress < 0.08 ? progress / 0.08 : Math.max(0.18, 1 - eased * 0.08));
    marker.style.transform = `translate3d(${centerX}px, ${centerY}px, 0) translate(-50%, -50%) scale(${scale})`;

    if (progress >= 1) {
      marker.remove();
      banking.delivered = banking.gained;
      state.displayExperience = banking.finalValue;
      finishExperienceBanking(banking, true);
      experienceBankingAnimationFrame = null;
      return;
    }

    experienceBankingAnimationFrame = requestAnimationFrame(tick);
  };

  experienceBankingAnimationFrame = requestAnimationFrame(tick);
}

function getCheatBonusSourceRect(cheatId) {
  const escapedId = typeof CSS !== "undefined" && CSS.escape
    ? CSS.escape(String(cheatId || ""))
    : String(cheatId || "").replaceAll('"', '\\"');
  const sourceEl = document.querySelector(`#cheat-list [data-cheat-entry-id="${escapedId}"]`);
  const sourceRect = sourceEl?.getBoundingClientRect();
  if (sourceRect?.width && sourceRect?.height) {
    return { sourceEl, sourceRect };
  }

  const fallbackEl = document.getElementById("cheat-list") || document.getElementById("seen-grid-stats");
  const fallbackRect = fallbackEl?.getBoundingClientRect();
  if (fallbackRect?.width && fallbackRect?.height) {
    return { sourceEl: fallbackEl, sourceRect: fallbackRect };
  }

  return { sourceEl: null, sourceRect: null };
}

function startUnusedCheatExperienceAnimation(banking, targetX, targetY) {
  const cheatIds = Array.isArray(banking.sourceCheatIds) ? banking.sourceCheatIds.filter(Boolean) : [];
  const unitValue = Math.max(1, Number(banking.unitValue) || EXPERIENCE_UNUSED_CHEAT_BONUS);
  if (!cheatIds.length) {
    completeExperienceBankingAnimation({ fade: false });
    return;
  }

  const now = performance.now();
  const duration = 680;
  const items = cheatIds.map((cheatId, index) => {
    const { sourceEl, sourceRect } = getCheatBonusSourceRect(cheatId);
    if (!sourceRect) return null;

    const clone = sourceEl?.cloneNode(true) || document.createElement("div");
    clone.classList.add("xp-cheat-fly");
    clone.classList.remove("has-count-pulse", "is-click-pulsing", "is-consuming");
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    clone.style.width = `${sourceRect.width}px`;
    clone.style.height = `${sourceRect.height}px`;
    clone.style.opacity = "0";
    clone.style.transform = `translate3d(${sourceRect.left}px, ${sourceRect.top}px, 0) scale(1)`;
    document.body.appendChild(clone);

    const startX = sourceRect.left + sourceRect.width / 2;
    const startY = sourceRect.top + sourceRect.height / 2;
    const curveDirection = index % 2 === 0 ? 1 : -1;
    const midpointX = (startX + targetX) / 2 + curveDirection * (24 + Math.random() * 22);
    const midpointY = (startY + targetY) / 2 - (54 + Math.random() * 34);

    return {
      sourceEl,
      clone,
      startX,
      startY,
      targetX,
      targetY,
      midpointX,
      midpointY,
      width: sourceRect.width,
      height: sourceRect.height,
      startTime: now + index * EXPERIENCE_UNUSED_CHEAT_STAGGER_MS,
      delivered: false,
      launched: false,
    };
  }).filter(Boolean);

  if (!items.length) {
    completeExperienceBankingAnimation({ fade: false });
    return;
  }

  banking.cards = items;
  banking.startedAt = now;

  const tick = (timestamp) => {
    const activeBanking = state.experienceBanking;
    if (!activeBanking || activeBanking !== banking) {
      items.forEach((item) => item.clone.remove());
      experienceBankingAnimationFrame = null;
      return;
    }

    let allDelivered = true;
    items.forEach((item) => {
      if (item.delivered) return;
      allDelivered = false;
      const elapsed = timestamp - item.startTime;
      if (elapsed < 0) return;

      if (!item.launched) {
        item.launched = true;
        if (item.sourceEl?.classList) {
          item.sourceEl.classList.add("xp-cheat-source-hidden");
        }
        item.clone.style.opacity = "1";
      }

      const progress = Math.min(1, elapsed / duration);
      const eased = easeInOutSine(progress);
      const inverse = 1 - eased;
      const centerX =
        (inverse * inverse * item.startX) +
        (2 * inverse * eased * item.midpointX) +
        (eased * eased * item.targetX);
      const centerY =
        (inverse * inverse * item.startY) +
        (2 * inverse * eased * item.midpointY) +
        (eased * eased * item.targetY);
      const scale = 1 - eased * 0.76;
      const left = centerX - item.width / 2;
      const top = centerY - item.height / 2;
      item.clone.style.transform = `translate3d(${left}px, ${top}px, 0) scale(${scale})`;
      item.clone.style.opacity = String(Math.max(0.12, 1 - eased * 0.18));

      if (progress >= 1) {
        item.delivered = true;
        item.clone.remove();
        activeBanking.delivered += 1;
        state.displayExperience = Math.min(activeBanking.finalValue, activeBanking.startValue + activeBanking.delivered * unitValue);
        renderExperienceCounter(true);
      }
    });

    if (allDelivered || activeBanking.delivered >= items.length) {
      finishExperienceBanking(activeBanking, false);
      experienceBankingAnimationFrame = null;
      return;
    }

    experienceBankingAnimationFrame = requestAnimationFrame(tick);
  };

  experienceBankingAnimationFrame = requestAnimationFrame(tick);
}

function startExperienceBankingAnimation() {
  const banking = state.experienceBanking;
  const { el: targetEl } = getExperienceCounterTarget();
  if (!banking || !targetEl) {
    completeExperienceBankingAnimation({ fade: false });
    return;
  }

  const targetRect = targetEl.getBoundingClientRect();
  const targetX = targetRect.left + targetRect.width / 2;
  const targetY = targetRect.top + targetRect.height / 2;

  if (banking.type === "completion_bonus" || banking.type === "milestone_bonus") {
    startCompletionBonusExperienceAnimation(banking, targetX, targetY);
    return;
  }

  if (banking.type === "unused_cheats_bonus") {
    startUnusedCheatExperienceAnimation(banking, targetX, targetY);
    return;
  }

  const sourceCells = Array.from(document.querySelectorAll("#seen-grid .grid-cell.seen"))
    .filter((cell) => cell.getBoundingClientRect().width > 0 && cell.getBoundingClientRect().height > 0);

  if (!sourceCells.length) {
    completeExperienceBankingAnimation({ fade: false });
    return;
  }

  const shuffled = sourceCells
    .map((cell) => ({ cell, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map((entry) => entry.cell)
    .slice(0, banking.gained);
  state.experienceBankedCardIds = new Set(shuffled.map((cell) => cell.dataset.cardId).filter(Boolean));
  const now = performance.now();

  banking.cards = shuffled.map((cell, index) => {
    const rect = cell.getBoundingClientRect();
    const clone = cell.cloneNode(true);
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    const curveDirection = Math.random() < 0.5 ? -1 : 1;
    const curveAmount = curveDirection * (28 + Math.random() * 54);
    const midpointX = (startX + targetX) / 2 + curveAmount;
    const midpointY = (startY + targetY) / 2 - (32 + Math.random() * 42);

    clone.classList.add("xp-fly-card");
    clone.classList.remove("fresh");
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.opacity = "0";
    clone.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1)`;
    document.body.appendChild(clone);

    return {
      cell,
      clone,
      startX,
      startY,
      targetX,
      targetY,
      midpointX,
      midpointY,
      width: rect.width,
      height: rect.height,
      startTime: now + index * EXPERIENCE_CARD_STAGGER_MS + Math.random() * 36,
      duration: EXPERIENCE_CARD_FLIGHT_MS + Math.random() * 160,
      launched: false,
      delivered: false,
    };
  });

  banking.startedAt = now;

  const tick = (timestamp) => {
    const activeBanking = state.experienceBanking;
    if (!activeBanking) {
      experienceBankingAnimationFrame = null;
      return;
    }

    let allDelivered = true;
    activeBanking.cards.forEach((card) => {
      if (card.delivered) return;
      allDelivered = false;
      const elapsed = timestamp - card.startTime;
      if (elapsed < 0) return;

      if (!card.launched) {
        card.launched = true;
        card.cell.classList.add("xp-banked-source");
        card.clone.style.opacity = "1";
      }

      const progress = Math.min(1, elapsed / card.duration);
      const eased = easeInOutSine(progress);
      const inverse = 1 - eased;
      const centerX =
        (inverse * inverse * card.startX) +
        (2 * inverse * eased * card.midpointX) +
        (eased * eased * card.targetX);
      const centerY =
        (inverse * inverse * card.startY) +
        (2 * inverse * eased * card.midpointY) +
        (eased * eased * card.targetY);
      const scale = 1 - eased * 0.56;
      const left = centerX - card.width / 2;
      const top = centerY - card.height / 2;
      card.clone.style.transform = `translate3d(${left}px, ${top}px, 0) scale(${scale})`;
      card.clone.style.opacity = String(Math.max(0.12, 1 - eased * 0.1));

      if (progress >= 1) {
        card.delivered = true;
        card.clone.remove();
        activeBanking.delivered += 1;
        state.displayExperience = Math.min(activeBanking.finalValue, activeBanking.startValue + activeBanking.delivered);
        renderExperienceCounter(true);
      }
    });

    if (allDelivered || activeBanking.delivered >= activeBanking.gained) {
      finishExperienceBanking(activeBanking, false);
      experienceBankingAnimationFrame = null;
      return;
    }

    experienceBankingAnimationFrame = requestAnimationFrame(tick);
  };

  experienceBankingAnimationFrame = requestAnimationFrame(tick);
}

function renderScores() {
  const scoreEl = document.getElementById("score");
  const bestScoreEl = document.getElementById("best-score");
  const jokerCountEl = document.getElementById("joker-count");
  const energyCardEl = document.getElementById("header-energy-metric");
  const energyValueEl = document.getElementById("energy-value");
  const isDailyRun = state.runMode === "daily";
  const hudDeckKey = state.gameOver && !isDailyRun
    ? normalizeDeckKey(state.selectedDeckKey || loadSelectedDeck())
    : normalizeDeckKey(state.currentDeckKey || state.selectedDeckKey || loadSelectedDeck());
  const bestDeckKey = state.gameOver && !isDailyRun
    ? normalizeDeckKey(state.selectedDeckKey || loadSelectedDeck())
    : normalizeDeckKey(state.currentDeckKey || state.selectedDeckKey || loadSelectedDeck());
  const bestLevelNumber = state.gameOver && !isDailyRun
    ? normalizeLevelNumber(state.selectedLevelNumber || loadSelectedLevel())
    : normalizeLevelNumber(state.currentLevelNumber || state.selectedLevelNumber || loadSelectedLevel());

  if (!isDailyRun) {
    state.bestScore = loadBestScore(bestDeckKey, bestLevelNumber);
  }
  if (scoreEl) setAnimatedText(scoreEl, getDisplayedRunScore());
  if (bestScoreEl) setAnimatedText(bestScoreEl, `Best ${state.bestScore}`);
  renderExperienceCounter(false);
  if (jokerCountEl) {
    const showJokerCount = isJokerDeckKey(hudDeckKey);
    const remainingJokers = showJokerCount && typeof getRemainingJokerCount === "function"
      ? getRemainingJokerCount()
      : 0;
    setAnimatedText(jokerCountEl, showJokerCount ? `Jokers ${remainingJokers}` : "");
    jokerCountEl.setAttribute("aria-hidden", showJokerCount ? "false" : "true");
  }
  {
    const normalizedHudDeckKey = normalizeDeckKey(hudDeckKey);
    const showEnergyDeck =
      (typeof isEnergyDeckKey === "function" && isEnergyDeckKey(normalizedHudDeckKey)) ||
      normalizedHudDeckKey === "orange";
    const showEnergy = !state.gameOver && !!state.current && showEnergyDeck;
    if (energyCardEl) {
      energyCardEl.hidden = !showEnergy;
    }
    if (energyValueEl) {
      const nextEnergyValue = Math.max(0, Number(state.energy) || 0);
      const previousEnergyValue = Number(energyValueEl.dataset.renderValue);
      const wasEnergyVisible = energyCardEl?.dataset.energyVisible === "true";
      setAnimatedText(energyValueEl, nextEnergyValue);
      if (showEnergy && wasEnergyVisible && Number.isFinite(previousEnergyValue) && nextEnergyValue > previousEnergyValue) {
        const popEl = energyCardEl || energyValueEl;
        popEl.classList.remove("energy-pop");
        void popEl.offsetWidth;
        popEl.classList.add("energy-pop");
      }
      if (energyCardEl) {
        energyCardEl.dataset.energyVisible = showEnergy ? "true" : "false";
      }
    }
  }

  const metaEl = document.getElementById("meta-progression");
  if (metaEl) {
    metaEl.innerText = state.metaProgression ?? 0;
  }
}

function setAnimatedText(el, value) {
  if (!el) return;

  const nextValue = String(value ?? "");
  const previousValue = el.dataset.renderValue;
  el.innerText = nextValue;

  if (previousValue !== undefined && previousValue !== nextValue) {
    el.classList.remove("hud-pop");
    void el.offsetWidth;
    el.classList.add("hud-pop");
  }

  el.dataset.renderValue = nextValue;
}

function cleanPlayerLogMessage(message = "") {
  return String(message || "")
    .replace(/[✅❌💀🏆🍀🖐️]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getShortPlayerMessage(message = "") {
  return PipsFeedback.summary(PipsFeedback.turn(message));
}

function addPlayerLogEntry(message = "", options = {}) {
  const detail = cleanPlayerLogMessage(message);
  if (!detail) return;
  if (detail === "Press Start Run.") return;
  if (state.lastPlayerLogMessage === detail) return;

  const summaryOverride = cleanPlayerLogMessage(options.summary || "");
  const entry = {
    detail,
    summary: summaryOverride || getShortPlayerMessage(detail),
    cardsCleared: getDisplayedRunScore(),
    deckSize: typeof getCurrentDeckTargetCount === "function" ? getCurrentDeckTargetCount() : 52,
    createdAt: Date.now(),
  };

  state.playerLog = [entry, ...(Array.isArray(state.playerLog) ? state.playerLog : [])].slice(0, 120);
  state.lastPlayerLogMessage = detail;
  renderRunLogList();
}

function renderRunLogList() {
  const listEl = document.getElementById("run-log-list");
  if (!listEl) return;

  const entries = Array.isArray(state.playerLog) ? state.playerLog : [];
  if (!entries.length) {
    listEl.innerHTML = `<p class="run-log-empty">${escapeHtml(getText("game.noRunEvents"))}</p>`;
    return;
  }

  listEl.innerHTML = entries.map((entry) => {
    const deckSize = Math.max(1, Number(entry.deckSize) || (typeof getCurrentDeckTargetCount === "function" ? getCurrentDeckTargetCount() : 52));
    const cardText = Number.isFinite(Number(entry.cardsCleared))
      ? `${Math.max(0, Number(entry.cardsCleared))}/${deckSize}`
      : "--/52";
    return `
      <article class="run-log-entry">
        <div class="run-log-entry-head">
          <span>${escapeHtml(entry.summary || "Event")}</span>
          <strong>${escapeHtml(cardText)}</strong>
        </div>
        <p>${escapeHtml(entry.detail || "")}</p>
      </article>
    `;
  }).join("");
}

function getVisibleHeaderPowerIds(fallbackPowerId = "") {
  const ids = Array.isArray(state.powers)
    ? state.powers
    : [];
  const visibleIds = ids.filter((powerId) => powerId && powerId !== "nudge_engine" && getPowerById(powerId));

  if (!visibleIds.length && fallbackPowerId && getPowerById(fallbackPowerId)) {
    visibleIds.push(fallbackPowerId);
  }

  return Array.from(new Set(visibleIds));
}

function buildHeaderPowerTooltipBody(deckKey, levelNumber) {
  const visiblePowerIds = getVisibleHeaderPowerIds(state.selectedStartPowerId);
  const activePowerLines = visiblePowerIds.map((powerId) => {
    const powerName = getPowerName(powerId);
    const description = getPowerDescription(powerId, { deckKey, levelNumber });
    return description
      ? `- ${powerName}: ${description}`
      : `- ${powerName}`;
  });

  const bodyLines = [];
  if (activePowerLines.length) {
    bodyLines.push(`Current Powers (${activePowerLines.length}):`);
    bodyLines.push(...activePowerLines);
  } else {
    bodyLines.push("Current Powers In Play: none");
  }

  return bodyLines.join("\n");
}

function renderHeaderStatus() {
  const gameEl = document.getElementById("game");
  const powerChipEl = document.getElementById("top-crowns");
  const runLevelNumber = normalizeLevelNumber(state.currentLevelNumber || state.selectedLevelNumber || loadSelectedLevel());
  const runPowerId = state.selectedStartPowerId || "";
  const runDeckKey = normalizeDeckKey(state.currentDeckKey || state.selectedDeckKey || "blue");
  const runDeckName = getDeckName(runDeckKey);
  const runPowerTooltipBody = buildHeaderPowerTooltipBody(runDeckKey, runLevelNumber);

  if (gameEl) {
    gameEl.dataset.deck = runDeckKey;
  }
  document.body.classList.toggle("black-deck-active", runDeckKey === "black");

  const runLabel = document.getElementById("run-type");
  if (runLabel) runLabel.textContent = state.runMode === "daily"
    ? state.dailyVariant === "hard" ? "Hard Daily" : "Daily"
    : runDeckKey === "black" ? runDeckName : `${runDeckName} ${runLevelNumber}`;
  if (powerChipEl) {
    const hasPower = getVisibleHeaderPowerIds(runPowerId).length > 0;
    setupHeaderPowerTooltip(powerChipEl, {
      enabled: hasPower && !!runPowerTooltipBody,
      title: runDeckKey === "black" ? "Black Deck" : `${runDeckName} Deck - Level ${runLevelNumber} Powers`,
      description: runPowerTooltipBody,
    });
  }
}

function getCheatDescription(cheat) {
  // A save can still hold the old name or copy. Prefer the live entry by ID.
  const current = CHEATS.find(entry => entry.id === cheat?.id);
  return window.CHEAT_BALANCE_OVERRIDES?.[cheat?.id]?.description || current?.description ||
    CHEAT_DESCRIPTIONS?.[current?.name || cheat?.name] || cheat?.description || getText("game.noDescription");
}

function showTooltip(titleText, bodyText, el) {
  const tooltip = document.getElementById("cheat-tooltip");
  const title = document.getElementById("cheat-tooltip-title");
  const body = document.getElementById("cheat-tooltip-body");

  if (!tooltip || !title || !body || !el) return;

  title.innerText = titleText || "";
  body.innerText = bodyText || "";

  tooltip.classList.remove("hidden");

  const rect = el.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const edgePadding = 12;
  const tooltipWidth = Math.min(tooltipRect.width || 260, Math.max(160, viewportWidth - (edgePadding * 2)));
  const tooltipHeight = tooltipRect.height || 72;
  const targetCenterX = rect.left + rect.width / 2;
  const preferredLeft =
    rect.left > viewportWidth * 0.58
      ? rect.left - tooltipWidth - 14
      : targetCenterX - (tooltipWidth / 2);
  const maxLeft = Math.max(edgePadding, viewportWidth - tooltipWidth - edgePadding);
  const safeLeft = Math.min(Math.max(preferredLeft, edgePadding), maxLeft);

  const prefersBelow = rect.top < tooltipHeight + 28;
  const preferredTop = prefersBelow ? rect.bottom + 10 : rect.top - tooltipHeight - 14;
  const maxTop = Math.max(edgePadding, viewportHeight - tooltipHeight - edgePadding);
  const safeTop = Math.min(Math.max(preferredTop, edgePadding), maxTop);

  tooltip.style.left = safeLeft + "px";
  tooltip.style.top = safeTop + "px";
  tooltip.style.transform = "none";
  tooltip.dataset.sourceId = el.id || "";
  tooltip.dataset.sourceRole = el.dataset.tooltipRole || "";
}

function setupHeaderPowerTooltip(el, payload) {
  if (!el || el.dataset.tooltipInit === "1") {
    if (el) {
      el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
      el.dataset.tooltipTitle = payload?.title || "";
      el.dataset.tooltipBody = payload?.description || "";
    }
    return;
  }

  let holdTimer = null;
  let pointerHoldActive = false;

  const clearHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    hideCheatTooltip();
  };

  const beginHold = (event) => {
    if (el.dataset.tooltipEnabled !== "1") return;
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    clearTimeout(holdTimer);
    if (event.pointerType === "mouse" || event.type === "mousedown") {
      showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
      return;
    }
    holdTimer = setTimeout(() => {
      showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
      const tooltip = document.getElementById("cheat-tooltip");
      if (tooltip) tooltip.dataset.keepOpenOnce = "1";
    }, 300);
  };

  el.addEventListener("pointerdown", (event) => {
    pointerHoldActive = true;
    beginHold(event);
  });
  el.addEventListener("mousedown", (event) => {
    if (pointerHoldActive) return;
    beginHold(event);
  });

  const clearPointerHold = () => {
    clearHold();
    window.setTimeout(() => {
      pointerHoldActive = false;
    }, 0);
  };

  el.addEventListener("pointerup", clearPointerHold);
  el.addEventListener("pointercancel", clearPointerHold);
  el.addEventListener("pointerleave", clearPointerHold);
  el.addEventListener("mouseup", () => {
    if (pointerHoldActive) return;
    clearHold();
  });
  el.addEventListener("mouseenter", () => {
    if (!canUseHoverTooltips()) return;
    if (el.dataset.tooltipEnabled !== "1") return;
    showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
  });
  el.addEventListener("mouseleave", clearHold);
  el.addEventListener("contextmenu", (event) => {
    if (el.dataset.tooltipEnabled !== "1") return;
    event.preventDefault();
  });

  el.dataset.tooltipInit = "1";
  el.dataset.tooltipRole = "header-power";
  el.addEventListener("focus", () => {
    if (el.dataset.tooltipEnabled === "1") showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
  });
  el.addEventListener("blur", clearHold);
  el.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideCheatTooltip(true);
  });
  el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
  el.dataset.tooltipTitle = payload?.title || "";
  el.dataset.tooltipBody = payload?.description || "";
}

function getActiveEffectsTooltipPayload() {
  const waiting = [];

  if (state.lucky7Armed) waiting.push("Lucky 7: next guess is protected.");
  if (state.fiveAliveArmed) waiting.push("Five Alive: 5 locked, next wrong guess survives.");
  if (state.marginForErrorArmed) waiting.push("Margin For Error: wrong by 2 or less survives.");
  if (state.hotOrColdArmed) waiting.push("Margin Of Error: wrong by 3 or less survives.");
  if (state.fuzzyLogicActive) waiting.push("Fuzzy Logic saves every guess you miss by exactly 1 for the rest of this run.");
  if (state.stitchInTimeArmed) waiting.push("A Stitch In Time: next wrong guess survives.");
  if (state.sellYourSoulArmed) waiting.push("Sell Your Soul: wrong survives; safe guess loses held Cheats and Nudges.");
  if (state.godSaveKingArmed) waiting.push("God Save The King: King reveal saves a wrong guess.");
  if (state.lucky13Armed) waiting.push("Lucky 13: King reveal gives +5 Nudge Up and +5 Nudge Down.");
  if (state.alwaysBetBlackArmed) waiting.push("Always Bet On The Black: Club or Spade reveal saves a wrong guess.");
  if (state.redDeadRedemptionArmed) waiting.push("Red? Dead? Redemption: Heart or Diamond reveal saves a wrong guess.");
  if (state.suitsYouSirArmed) waiting.push("Suits You, Sir: resolves when the next card is revealed.");
  if ((state.newSuitsRemaining || 0) > 0) {
    const seen = state.newSuitsSeen && typeof state.newSuitsSeen === "object"
      ? Object.keys(state.newSuitsSeen).filter((suit) => !!state.newSuitsSeen[suit]).length
      : 0;
    waiting.push(`New Suits: ${seen}/4 suits found, ${state.newSuitsRemaining} reveal${state.newSuitsRemaining === 1 ? "" : "s"} left.`);
  }
  if ((state.nineDartRemaining || 0) > 0) {
    waiting.push(`9 Dart Finish: ${state.nineDartRemaining} no-Cheat, no-Nudge card${state.nineDartRemaining === 1 ? "" : "s"} left.`);
  }
  if (state.nineDartAutoCorrect) waiting.push("9 Dart Finish: every remaining guess is safe.");
  if (Array.isArray(state.konamiPatternRemaining) && state.konamiPatternRemaining.length > 0) {
    const pattern = state.konamiPatternRemaining.map((guess) => guess === "higher" ? "Up" : "Down").join(", ");
    waiting.push(`Konami Code: ${pattern} left.`);
  }
  if ((state.konamiAutoCorrectRemaining || 0) > 0) {
    waiting.push(`Konami Code: ${state.konamiAutoCorrectRemaining} safe guess${state.konamiAutoCorrectRemaining === 1 ? "" : "es"} left.`);
  }
  if (state.findLadyArmed) waiting.push("Find The Lady: Queen reveal gives a Power pick.");
  if (state.saveScumArmed && state.saveScumSnapshot) waiting.push("Save Scum: next Game Over rewinds to its checkpoint.");
  if ((state.cryogenRemaining || 0) > 0) {
    waiting.push(`Cryogen: Energy frozen at ${state.cryogenFrozenEnergy || state.energy || 0} for ${state.cryogenRemaining} turn${state.cryogenRemaining === 1 ? "" : "s"}.`);
  }
  if (state.oddOneOutArmed) waiting.push("Odd One Out: next odd card loses, otherwise survives.");
  const cursedShieldCharges = Math.max(0, Number(state.cursedShieldCharges) || 0);
  if (cursedShieldCharges > 0 || state.cursedShieldArmed) {
    waiting.push(`Cursed Shield: ${Math.max(1, cursedShieldCharges)} wrong guess${Math.max(1, cursedShieldCharges) === 1 ? "" : "es"} survive.`);
  }
  if ((state.insuranceLives || 0) > 0) waiting.push(`Insurance: ${state.insuranceLives} wrong guess save${state.insuranceLives === 1 ? "" : "s"} left.`);
  if ((state.oneLifeLeftLives || 0) > 0) waiting.push(`One Life Left: ${state.oneLifeLeftLives} ${state.oneLifeLeftLives === 1 ? "life" : "lives"} stored.`);
  if ((state.killerQueenLives || 0) > 0) waiting.push(`Killer Queen: ${state.killerQueenLives} save${state.killerQueenLives === 1 ? "" : "s"} for Lower on Queen into King.`);
  if (state.suitedAndBootedArmed) {
    waiting.push(`Suited and Booted: survives unless next card is ${state.suitedAndBootedSuit || "the chosen suit"}.`);
  }
  if (state.equals11Armed) waiting.push("Equals 11: current + next totaling 11 gives 3 Cheats.");
  if (state.refundArmed) waiting.push("Refund: unnecessary nudges this turn will be returned.");
  if (state.legendaryCheatOfferArmed) waiting.push("Legends Ahead: next Cheat pick is Legendary only.");
  if (state.sixSevenArmed) waiting.push("6/7: correct guess gives 3 Cheat picks; wrong guess loses.");
  if (state.catch22Armed) waiting.push("Catch-22: next 2 gives a Power pick.");
  if (state.blackjackArmed) waiting.push("Blackjack: current + next totaling 21 gives a Power pick.");
  if (state.diamondGeezerArmed) waiting.push("Diamond Geezer: Diamond reveal gives 2 Cheat picks.");
  if (state.forcedNextGuess) {
    waiting.push(`${state.forcedNextGuess === "higher" ? "The Higher The Better" : "The Lower The Better"}: next guess must be ${state.forcedNextGuess}.`);
  }
  if (state.rongActive) waiting.push("RONG: Higher and Lower are swapped.");
  if (state.blankSpaceActive) {
    const blankValue = getBlankSpaceDisplayValue();
    waiting.push(`Blank Space: next card treated as ${Number.isFinite(blankValue) ? valueToRank(blankValue) : "the current value"}.`);
  }
  if ((state.higherHigherHigherRemaining || 0) > 0) {
    waiting.push(`Higher, Higher, Higher: ${state.higherHigherHigherRemaining} Higher ${state.higherHigherHigherRemaining === 1 ? "guess" : "guesses"} left.`);
  }
  if ((state.psychoRemaining || 0) > 0) {
    waiting.push(`Psycho: ${state.psychoRemaining} no-Cheat ${state.psychoRemaining === 1 ? "guess" : "guesses"} left.`);
  }
  if ((state.cheatACheaterRemaining || 0) > 0) {
    waiting.push(`You Can Cheat A Cheater: ${state.cheatACheaterRemaining} correct ${state.cheatACheaterRemaining === 1 ? "guess" : "guesses"} left.`);
  }
  if ((state.allInRemaining || 0) > 0) {
    waiting.push(`All In: ${state.allInRemaining} correct ${state.allInRemaining === 1 ? "guess" : "guesses"} left for +${(state.allInNudgeUpStake || 0) * 2}/+${(state.allInNudgeDownStake || 0) * 2} Nudges.`);
  }
  if (state.wlStage === "need_win") waiting.push("WL: win this guess, then lose the next.");
  if (state.wlStage === "need_loss") waiting.push("WL: lose this guess to claim 3 Cheats.");

  const powerNames = Array.isArray(state.powers)
    ? state.powers
        .filter((powerId) => !(typeof isNudgeChargePower === "function" && isNudgeChargePower(powerId)))
        .map((powerId) => getPowerById(powerId)?.name)
        .filter(Boolean)
    : [];

  const sections = [];
  if (waiting.length) {
    sections.push(`Waiting:\n${waiting.map((item) => `- ${item}`).join("\n")}`);
  }
  if (powerNames.length) {
    sections.push(`Powers active:\n${powerNames.join(", ")}`);
  }

  return {
    enabled: !!state.current && !state.openingPreview,
    title: "Active Effects",
    description: sections.length
      ? sections.join("\n\n")
      : "No Cheats or Powers are currently waiting to trigger.",
  };
}

function getCurrentCardTooltipPayload(card) {
  const activeEffectsPayload = getActiveEffectsTooltipPayload();
  if (!isJokerCard(card)) {
    return activeEffectsPayload;
  }

  const jokerName = getJokerName(card);
  const jokerDescription = card.description || "Yellow Jokers trigger their effect when revealed, then the run continues.";
  const sections = [
    jokerDescription,
    activeEffectsPayload.description,
  ].filter(Boolean);

  return {
    enabled: true,
    title: jokerName,
    description: sections.join("\n\n"),
  };
}

function setupCurrentCardEffectsTooltip(el, payload) {
  if (!el || el.dataset.currentEffectsTooltipInit === "1") {
    if (el) {
      el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
      el.dataset.tooltipTitle = payload?.title || "";
      el.dataset.tooltipBody = payload?.description || "";
    }
    return;
  }

  let holdTimer = null;

  const clearHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    hideCheatTooltip();
  };

  el.addEventListener("pointerdown", (event) => {
    if (el.dataset.tooltipEnabled !== "1") return;
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    clearTimeout(holdTimer);
    if (event.pointerType === "mouse") {
      showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
      return;
    }
    holdTimer = setTimeout(() => {
      showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
    }, 300);
  });

  el.addEventListener("pointerup", clearHold);
  el.addEventListener("pointercancel", clearHold);
  el.addEventListener("pointerleave", clearHold);
  el.addEventListener("mouseenter", () => {
    if (!canUseHoverTooltips()) return;
    if (el.dataset.tooltipEnabled !== "1") return;
    showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
  });
  el.addEventListener("mouseleave", clearHold);
  el.addEventListener("contextmenu", (event) => {
    if (el.dataset.tooltipEnabled !== "1") return;
    event.preventDefault();
  });

  el.dataset.currentEffectsTooltipInit = "1";
  el.dataset.tooltipRole = "current-effects";
  el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
  el.dataset.tooltipTitle = payload?.title || "";
  el.dataset.tooltipBody = payload?.description || "";
}

function renderRestartButton() {
  const btn = document.getElementById("restart-btn");
  if (!btn) return;

  if (isRevealConcealed()) {
    btn.disabled = true;
    return;
  }
  const runIsActive = !state.gameOver && !!state.current;
  const hasStartedRun = !state.openingPreview && Array.isArray(state.deck) && state.deck.length > 0;
  const runWasCompletelyCleared = state.gameOver && state.deckCleared;
  if (state.saveScumPendingContinue && state.saveScumSnapshot) {
    btn.innerText = getText("action.reloadSave");
    btn.disabled = false;
    return;
  }
  if (state.runMode === "daily" && state.gameOver) {
    btn.innerText = "View Daily results";
    btn.disabled = false;
    return;
  }

  btn.disabled = false;
  if (runIsActive) {
    btn.innerText = state.restartConfirmArmed
      ? getText("action.confirmRestart")
      : getText("action.restartRun");
    return;
  }

  btn.innerText = hasStartedRun
    ? (runWasCompletelyCleared ? getText("action.mainMenu") : getText("action.restartRun"))
    : getText("action.startRun");
}

function renderStartPowerSelector() {
  const selectEl = document.getElementById("start-power-select");
  if (!selectEl) return;

  selectEl.innerHTML = "";

  const noneOption = document.createElement("option");
  noneOption.value = "none";
  noneOption.innerText = "No Power";
  selectEl.appendChild(noneOption);

  POWERS.forEach((power) => {
    const option = document.createElement("option");
    option.value = power.id;
    option.innerText = power.name;
    selectEl.appendChild(option);
  });

  const validPowerIds = POWERS.map((power) => power.id);

  let selected = state.selectedStartPowerId;

  if (!selected || selected === "none" || !validPowerIds.includes(selected)) {
    const nudgePower = POWERS.find((power) => power.name === "Nudge");
    selected = nudgePower ? nudgePower.id : (POWERS[0]?.id || "none");
    state.selectedStartPowerId = selected;
  }

  selectEl.value = selected;

  selectEl.onchange = () => {
    state.selectedStartPowerId = selectEl.value;
  };
}

function renderCheatGuide() {
  const listEl = document.getElementById("cheat-guide-list");
  if (!listEl) return;

  listEl.innerHTML = "";

  const cheatsToShow = [];
  const seenIds = new Set();

  state.cheats.forEach((cheat) => {
    if (!seenIds.has(cheat.id)) {
      cheatsToShow.push(cheat);
      seenIds.add(cheat.id);
    }
  });

  state.pendingCheatOptions.forEach((cheat) => {
    if (!seenIds.has(cheat.id)) {
      cheatsToShow.push(cheat);
      seenIds.add(cheat.id);
    }
  });

  if (!cheatsToShow.length) {
    const empty = document.createElement("div");
    empty.className = "cheat-guide-desc";
    empty.innerText =
      "Cheat descriptions will appear here for cheats in hand and current cheat choices.";
    listEl.appendChild(empty);
    return;
  }

  cheatsToShow.forEach((cheat) => {
    const item = document.createElement("div");
    item.className = "cheat-guide-item";

    const name = document.createElement("div");
    name.className = "cheat-guide-name";
    name.innerText = cheat.name;

    const desc = document.createElement("div");
    desc.className = "cheat-guide-desc";
    desc.innerText = getCheatDescription(cheat);

    item.appendChild(name);
    item.appendChild(desc);
    listEl.appendChild(item);
  });
}

function renderActivePowers() {
  const activePowersEl = document.getElementById("active-powers");
  if (!activePowersEl) return;

  const ownedPower = getPowerById(state.selectedStartPowerId);

  if (!ownedPower) {
    activePowersEl.innerText = "Power chosen when the run starts.";
    return;
  }

  activePowersEl.innerHTML = `
    <div class="power-summary">
      <div class="power-summary-name">${ownedPower.name}</div>
      <div class="power-summary-desc">${getPowerDescription(ownedPower)}</div>
    </div>
  `;
}

// These stickers follow the actual effects, including saves carried into
// the next hand. The full list is always available by holding the card.
function activeCardBadges() {
  const effects = [
    ["one_life_left", state.oneLifeLeftLives], ["insurance", state.insuranceLives],
    ["cursed_shield", state.cursedShieldCharges || state.cursedShieldArmed], ["killer_queen", state.killerQueenLives],
    ["lucky_7", state.lucky7Armed], ["five_alive", state.fiveAliveArmed], ["save_scum", state.saveScumArmed],
    ["margin_of_error", state.hotOrColdArmed], ["suited_and_booted", state.suitedAndBootedArmed],
    ["fuzzy_logic", state.fuzzyLogicActive],
    ["always_bet_on_the_black", state.alwaysBetBlackArmed], ["red_dead_redemption", state.redDeadRedemptionArmed],
    ["god_save_the_king", state.godSaveKingArmed], ["stitch_in_time_saves", state.stitchInTimeArmed],
    ["sell_your_soul", state.sellYourSoulArmed], ["lucky_13", state.lucky13Armed],
    ["suits_you_sir", state.suitsYouSirArmed], ["new_suits", state.newSuitsRemaining],
    ["nine_dart_finish", state.nineDartRemaining || state.nineDartAutoCorrect],
    ["konami_code", state.konamiPatternRemaining?.length || state.konamiAutoCorrectRemaining],
    ["find_the_lady", state.findLadyArmed], ["cryogen", state.cryogenRemaining],
    ["odd_one_out", state.oddOneOutArmed], ["equals_11", state.equals11Armed],
    ["refund", state.refundArmed], ["legends_ahead", state.legendaryCheatOfferArmed],
    ["six_seven", state.sixSevenArmed], ["catch_22", state.catch22Armed], ["blackjack", state.blackjackArmed],
    ["diamond_geezer", state.diamondGeezerArmed], ["higher_higher_higher", state.higherHigherHigherRemaining],
    ["psycho", state.psychoRemaining], ["you_can_cheat_a_cheater", state.cheatACheaterRemaining],
    ["all_in", state.allInRemaining], ["wl", !!state.wlStage],
    ["higher_the_better", state.forcedNextGuess === "higher"], ["lower_the_better", state.forcedNextGuess === "lower"],
  ].filter(([, count]) => count > 0);
  const latest = state.tableFeedback?.cue?.item;
  const index = effects.findIndex(([id]) => id === latest);
  if (index > 2) effects.unshift(...effects.splice(index, 1));
  const visible = effects.slice(0, 3).map(([id, count]) => {
    const name = id === "insurance" ? "Insurance" : CHEATS.find(c => c.id === id)?.name;
    return `<span data-badge="${id}" aria-label="${escapeHtml(name)} × ${Number(count)}">
      ${PipsItem.draw(id)}${count > 1 ? `<b>${count}</b>` : ""}
    </span>`;
  });
  if (effects.length > 3) visible.push(`<span class="badge-more">+${effects.length - 3}</span>`);
  return visible.join("");
}

function renderCardFaceMarkup(card, displayValue, isTemporarilyModified, includeTornCorner, options = {}) {
  if (isJokerCard(card)) {
    return `<span class="joker-index">Joker</span>
      ${PipsItem.draw(card.jokerId || card.id)}
      <span class="joker-card-name">${escapeHtml(getJokerName(card))}</span>
      <span class="joker-index">Joker</span>`;
  }
  const rank = isTemporarilyModified ? valueToRank(displayValue) : card.rank;
  const badges = options.badges || "";
  const face = Pips.face(rank, card.suit);
  return `
    ${face || `<strong class="special-rank">${escapeHtml(String(rank))}${Pips.suitIcon(card.suit)}</strong>`}
    ${options.isEnchanted ? Pips.icon("sparkle","card-enchant-sparkles") : ""}
    ${isTemporarilyModified ? '<span class="card-temp-chip">This turn</span>' : ""}
    ${badges ? `<div class="card-badges">${badges}</div>` : ""}
    ${includeTornCorner ? '<span class="tear-mark-face"></span>' : ""}
  `;
}

function applyCardBackCosmeticToElement(el, cosmetic = getSelectedCardBackCosmetic()) {
  // Keep a gesture running across a nudge, status change or rerender.
  if (el.dataset.design === cosmetic.id && el.firstElementChild?.classList.contains("pip-back")) {
    while (el.childElementCount > 1) el.lastElementChild.remove();
    return;
  }
  el.innerHTML = PipsBack.render(cosmetic);
  el.style.setProperty("--back", PipsBack.palette[cosmetic.id] || "#dcedf5");
  el.dataset.design = cosmetic.id;
}

function renderBlankSpaceFaceMarkup(displayValue) {
  const shownValue = Number.isFinite(displayValue) ? valueToRank(displayValue) : "?";
  return `
    <div class="blank-space-chip">BLANK CARD</div>
    <div class="blank-space-icon">[]</div>
    <div class="blank-space-copy">Next card treated as</div>
    <div class="blank-space-value">${shownValue}</div>
  `;
}

function renderCurrentCard() {
  const currentCardEl = document.getElementById("current-card");
  const currentValueEl = document.getElementById("current-effective-value");

  if (!currentCardEl || !currentValueEl) return;

  const pendingReveal = state.pendingRevealAnimation;
  const gameOverCards = state.gameOver ? state.gameOverDisplayCards : null;
  const showPinnedCurrentCard = !!pendingReveal && !!pendingReveal.fromCard;
  const cardToRender = pendingReveal?.initialDeal
    ? null
    : showPinnedCurrentCard
      ? pendingReveal.fromCard
      : gameOverCards?.leftCard || state.current;

  if (!cardToRender) {
    currentCardEl.className = `card-empty-slot${getPreservedTutorialFocusClass(currentCardEl)}`.trim();
    currentCardEl.innerHTML = "";
    currentCardEl.removeAttribute("aria-label");
    setupCurrentCardEffectsTooltip(currentCardEl, { enabled: false });
    currentValueEl.innerText = "";
    return;
  }

  const backStatus = getCardBackStatus(cardToRender.id);
  const isEnchantedCard = !!backStatus.enchanted || state.recentEnchantedRevealCardId === cardToRender.id;
  const nudgeAnimation = state.currentNudgeAnimation?.cardId === cardToRender.id
    ? state.currentNudgeAnimation
    : null;
  const effectiveValue = showPinnedCurrentCard
    ? pendingReveal.fromEffectiveValue
    : gameOverCards?.leftCard && cardToRender.id === gameOverCards.leftCard.id
      ? gameOverCards.leftEffectiveValue
      : getCurrentEffectiveValue();
  const displayedEffectiveValue = nudgeAnimation?.showFromValue
    ? nudgeAnimation.fromValue
    : effectiveValue;
  const isTemporarilyModified = showPinnedCurrentCard
    ? !!pendingReveal.fromIsTemp
    : gameOverCards?.leftCard && cardToRender.id === gameOverCards.leftCard.id
      ? !!gameOverCards.leftIsTemp
      : nudgeAnimation?.showFromValue
        ? displayedEffectiveValue !== cardToRender.value
        : effectiveValue !== cardToRender.value || Number.isFinite(typeof getTemporaryCardValue === "function" ? getTemporaryCardValue(cardToRender) : null);
  const feedbackClass = state.currentCardFeedback
    ? `feedback-${state.currentCardFeedback}`
    : "";
  const nudgeClass = nudgeAnimation
    ? `nudge-animate nudge-${nudgeAnimation.direction === "down" ? "down" : "up"}`
    : "";

  currentCardEl.className = `card-face ${isJokerCard(cardToRender) ? "joker-card-face" : (isRed(cardToRender) ? "red" : "black")} ${backStatus.tornCorner ? "torn-corner-face" : ""} ${isEnchantedCard ? "enchanted-card-face" : ""} ${isTemporarilyModified ? "temporary-value" : ""} ${feedbackClass} ${nudgeClass}${getPreservedTutorialFocusClass(currentCardEl)}`.trim();
  currentCardEl.innerHTML = renderCardFaceMarkup(
    cardToRender,
    displayedEffectiveValue,
    isTemporarilyModified,
    backStatus.tornCorner,
    {
      // Keep the old charges visible until the reveal spends them.
      badges: isRevealConcealed()
        ? currentCardEl.querySelector(".card-badges")?.innerHTML
        : activeCardBadges(),
      isEnchanted: isEnchantedCard,
    }
  );
  const currentCardTooltipPayload = getCurrentCardTooltipPayload(cardToRender);
  setupCurrentCardEffectsTooltip(currentCardEl, currentCardTooltipPayload);
  currentCardEl.classList.toggle("has-active-effects-tooltip", currentCardTooltipPayload.enabled);
  currentCardEl.setAttribute(
    "aria-label",
    isJokerCard(cardToRender)
      ? `${describeCard(cardToRender)}. Hold to view Joker effect.`
      : `${valueToRank(displayedEffectiveValue)}${cardToRender.suit}. Hold to view active effects.`
  );

  currentValueEl.innerText = "";
}

function formatNudgedPercentage(nudgedUses, totalUses) {
  if (!totalUses) return "0%";
  return `${Math.round((nudgedUses / totalUses) * 100)}%`;
}

function formatRiskPercentage(endedRuns, totalUses) {
  if (!totalUses) return "0%";
  return `${Math.round((endedRuns / totalUses) * 100)}%`;
}

function getRedDeckStatsSummary(entry) {
  const blueFaceUpUses = entry.nudgeStats?.blueFaceUpUses || 0;
  const blueNudgedUses = entry.nudgeStats?.blueNudgedUses || 0;
  const totalUpAmount = entry.nudgeStats?.totalUpAmount || 0;
  const totalDownAmount = entry.nudgeStats?.totalDownAmount || 0;

  return {
    seenCount: blueFaceUpUses,
    nudgedCount: blueNudgedUses,
    nudgedPercent: formatNudgedPercentage(blueNudgedUses, blueFaceUpUses),
    upTotal: totalUpAmount,
    downTotal: totalDownAmount,
  };
}

function getRedDeckStatsTooltipBody(entry) {
  const summary = getRedDeckStatsSummary(entry);
  return [
    "Seen: times this card has been face up in Blue runs.",
    `Nudged: percentage of those face-up turns where players nudged it at least once (${summary.nudgedCount}/${summary.seenCount}).`,
    "Up / Down: total upward vs downward nudge amount applied while this card was face up.",
    `Up / Down totals: ${summary.upTotal} up, ${summary.downTotal} down.`,
  ].join("\n");
}

function setupDeckStatsTooltip(el, payload) {
  if (!el || el.dataset.deckStatsTooltipInit === "1") {
    if (el) {
      el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
      el.dataset.tooltipTitle = payload?.title || "";
      el.dataset.tooltipBody = payload?.description || "";
    }
    return;
  }

  let holdTimer = null;

  const clearHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    hideCheatTooltip();
  };

  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    if (el.dataset.tooltipEnabled !== "1") return;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
    }, 300);
  });

  el.addEventListener("pointerup", clearHold);
  el.addEventListener("pointercancel", clearHold);
  el.addEventListener("pointerleave", clearHold);
  el.addEventListener("mouseenter", () => {
    if (!canUseHoverTooltips()) return;
    if (el.dataset.tooltipEnabled !== "1") return;
    showTooltip(el.dataset.tooltipTitle, el.dataset.tooltipBody, el);
  });
  el.addEventListener("mouseleave", clearHold);

  el.dataset.deckStatsTooltipInit = "1";
  el.dataset.tooltipRole = "deck-stats";
  el.dataset.tooltipEnabled = payload?.enabled ? "1" : "0";
  el.dataset.tooltipTitle = payload?.title || "";
  el.dataset.tooltipBody = payload?.description || "";
}

function renderNudgeControls() {
  const upBtn = document.getElementById("nudge-up-btn");
  const downBtn = document.getElementById("nudge-down-btn");
  const upCountEl = document.getElementById("nudge-up-count");
  const downCountEl = document.getElementById("nudge-down-count");
  const cheatsPanel = document.getElementById("cheats-panel");

  if (!upBtn || !downBtn || !upCountEl || !downCountEl) return;

  if (!isRevealConcealed()) {
    const upCount = state.nudgeUpCharges || 0;
    const downCount = state.nudgeDownCharges || 0;
    upCountEl.innerText = String(upCount);
    downCountEl.innerText = String(downCount);
    upBtn.setAttribute("aria-label", `${getText("game.nudgeUp")}, ${upCount} ${getText("game.charges")}`);
    downBtn.setAttribute("aria-label", `${getText("game.nudgeDown")}, ${downCount} ${getText("game.charges")}`);
  }

  const isBlocked =
    state.gameOver ||
    !state.current ||
    !!state.pendingRevealAnimation ||
    !!state.cheatChoiceAnimating ||
    state.pendingCheatOptions.length > 0 ||
    state.pendingPowerOptions.length > 0 ||
    (state.psychoRemaining || 0) > 0 ||
    (state.nineDartRemaining || 0) > 0 ||
    !!state.pauseForCheat;

  const revealLocked = !!state.pendingRevealAnimation;
  upBtn.classList.toggle("keep-bright", revealLocked);
  downBtn.classList.toggle("keep-bright", revealLocked);
  if (cheatsPanel) {
    if (!upBtn.querySelector(".pip-icon")) {
      upBtn.querySelector(".nudge-symbol").innerHTML = Pips.icon("plus");
      downBtn.querySelector(".nudge-symbol").innerHTML = Pips.icon("minus");
    }
    cheatsPanel.classList.toggle("nudge-order-up-down", loadNudgeButtonOrder() === "up-down");
  }

  upBtn.disabled = isBlocked || !canUseNudge("up");
  downBtn.disabled = isBlocked || !canUseNudge("down");
}

function renderFaceDownDeck() {
  const deckEl = document.getElementById("face-down-deck");
  const remainingValueEl = isRevealConcealed() ? null : document.getElementById("cards-remaining-value");

  if (!deckEl) return;
  deckEl.removeAttribute("aria-label");

  if (!state.pendingRevealAnimation) {
    setRevealOverlayHidden(true);
  }

  if (!state.current) {
    const idleDeckBackColor = getDeckBackColor(state.currentDeckKey || state.selectedDeckKey);
    deckEl.className = `card-back card-back-${idleDeckBackColor}${getPreservedTutorialFocusClass(deckEl)}`;
    applyCardBackCosmeticToElement(deckEl);
    deckEl.removeAttribute("data-back-color");
    if (remainingValueEl) {
      const openingCount = Array.isArray(state.deck) ? state.deck.length : 0;
      setAnimatedText(remainingValueEl, String(openingCount).padStart(2, "0"));
    }
    return;
  }

  const gameOverCards = state.gameOver ? state.gameOverDisplayCards : null;
  if (gameOverCards?.rightCard && !state.pendingRevealAnimation) {
    const revealCard = gameOverCards.rightCard;
    deckEl.setAttribute("aria-label", describeCard(revealCard));
    const revealStatus = getCardBackStatus(revealCard.id);
    const storedTemporaryValue = typeof getTemporaryCardValue === "function"
      ? getTemporaryCardValue(revealCard)
      : null;
    const revealValue = Number.isFinite(gameOverCards.rightEffectiveValue)
      ? gameOverCards.rightEffectiveValue
      : Number.isFinite(storedTemporaryValue)
        ? storedTemporaryValue
        : revealCard.value;
    const revealIsTemp = !!gameOverCards.rightIsTemp || Number.isFinite(storedTemporaryValue);
    const revealIsEnchanted = !!revealStatus.enchanted || state.recentEnchantedRevealCardId === revealCard.id;

    deckEl.className = `card-face ${isJokerCard(revealCard) ? "joker-card-face" : (isRed(revealCard) ? "red" : "black")} ${revealStatus.tornCorner ? "torn-corner-face" : ""} ${revealIsEnchanted ? "enchanted-card-face" : ""} ${revealIsTemp ? "temporary-value" : ""}${getPreservedTutorialFocusClass(deckEl)}`.trim();
    deckEl.innerHTML = renderCardFaceMarkup(
      revealCard,
      revealValue,
      revealIsTemp,
      revealStatus.tornCorner,
      { isEnchanted: revealIsEnchanted }
    );
    deckEl.removeAttribute("data-back-color");
    deckEl.classList.remove("has-deck-stats-tooltip");
    setupDeckStatsTooltip(deckEl, {
      enabled: false,
      title: "",
      description: "",
    });

    const remainingCount = getFaceDownCount();
    if (remainingValueEl) {
      setAnimatedText(remainingValueEl, String(remainingCount).padStart(2, "0"));
    }
    return;
  }

  const next = peekNext();
  if (!next) {
    deckEl.className = `card-empty-slot${getPreservedTutorialFocusClass(deckEl)}`.trim();
    if (state.deckCleared && !state.pendingRevealAnimation) {
      const prizeId = state.currentDeckKey === "black" ? "eclipse" : "crowned";
      const prize = getCardBackCosmeticById(prizeId);
      deckEl.className = "card-back victory-prize";
      applyCardBackCosmeticToElement(deckEl, prize);
      deckEl.setAttribute("aria-label", prize.name + " card back");
    } else {
      deckEl.replaceChildren();
    }
    deckEl.removeAttribute("data-back-color");
    deckEl.classList.remove("has-deck-stats-tooltip");
    setupDeckStatsTooltip(deckEl, {
      enabled: false,
      title: "",
      description: "",
    });
    if (remainingValueEl) {
      setAnimatedText(remainingValueEl, "00");
    }
    return;
  }

  const backStatus = next
    ? getCardBackStatus(next.id)
    : { tornCorner: false, enchanted: false, backColor: "blue" };
  const blankSpaceActive = !!next && typeof isBlankSpaceActiveForNextCard === "function" && isBlankSpaceActiveForNextCard(next);

  const backColor = getDeckBackColor(state.currentDeckKey);
  const shouldShowDeckStatsInline = !!next && !blankSpaceActive && normalizeDeckKey(state.currentDeckKey) === "red";

  const tutorialFocusClass = getPreservedTutorialFocusClass(deckEl);
  deckEl.className = blankSpaceActive
    ? `card-face blank-space-face ${backStatus.tornCorner ? "torn-corner-face" : ""}${tutorialFocusClass}`.trim()
    : shouldShowDeckStatsInline
      ? `card-face red card-stats-face ${backStatus.tornCorner ? "torn-corner-back" : ""}${tutorialFocusClass}`.trim()
      : `card-back card-back-${backColor} ${backStatus.tornCorner ? "torn-corner" : ""}${tutorialFocusClass}`.trim();
  if (blankSpaceActive) {
    deckEl.removeAttribute("data-back-color");
  } else {
    deckEl.setAttribute("data-back-color", backColor);
  }
  if (blankSpaceActive) {
    deckEl.innerHTML = renderBlankSpaceFaceMarkup(getUpcomingCheatValue(1));
  } else if (shouldShowDeckStatsInline) {
    deckEl.replaceChildren();
  } else {
    applyCardBackCosmeticToElement(deckEl);
    const temporaryMark = state.temporaryCardBackMarks?.[next.id] || "";
    if (temporaryMark) {
      const mark = document.createElement("div");
      mark.className = "temporary-card-back-mark";
      mark.innerText = temporaryMark;
      deckEl.appendChild(mark);
    }
  }

  if (backStatus.tornCorner && !blankSpaceActive) {
    const tear = document.createElement("div");
    tear.className = "tear-mark-back";
    deckEl.appendChild(tear);
  }

  if (blankSpaceActive) {
    deckEl.classList.remove("has-deck-stats-tooltip");
    setupDeckStatsTooltip(deckEl, {
      enabled: false,
      title: "",
      description: "",
    });
  } else if (shouldShowDeckStatsInline) {
    const entry = getCardStatsEntry(next.id);
    const statsSummary = getRedDeckStatsSummary(entry);
    const tooltipTitle = `${describeCard(next)} Red Stats`;
    const tooltipBody = getRedDeckStatsTooltipBody(entry);

    const statsBox = document.createElement("div");
    statsBox.className = "card-back-stats";
    statsBox.innerHTML = `
      <div class="card-back-stats-top">
        <div class="card-back-stats-kicker">Nudged</div>
        <div class="card-back-stats-primary">${statsSummary.nudgedPercent}</div>
        <div class="card-back-stats-sub">${statsSummary.nudgedCount} of ${statsSummary.seenCount} seen</div>
      </div>
      <div class="card-back-stats-split">
        <div class="card-back-stats-metric card-back-stats-up">
          <div class="card-back-stats-metric-label">Up</div>
          <div class="card-back-stats-metric-value">${statsSummary.upTotal}</div>
        </div>
        <div class="card-back-stats-metric card-back-stats-down">
          <div class="card-back-stats-metric-label">Down</div>
          <div class="card-back-stats-metric-value">${statsSummary.downTotal}</div>
        </div>
      </div>
    `;
    deckEl.appendChild(statsBox);
    deckEl.classList.add("has-deck-stats-tooltip");
    setupDeckStatsTooltip(deckEl, {
      enabled: true,
      title: tooltipTitle,
      description: tooltipBody,
    });
  } else {
    deckEl.classList.remove("has-deck-stats-tooltip");
    setupDeckStatsTooltip(deckEl, {
      enabled: false,
      title: "",
      description: "",
    });
  }

  const remainingCount = getFaceDownCount();
  if (remainingValueEl) {
    setAnimatedText(remainingValueEl, String(remainingCount).padStart(2, "0"));
  }
}

function renderButtons() {
  const controls = document.getElementById("controls");
  const restartBtn = document.getElementById("restart-btn");
  const higherBtn = document.getElementById("higher-btn");
  const lowerBtn = document.getElementById("lower-btn");
  if (!controls || !restartBtn || !higherBtn || !lowerBtn) return;

  if (!higherBtn.querySelector("svg")) {
    higherBtn.innerHTML = Pips.icon("arrow") + escapeHtml(getText("action.higher"));
    lowerBtn.innerHTML = Pips.icon("arrow","down") + escapeHtml(getText("action.lower"));
  }

  const showingChoiceModal = state.pendingPowerOptions.length > 0 || state.pendingCheatOptions.length > 0;
  const revealInFlight = !!state.pendingRevealAnimation;
  const runIsActive = !!state.current && (!state.gameOver || revealInFlight);
  const showRestartButton = !runIsActive;
  const hideControls = showingChoiceModal;

  controls.hidden = false;
  controls.setAttribute("aria-hidden", hideControls ? "true" : "false");
  controls.style.display = "";
  controls.classList.toggle("is-modal-hidden", hideControls);
  controls.classList.toggle("controls-single", showRestartButton);
  document.getElementById("game")?.classList.toggle("round-finished", showRestartButton && state.gameOver);
  controls.classList.toggle("button-order-higher-lower", loadGuessButtonOrder() === "higher-lower");

  restartBtn.hidden = !showRestartButton;
  higherBtn.hidden = showRestartButton;
  lowerBtn.hidden = showRestartButton;

  if (hideControls) {
    restartBtn.disabled = true;
    higherBtn.disabled = true;
    lowerBtn.disabled = true;
    return;
  }

  if (showRestartButton) {
    higherBtn.disabled = true;
    lowerBtn.disabled = true;
    return;
  }

  const tutorialBlocked = typeof window.isTutorialGuessButtonsDisabled === "function"
    ? window.isTutorialGuessButtonsDisabled()
    : false;
  const tutorialGuidedGuessActive = typeof window.tutorialController?.isGuidedGuessStep === "function"
    ? window.tutorialController.isGuidedGuessStep()
    : false;
  const isPause = !!state.cheatChoiceAnimating || !!state.pauseForCheat || !!state.currentNudgeAnimation?.showFromValue;

  if (tutorialGuidedGuessActive) {
    const forceDisabled =
      state.gameOver ||
      !state.current ||
      revealInFlight ||
      state.pendingCheatOptions.length > 0 ||
      state.pendingPowerOptions.length > 0 ||
      isPause;
    higherBtn.disabled = forceDisabled;
    lowerBtn.disabled = forceDisabled;
    return;
  }

  // Block input if pausing before cheat selection
  const disableGuessing =
    state.gameOver ||
    !state.current ||
    revealInFlight ||
    state.pendingCheatOptions.length > 0 ||
    state.pendingPowerOptions.length > 0 ||
    isPause ||
    tutorialBlocked;

  higherBtn.disabled = disableGuessing;
  lowerBtn.disabled = disableGuessing;
}

function renderLocalizedStaticText() {
  const runLogBtn = document.getElementById("run-log-btn");
  if (runLogBtn) {
    runLogBtn.innerHTML = Pips.icon("log") + escapeHtml(getText("action.log"));
    runLogBtn.setAttribute("aria-label", getText("action.log"));
  }
}

function renderHandCard() {
  const handEl = document.getElementById("swap-card");
  if (!handEl) return;

  if (!state.handCard) {
    handEl.innerText = "Empty";
    handEl.className = "";
    return;
  }

  handEl.innerText = describeCard(state.handCard);
  handEl.className = isRed(state.handCard) ? "red" : "black";
}

function buildCheatButtonMarkup(cheat, count = 0) {
  return `<span class="cheat-icon">${PipsItem.draw(cheat.id)}</span>
    <span class="cheat-name">${escapeHtml(cheat.name)}</span>
    ${count > 1 ? `<span class="cheat-stack-count">${count}</span>` : ""}`;
}

function shouldConsumeCheatAfterUse(cheat, result) {
  if (!cheat) return false;
  if (typeof cheat.shouldConsumeResult === "function") {
    return !!cheat.shouldConsumeResult(result);
  }
  return !!cheat.consumeOnUse;
}

function updateCheatOverflowIndicators() {
  const cheatList = document.getElementById("cheat-list");
  const cheatsPanel = document.getElementById("cheats-panel");
  if (!cheatList || !cheatsPanel) return;

  const maxScrollLeft = Math.max(0, cheatList.scrollWidth - cheatList.clientWidth);
  const scrollLeft = Math.max(0, cheatList.scrollLeft);
  const hasOverflow = maxScrollLeft > 6;
  const showLeft = hasOverflow && scrollLeft > 6;
  const showRight = hasOverflow && scrollLeft < maxScrollLeft - 6;

  cheatsPanel.dataset.overflowLeft = showLeft ? "true" : "false";
  cheatsPanel.dataset.overflowRight = showRight ? "true" : "false";
  cheatsPanel.dataset.hasOverflow = hasOverflow ? "true" : "false";
}

function getCheatChoiceRarityLabel(cheat) {
  return (cheat?.rarity || "common").replace(/^\w/, (c) => c.toUpperCase());
}

function hideCheatChoiceFlyout() {
  const flyoutEl = document.getElementById("cheat-choice-flyout");
  if (!flyoutEl) return;
  flyoutEl.className = "hidden";
  flyoutEl.setAttribute("aria-hidden", "true");
  flyoutEl.innerHTML = "";
  flyoutEl.removeAttribute("style");
}

function hidePowerChoiceFlyout() {
  const flyoutEl = document.getElementById("power-choice-flyout");
  if (!flyoutEl) return;
  flyoutEl.className = "hidden";
  flyoutEl.setAttribute("aria-hidden", "true");
  flyoutEl.innerHTML = "";
  flyoutEl.removeAttribute("style");
  if (powerChoiceFlyoutHomeParent && flyoutEl.parentNode !== powerChoiceFlyoutHomeParent) {
    powerChoiceFlyoutHomeParent.insertBefore(flyoutEl, powerChoiceFlyoutHomeNextSibling);
  }
}

function isNewFind(type, id) {
  return !getCollectedItemIds(type).has(id);
}

// Offers are counted before the picker opens. A first sighting and a first
// addition to the album can happen on different runs.
function newOfferBadge(type, id) {
  if (getItemUsageStat(type, id).offered > 1 || !isNewFind(type, id)) return "";
  return '<span class="choice-new">New</span>';
}

function buildPowerChoiceMarkup(power) {
  return `${newOfferBadge("power", power.id)}<span class="choice-icon">${PipsItem.draw(power.id)}</span>
    <span class="choice-top">
      <span class="choice-rarity rarity-${power.rarity || "common"}">${getPowerRarityLabel(power)}</span>
      <span class="choice-name">${escapeHtml(power.name)}</span>
    </span>`;
}

function renderCheatChoiceInfo(infoEl, cheat) {
  if (!cheat) {
    delete infoEl.dataset.cheatId;
    infoEl.replaceChildren();
    return;
  }
  if (infoEl.dataset.cheatId === cheat.id) return;
  infoEl.dataset.cheatId = cheat.id;
  infoEl.innerHTML = `
    <div class="cheat-choice-info-rarity rarity-${cheat.rarity || "common"}">
      ${getCheatChoiceRarityLabel(cheat)}
    </div>
    <div class="cheat-feature">${Pips.icon("sparkle","glint")}${PipsItem.draw(cheat.id)}${Pips.icon("sparkle","shine")}</div>
    <h2>${escapeHtml(cheat.name)}</h2>
    <p class="cheat-choice-info-copy">${escapeHtml(getCheatDescription(cheat))}</p>
    <button type="button" id="collect-cheat-btn" class="primary-btn">Collect</button>`;
}

function completeCheatChoiceSelectionAnimation(followup) {
  hideCheatChoiceFlyout();
  clearPendingCheatChoiceTimer();
  state.cheatChoiceAnimating = null;
  if (typeof runDeferredCheatChoiceFollowup === "function") {
    runDeferredCheatChoiceFollowup(followup);
    window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
    return;
  }
  render();
  window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
}

function beginCheatChoiceSelection(index, buttonEl) {
  const cheat = state.pendingCheatOptions[index];
  if (!cheat || !buttonEl || state.cheatChoiceAnimating) return;

  if (shouldUseReducedEffects()) {
    pickCheatFromChoice(index);
    flushPendingExperienceBonusesIfReady();
    return;
  }
  const choiceCards = Array.from(document.querySelectorAll("#cheat-choice-list .cheat-choice-card"));
  choiceCards.forEach((el) => {
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.transform = "none";
    el.style.opacity = "1";
    el.classList.remove("choice-intro");
  });
  void buttonEl.offsetWidth;

  const optionsSnapshot = state.pendingCheatOptions.map((option) => ({ ...option }));
  const icon = document.querySelector(".cheat-feature") || buttonEl;
  const prize = cheat.id === "green_energy_boost" ? null : PipsFX.find(icon, cheat, "Cheat", isNewFind("cheat", cheat.id));
  const sourceRect = prize?.placement || icon.getBoundingClientRect();
  const selectionResult = pickCheatFromChoice(index, { deferFollowup: true, suppressRender: true });

  if (cheat.id === "green_energy_boost") {
    PipsFX.burst(document.getElementById("header-energy-metric"), "streak", "gold");
    hideCheatChoiceFlyout();
    clearPendingCheatChoiceTimer();
    state.cheatChoiceAnimating = null;
    state.cheatChoicePreviewIndex = -1;
    cheatChoiceConfirmIndex = -1;
    cheatChoiceConfirmAfter = 0;
    if (typeof runDeferredCheatChoiceFollowup === "function") {
      runDeferredCheatChoiceFollowup(selectionResult?.followup || { type: "render" });
      window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
      return;
    }
    render();
    window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
    return;
  }

  state.cheatChoiceAnimating = {
    closeMs: prize?.duration,
    stage: "closing",
    started: false,
    selectedIndex: index,
    cheat: selectionResult?.cheat || { ...cheat },
    optionsSnapshot,
    sourceRect: {
      left: sourceRect.left,
      top: sourceRect.top,
      width: sourceRect.width,
      height: sourceRect.height,
    },
    targetEntryId: selectionResult?.targetEntryId || cheat.id,
    followup: selectionResult?.followup || { type: "render" },
  };
  state.cheatChoicePreviewIndex = -1;
  cheatChoiceConfirmIndex = -1;
  cheatChoiceConfirmAfter = 0;
  render();
}

function getCheatChoiceFlyTargetRect(targetEntryId, fallbackEl) {
  if (targetEntryId === "nudge_up" || targetEntryId === "nudge_down") {
    const nudgeTargetEl = document.getElementById(targetEntryId === "nudge_up" ? "nudge-up-btn" : "nudge-down-btn");
    const nudgeTargetRect = nudgeTargetEl?.getBoundingClientRect();
    if (nudgeTargetRect?.width && nudgeTargetRect?.height) {
      return nudgeTargetRect;
    }
  }

  const targetEl = document.querySelector(`#cheat-list [data-cheat-entry-id="${CSS.escape(targetEntryId || "")}"]`);
  const targetRect = (targetEl || fallbackEl)?.getBoundingClientRect();
  return targetRect;
}

function beginPowerChoiceSelection(index, buttonEl) {
  const power = state.pendingPowerOptions[index];
  if (!power || !buttonEl || state.powerChoiceAnimating) return;

  if (shouldUseReducedEffects()) {
    pickPowerFromChoice(index);
    window.appShellRefreshTopBar?.();
    flushPendingExperienceBonusesIfReady();
    return;
  }
  const optionEls = Array.from(document.querySelectorAll("#power-choice-list .power-choice-option"));
  optionEls.forEach((el) => {
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.transform = "none";
    el.style.opacity = "1";
    el.classList.remove("choice-intro");
  });
  void buttonEl.offsetWidth;

  const icon = buttonEl.querySelector(".choice-icon") || buttonEl;
  const prize = PipsFX.find(icon, power, "Power", isNewFind("power", power.id));
  const sourceRect = prize?.placement || icon.getBoundingClientRect();
  state.powerChoiceAnimating = {
    closeMs: prize?.duration,
    stage: "closing",
    started: false,
    selectedIndex: index,
    power: { ...power },
    optionsSnapshot: state.pendingPowerOptions.map((option) => ({ ...option })),
    sourceRect: {
      left: sourceRect.left,
      top: sourceRect.top,
      width: sourceRect.width,
      height: sourceRect.height,
    },
  };
  render();
}

function getChoiceFlyoutHostRect(flyoutEl) {
  const hostEl = flyoutEl.closest("#game");
  if (!hostEl) {
    return { left: 0, top: 0 };
  }
  const rect = hostEl.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
  };
}

function completePowerChoiceSelectionAnimation() {
  const selectedIndex = state.powerChoiceAnimating?.selectedIndex;
  clearPendingPowerChoiceTimer();
  const shouldHandOffToShellShield = Number.isInteger(selectedIndex) &&
    document.getElementById("top-crowns")?.classList.contains("is-power-stack");
  preservePowerChoiceFlyoutUntilShellSync = shouldHandOffToShellShield;
  state.powerChoiceAnimating = null;
  if (Number.isInteger(selectedIndex)) {
    pickPowerFromChoice(selectedIndex);
    if (typeof window.appShellRefreshTopBar === "function") {
      window.appShellRefreshTopBar();
    }
    if (shouldHandOffToShellShield) {
      requestAnimationFrame(() => {
        if (typeof window.appShellRefreshTopBar === "function") {
          window.appShellRefreshTopBar();
        }
        requestAnimationFrame(() => {
          preservePowerChoiceFlyoutUntilShellSync = false;
          hidePowerChoiceFlyout();
        });
      });
    } else {
      hidePowerChoiceFlyout();
    }
    window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
    return;
  }
  preservePowerChoiceFlyoutUntilShellSync = false;
  hidePowerChoiceFlyout();
  render();
  window.setTimeout(flushPendingExperienceBonusesIfReady, 80);
}

function getPowerChoiceFlightTargetRect(powerId = "") {
  const shellSlotEl = document.getElementById("top-crowns");
  if (shellSlotEl && shellSlotEl.classList.contains("is-power-stack")) {
    const wasHidden = shellSlotEl.hidden;
    if (wasHidden) shellSlotEl.hidden = false;
    const shellTargetEl =
      (powerId && shellSlotEl.querySelector('[data-power-id="' + CSS.escape(powerId) + '"]')) ||
      shellSlotEl.querySelector(".top-power-stack-item.pending-power-target") ||
      shellSlotEl.querySelector(".top-power-stack-item:last-child") ||
      shellSlotEl.querySelector(".top-power-stack");
    const shellRect = shellTargetEl?.getBoundingClientRect();
    if (wasHidden) shellSlotEl.hidden = true;
    if (shellRect?.width > 0 && shellRect?.height > 0) {
      return shellRect;
    }
  }

  return null;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function lerp(start, end, t) {
  return start + ((end - start) * t);
}

function animatePowerChoiceFlyoutToTarget(flyoutEl, animation, sourceRect, targetRect) {
  const startCenterX = sourceRect.left + (sourceRect.width / 2);
  const startCenterY = sourceRect.top + (sourceRect.height / 2);
  const endCenterX = targetRect.left + (targetRect.width / 2);
  const endCenterY = targetRect.top + (targetRect.height / 2);
  const startWidth = Math.max(1, sourceRect.width);
  const startHeight = Math.max(1, sourceRect.height);
  const endWidth = Math.max(1, targetRect.width);
  const endHeight = Math.max(1, targetRect.height);
  const startedAt = performance.now();

  function applyFrame(progress) {
    const eased = easeOutCubic(Math.max(0, Math.min(1, progress)));
    const width = lerp(startWidth, endWidth, eased);
    const height = lerp(startHeight, endHeight, eased);
    const centerX = lerp(startCenterX, endCenterX, eased);
    const centerY = lerp(startCenterY, endCenterY, eased);
    flyoutEl.style.left = `${centerX - (width / 2)}px`;
    flyoutEl.style.top = `${centerY - (height / 2)}px`;
    flyoutEl.style.setProperty("--flyout-width", `${width}px`);
    flyoutEl.style.setProperty("--flyout-height", `${height}px`);
  }

  applyFrame(0);
  function step(now) {
    if (!state.powerChoiceAnimating || state.powerChoiceAnimating !== animation) return;
    const progress = (now - startedAt) / POWER_CHOICE_FLY_MS;
    applyFrame(progress);
    if (progress >= 1) {
      powerChoiceAnimationFrame = 0;
      PipsFX.burst(targetRect,"ping","gold");
      completePowerChoiceSelectionAnimation();
      return;
    }
    powerChoiceAnimationFrame = requestAnimationFrame(step);
  }

  powerChoiceAnimationFrame = requestAnimationFrame(step);
}

function playPendingPowerChoiceAnimation() {
  const animation = state.powerChoiceAnimating;
  if (!animation) {
    if (!preservePowerChoiceFlyoutUntilShellSync) hidePowerChoiceFlyout();
    return;
  }

  if (animation.stage === "closing") {
    if (animation.started) return;
    animation.started = true;
    clearPendingPowerChoiceTimer();
    powerChoiceAnimationTimer = setTimeout(() => {
      powerChoiceAnimationTimer = null;
      if (!state.powerChoiceAnimating || state.powerChoiceAnimating !== animation) return;
      state.powerChoiceAnimating.stage = "flying";
      state.powerChoiceAnimating.started = false;
      render();
    }, animation.closeMs || POWER_CHOICE_CLOSE_MS);
    return;
  }

  if (animation.stage !== "flying" || animation.started) return;

  const flyoutEl = document.getElementById("power-choice-flyout");
  window.appShellRefreshTopBar?.();
  const targetRect = getPowerChoiceFlightTargetRect(animation.power?.id);
  if (!flyoutEl || !targetRect || !animation.power) {
    completePowerChoiceSelectionAnimation();
    return;
  }

  animation.started = true;
  clearPendingPowerChoiceTimer();

  if (flyoutEl.parentNode && flyoutEl.parentNode !== document.body) {
    powerChoiceFlyoutHomeParent = flyoutEl.parentNode;
    powerChoiceFlyoutHomeNextSibling = flyoutEl.nextSibling;
    document.body.appendChild(flyoutEl);
  }

  const rarity = animation.power.rarity || "common";
  flyoutEl.className = `power-choice-flyout ${rarity}`;
  flyoutEl.innerHTML = PipsItem.draw(animation.power.id);
  flyoutEl.setAttribute("aria-hidden", "true");

  const source = animation.sourceRect;
  flyoutEl.style.left = `${source.left}px`;
  flyoutEl.style.top = `${source.top}px`;
  flyoutEl.style.setProperty("--flyout-width", `${source.width}px`);
  flyoutEl.style.setProperty("--flyout-height", `${source.height}px`);
  flyoutEl.style.opacity = "1";
  flyoutEl.style.transform = "none";
  flyoutEl.classList.remove("is-moving");
  void flyoutEl.offsetWidth;
  animatePowerChoiceFlyoutToTarget(flyoutEl, animation, source, targetRect);
}

function playPendingCheatChoiceAnimation() {
  const animation = state.cheatChoiceAnimating;
  if (!animation) {
    hideCheatChoiceFlyout();
    return;
  }

  if (animation.stage === "closing") {
    if (animation.started) return;
    animation.started = true;
    clearPendingCheatChoiceTimer();
    cheatChoiceAnimationTimer = setTimeout(() => {
      cheatChoiceAnimationTimer = null;
      if (!state.cheatChoiceAnimating || state.cheatChoiceAnimating !== animation) return;
      state.cheatChoiceAnimating.stage = "flying";
      state.cheatChoiceAnimating.started = false;
      render();
    }, animation.closeMs || CHEAT_CHOICE_CLOSE_MS);
    return;
  }

  if (animation.stage !== "flying" || animation.started) return;

  const flyoutEl = document.getElementById("cheat-choice-flyout");
  const cheatListEl = document.getElementById("cheat-list");
  if (!flyoutEl || !cheatListEl) return;

  animation.started = true;
  clearPendingCheatChoiceTimer();

  const rarity = animation.cheat?.rarity || "common";
  flyoutEl.className = `cheat-choice-flyout ${rarity}`;
  flyoutEl.innerHTML = PipsItem.draw(animation.cheat.id);
  flyoutEl.setAttribute("aria-hidden", "true");

  const source = animation.sourceRect;
  const hostRect = getChoiceFlyoutHostRect(flyoutEl);
  flyoutEl.style.left = `${source.left - hostRect.left}px`;
  flyoutEl.style.top = `${source.top - hostRect.top}px`;
  flyoutEl.style.removeProperty("width");
  flyoutEl.style.removeProperty("height");
  flyoutEl.style.setProperty("--flyout-width", `${source.width}px`);
  flyoutEl.style.setProperty("--flyout-height", `${source.height}px`);
  flyoutEl.style.opacity = "1";
  flyoutEl.style.transform = "translate3d(0, 0, 0)";
  flyoutEl.classList.remove("is-moving");

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!state.cheatChoiceAnimating || state.cheatChoiceAnimating !== animation) return;
      const targetRect = getCheatChoiceFlyTargetRect(animation.targetEntryId, cheatListEl);
      if (!targetRect) {
        completeCheatChoiceSelectionAnimation(animation.followup);
        return;
      }
      const targetScale = Math.min(
        targetRect.width / Math.max(1, source.width),
        targetRect.height / Math.max(1, source.height)
      );
      const targetLeft = targetRect.left + (targetRect.width / 2) - (source.width / 2);
      const targetTop = targetRect.top + (targetRect.height / 2) - (source.height / 2);
      flyoutEl.classList.add("is-moving");
      flyoutEl.style.opacity = "0.92";
      flyoutEl.style.transform = `translate3d(${targetLeft - source.left}px, ${targetTop - source.top}px, 0) scale(${targetScale})`;

      cheatChoiceAnimationTimer = setTimeout(() => {
        PipsFX.burst(targetRect,"ping","gold");
        completeCheatChoiceSelectionAnimation(animation.followup);
      }, CHEAT_CHOICE_FLY_MS + 20);
    });
  });
}

function renderCheats() {
  const cheatList = document.getElementById("cheat-list");
  if (!cheatList) return;
  const previousScrollLeft = cheatList.scrollLeft;

  if (cheatList.dataset.overflowInit !== "1") {
    cheatList.dataset.overflowInit = "1";
    cheatList.addEventListener("scroll", updateCheatOverflowIndicators, { passive: true });
    window.addEventListener("resize", updateCheatOverflowIndicators, { passive: true });
  }

  const previousCoinRects = new Map(
    Array.from(cheatList.querySelectorAll(".cheat-button[data-cheat-entry-id]"))
      .map((el) => [el.dataset.cheatEntryId, el.getBoundingClientRect()])
  );

  cheatList.innerHTML = "";

  const groupedEntries = [];
  const groupedCheats = new Map();

  state.cheats
    .filter((cheat) => cheat.id !== "nudge_up" && cheat.id !== "nudge_down")
    .forEach((cheat) => {
      const existing = groupedCheats.get(cheat.id);
      if (existing) {
        existing.count += 1;
        return;
      }

      groupedCheats.set(cheat.id, {
        id: cheat.id,
        count: 1,
        cheat,
      });
    });

  groupedEntries.push(...groupedCheats.values());
  const currentCheatCounts = new Map(groupedEntries.map((entry) => [entry.id, entry.count]));

  if (!groupedEntries.length) {
    appendCheatSlots(cheatList, 0);
    updateCheatOverflowIndicators();
    if (!state.cheatChoiceAnimating) {
      lastRenderedCheatCounts = currentCheatCounts;
    }
    return;
  }

  groupedEntries.forEach((entry) => {
    const btn = document.createElement("button");
    const { name: title, rarity = "common" } = entry.cheat;
    const tooltipBody = getCheatDescription(entry.cheat);
    const tutorialCheatUseBlocked = typeof window.isTutorialBlockingCheatUse === "function"
      ? window.isTutorialBlockingCheatUse()
      : false;
    btn.className = `cheat-button ${rarity}`;
    btn.dataset.cheatEntryId = entry.id;
    btn.disabled = tutorialCheatUseBlocked;
    const previousCount = lastRenderedCheatCounts.get(entry.id) || 0;
    const shouldPulseCount = previousCount > 0 && entry.count > previousCount && entry.count > 1;
    if (!state.cheatChoiceAnimating && shouldPulseCount) {
      btn.classList.add("has-count-pulse");
    }
    if (state.cheatChoiceAnimating?.stage === "flying" && state.cheatChoiceAnimating.targetEntryId === entry.id) {
      btn.classList.add("is-receive-target-hidden");
    }

    btn.innerHTML = buildCheatButtonMarkup(entry.cheat, entry.count);
    btn.setAttribute("aria-label", `${title}. ${tooltipBody}`);

    let holdTimer = null;
    let held = false;

    btn.oncontextmenu = (e) => e.preventDefault();

    btn.onpointerdown = () => {
      held = false;
      holdTimer = setTimeout(() => {
        held = true;
        showTooltip(title, tooltipBody, btn);
        const tooltip = document.getElementById("cheat-tooltip");
        if (tooltip) tooltip.dataset.keepOpenOnce = "1";
      }, 300);
    };

    btn.onpointerup = () => {
      clearTimeout(holdTimer);
      if (!held) {
        setTimeout(hideCheatTooltip, 50);
      }
    };

    btn.onpointercancel = () => {
      clearTimeout(holdTimer);
      hideCheatTooltip(true);
    };

    btn.onpointerleave = () => {
      clearTimeout(holdTimer);
      if (!held) {
        hideCheatTooltip(true);
      }
    };

    btn.onpointerenter = event => {
      if (event.pointerType === "mouse" && canUseHoverTooltips()) showCheatTooltip(entry.cheat, btn);
    };
    btn.onfocus = () => {
      if (btn.matches(":focus-visible")) showCheatTooltip(entry.cheat, btn);
    };
    btn.onblur = () => hideCheatTooltip(true);
    btn.onclick = () => {
      if (held) return;
      hideCheatTooltip(true);
      if (typeof window.isTutorialBlockingCheatUse === "function" && window.isTutorialBlockingCheatUse()) {
        state.message = getText("game.tutorialLocked");
        renderMessage();
        return;
      }
      if (state.gameOver || state.pendingRevealAnimation || state.cheatChoiceAnimating || state.pendingCheatOptions.length || state.pendingPowerOptions.length) return;
      if (state.sixSevenArmed) {
        state.message = "6/7 is armed — no other cheats or nudges can be used on this card.";
        render();
        return;
      }
      if ((state.psychoRemaining || 0) > 0) {
        state.message = `Psycho is active - no Cheats or Nudges for ${state.psychoRemaining} more turn${state.psychoRemaining === 1 ? "" : "s"}.`;
        render();
        return;
      }
      if ((state.nineDartRemaining || 0) > 0) {
        state.message = `9 Dart Finish is active - no Cheats or Nudges for ${state.nineDartRemaining} more card${state.nineDartRemaining === 1 ? "" : "s"}.`;
        render();
        return;
      }
      const now = Date.now();
      if (now < cheatUseLockedUntil) return;
      cheatUseLockedUntil = now + CHEAT_USE_BUFFER_MS;

      // Commit the play immediately. Its animation can never spend a Cheat
      // on a later card if the player guesses again during the flight.
      const before = {
        card: describeCard(state.current),
        rank: valueToRank(getCurrentEffectiveValue()),
        source: btn.getBoundingClientRect(),
      };
      const result = entry.cheat.use();
      if (typeof recordItemUsageStat === "function") {
        recordItemUsageStat("cheat", entry.cheat.id, "used");
        if (result && !/^No effect/i.test(String(result))) {
          recordItemUsageStat("cheat", entry.cheat.id, "success");
        }
      }
      const didConsume = shouldConsumeCheatAfterUse(entry.cheat, result);
      const cheatersProsperText = typeof awardCheatersProsperCheatUse === "function"
        ? awardCheatersProsperCheatUse(didConsume)
        : "";
      const cue = PipsFeedback.cheat(entry.cheat, result, didConsume, before);
      if (!shouldUseReducedEffects() && (cue.effect === "swap" || cue.effect === "burn")) {
        const id = cue.effect === "swap" ? "current-card" : "face-down-deck";
        before.outgoing = document.getElementById(id).cloneNode(true);
        before.outgoing.removeAttribute("id");
        before.outgoing.querySelector(".card-badges")?.remove();
      }
      state.message = `${result || cue.label}${cheatersProsperText}`;
      state.tableFeedback = { message: state.message, cue };
      state.temporaryMessageText = "";
      state.temporaryMessageUntil = 0;
      const cheatName = cleanPlayerLogMessage(entry.cheat && entry.cheat.name ? entry.cheat.name : "Cheat");
      const detail = cleanPlayerLogMessage(state.message);
      const cheatOutput = detail.startsWith(cheatName + ": ") ? detail.slice(cheatName.length + 2) : detail;
      addPlayerLogEntry(
        cheatOutput ? `Played ${cheatName}: ${cheatOutput}` : `Played ${cheatName}.`,
        { summary: PipsFeedback.summary(cue) },
      );
      state.lastPlayerLogMessage = cleanPlayerLogMessage(state.message);
      appendRunDebugLog("cheat_used", {
        cheatId: entry.cheat.id,
        cheatName: entry.cheat.name,
        result,
        cheatersProsperTriggered: !!cheatersProsperText,
        cheatsInHandBeforeConsume: state.cheats.map((heldCheat) => heldCheat.id),
        consumeOnUse: !!entry.cheat.consumeOnUse,
        didConsume,
        armedStatesAfterUse: {
          lucky7: !!state.lucky7Armed,
          fiveAlive: !!state.fiveAliveArmed,
          marginForError: !!state.marginForErrorArmed,
          fuzzyLogic: !!state.fuzzyLogicActive,
          stitchInTime: !!state.stitchInTimeArmed,
          sellYourSoul: !!state.sellYourSoulArmed,
          higherHigherHigherRemaining: Number(state.higherHigherHigherRemaining) || 0,
          godSaveKing: !!state.godSaveKingArmed,
          alwaysBetBlack: !!state.alwaysBetBlackArmed,
          redDeadRedemption: !!state.redDeadRedemptionArmed,
          suitsYouSir: !!state.suitsYouSirArmed,
          suitsYouSirSuit: state.suitsYouSirSuit || "",
          oddOneOut: !!state.oddOneOutArmed,
          cursedShield: (Number(state.cursedShieldCharges) || 0) > 0 || !!state.cursedShieldArmed,
          insuranceLives: Number(state.insuranceLives) || 0,
          oneLifeLeftLives: Number(state.oneLifeLeftLives) || 0,
          killerQueenLives: Number(state.killerQueenLives) || 0,
          suitedAndBooted: !!state.suitedAndBootedArmed,
          suitedAndBootedSuit: state.suitedAndBootedSuit || "",
          blankSpaceActive: !!state.blankSpaceActive,
          blankSpaceValue: Number.isFinite(state.blankSpaceValue) ? state.blankSpaceValue : null,
          forcedNextGuess: state.forcedNextGuess || "",
          lockCurrentCardForForcedGuess: !!state.lockCurrentCardForForcedGuess,
          legendaryCheatOfferArmed: !!state.legendaryCheatOfferArmed,
          sixSeven: !!state.sixSevenArmed,
          catch22: !!state.catch22Armed,
          blackjack: !!state.blackjackArmed,
          diamondGeezer: !!state.diamondGeezerArmed,
          cheatACheaterRemaining: Number(state.cheatACheaterRemaining) || 0,
          wlStage: state.wlStage || "",
        },
      });
      if (didConsume) {
        const originalIndex = state.cheats.findIndex((c) => c.id === entry.cheat.id);
        if (originalIndex >= 0) removeCheatAt(originalIndex);
        state.cheatUsesOnCurrentCard = (state.cheatUsesOnCurrentCard || 0) + 1;
        if (entry.cheat.id === "save_scum" && typeof activateSaveScumCheckpoint === "function") {
          activateSaveScumCheckpoint();
        }
      }
      if (typeof window.handleTutorialCheatUsed === "function") {
        window.handleTutorialCheatUsed(entry.cheat, result);
      }
      render();
      PipsFX.playCheat(entry.cheat, before, cue, !!cheatersProsperText);
    };

    cheatList.appendChild(btn);
  });

  appendCheatSlots(cheatList, groupedEntries.length);
  cheatList.scrollLeft = previousScrollLeft;
  // Keep the landing spot visible, even on a long run with a full hand.
  const target = cheatList.querySelector(".is-receive-target-hidden");
  if (target) {
    const windowRect = cheatList.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    if (rect.left < windowRect.left) cheatList.scrollLeft -= windowRect.left - rect.left + 8;
    else if (rect.right > windowRect.right) cheatList.scrollLeft += rect.right - windowRect.right + 8;
  } else {
    animateCheatCoinLayout(cheatList, previousCoinRects);
  }
  updateCheatOverflowIndicators();
  if (!state.cheatChoiceAnimating) {
    lastRenderedCheatCounts = currentCheatCounts;
  }
}

function appendCheatSlots(cheatList, occupiedCount = 0) {
  if ((Number(occupiedCount) || 0) > 0) return;
  const slot = document.createElement("div");
  slot.className = "cheat-slot";
  slot.textContent = "Nudge";
  slot.setAttribute("aria-hidden", "true");
  cheatList.appendChild(slot);
}

function animateCheatCoinLayout(cheatList, previousCoinRects) {
  if (!previousCoinRects?.size || shouldUseReducedEffects()) return;

  requestAnimationFrame(() => {
    cheatList.querySelectorAll(".cheat-button[data-cheat-entry-id]").forEach((coin) => {
      const previousRect = previousCoinRects.get(coin.dataset.cheatEntryId);
      if (!previousRect) return;

      const nextRect = coin.getBoundingClientRect();
      const deltaX = previousRect.left - nextRect.left;
      const deltaY = previousRect.top - nextRect.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;

      coin.animate(
        [
          { transform: `translate3d(${Math.round(deltaX)}px, ${Math.round(deltaY)}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        {
          duration: 260,
          easing: "ease-in-out",
        }
      );
    });
  });
}

function showCheatTooltip(cheat, el) {
  showTooltip(cheat.name, getCheatDescription(cheat), el);
}

function hideCheatTooltip(force = false) {
  const tooltip = document.getElementById("cheat-tooltip");
  if (!tooltip) return;
  if (!force && tooltip.dataset.keepOpenOnce === "1") {
    delete tooltip.dataset.keepOpenOnce;
    return;
  }
  delete tooltip.dataset.keepOpenOnce;
  tooltip.classList.add("hidden");
}

window.hideCheatTooltip = hideCheatTooltip;

function getChoiceCurrentCard(mode = "cheat") {
  if (mode === "power" && Array.isArray(state.pendingRunDeck) && state.pendingRunDeck.length > 0) {
    return state.pendingRunDeck[0];
  }
  if (state.current) return state.current;
  return null;
}

function renderChoiceCurrentCard(el, mode = "cheat", label = "Current card") {
  if (!el) return;
  const card = getChoiceCurrentCard(mode);
  if (!card) {
    el.innerHTML = "";
    el.classList.add("hidden");
    return;
  }

  const cardFaceClass = isJokerCard(card)
    ? "joker-card-face"
    : isRed(card)
      ? "red"
      : "black";
  const cardValue = Number.isFinite(card.value) ? card.value : getCurrentEffectiveValue();
  const cardMarkup = renderCardFaceMarkup(card, cardValue, false, false);
  el.innerHTML = `
    <div class="choice-current-card-label">${label}</div>
    <div class="choice-current-card-visual card-face ${cardFaceClass}" aria-label="${label}: ${describeCard(card)}">
      ${cardMarkup}
    </div>
  `;
  el.classList.remove("hidden");
}

// The tutorial, reward delivery and input lock can update independently.
// Keep each offer's DOM (and focus) alive through all three.
const choiceTimers = new WeakMap();
function syncChoiceLock(container, until, blocked, update) {
  clearTimeout(choiceTimers.get(container));
  const remaining = until - Date.now();
  for (const button of container.querySelectorAll("button")) {
    button.disabled = !!blocked || remaining > 0;
  }
  if (remaining > 0) choiceTimers.set(container, setTimeout(update, remaining));
}

function isNewOffer(list, token, options) {
  const signature = JSON.stringify([token, ...options.map(option => option.id)]);
  if (list.dataset.optionsSignature === signature && list.childElementCount === options.length) return false;
  list.dataset.optionsSignature = signature;
  list.replaceChildren();
  return true;
}

function renderCheatChoice() {
  const container = document.getElementById("cheat-choice-container");
  const list = document.getElementById("cheat-choice-list");
  const infoEl = document.getElementById("cheat-choice-info");
  const currentCardEl = document.getElementById("cheat-choice-current-card");
  if (!container || !list || !infoEl) return;

  const animation = state.cheatChoiceAnimating;
  const choiceOptions = state.pendingCheatOptions.length
    ? state.pendingCheatOptions : animation?.optionsSnapshot || [];
  container.classList.toggle("is-closing", animation?.stage === "closing");
  container.classList.toggle("is-flying", animation?.stage === "flying");

  if (!choiceOptions.length) {
    clearTimeout(choiceTimers.get(container));
    document.body.classList.remove("choice-modal-open", "cheat-choice-open");
    container.classList.add("hidden");
    container.setAttribute("aria-hidden", "true");
    list.replaceChildren();
    if (currentCardEl) {
      currentCardEl.replaceChildren();
      currentCardEl.classList.add("hidden");
    }
    renderCheatChoiceInfo(infoEl, null);
    return;
  }

  document.body.classList.remove("power-choice-open");
  document.body.classList.add("choice-modal-open", "cheat-choice-open");
  container.classList.remove("hidden");
  container.setAttribute("aria-hidden", "false");

  if (isNewOffer(list, state.cheatChoiceIntroToken, choiceOptions)) {
    renderChoiceCurrentCard(currentCardEl, "cheat", "Current card");
    delete infoEl.dataset.cheatId;
    cheatChoiceConfirmIndex = -1;
    cheatChoiceConfirmAfter = 0;
    choiceOptions.forEach((cheat, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-card cheat-choice-card cheat-button ${cheat.rarity || "common"} choice-intro`;
      btn.style.setProperty("--choice-index", String(i));
      btn.dataset.choiceIndex = String(i);
      btn.innerHTML = newOfferBadge("cheat", cheat.id) + buildCheatButtonMarkup(cheat);
      btn.onclick = () => {
        if (btn.disabled || state.cheatChoiceAnimating) return;
        if (state.cheatChoicePreviewIndex !== i) {
          state.cheatChoicePreviewIndex = i;
          cheatChoiceConfirmIndex = i;
          cheatChoiceConfirmAfter = Date.now() + CHEAT_CHOICE_CONFIRM_BUFFER_MS;
          renderCheatChoice();
          return;
        }
        if (cheatChoiceConfirmIndex === i && Date.now() < cheatChoiceConfirmAfter) return;
        beginCheatChoiceSelection(i, btn);
      };
      list.appendChild(btn);
    });
  }

  const previewIndex = animation ? animation.selectedIndex :
    choiceOptions[state.cheatChoicePreviewIndex] ? state.cheatChoicePreviewIndex : 0;
  Array.from(list.children).forEach((btn, i) => {
    btn.setAttribute("aria-pressed", String(previewIndex === i));
    btn.classList.toggle("is-previewed", previewIndex === i);
  });
  renderCheatChoiceInfo(infoEl, choiceOptions[previewIndex]);
  const collect = infoEl.querySelector("#collect-cheat-btn");
  collect.onclick = () => {
    if (!collect.disabled && !state.cheatChoiceAnimating) {
      beginCheatChoiceSelection(previewIndex, list.children[previewIndex]);
    }
  };
  syncChoiceLock(container, state.cheatChoiceLockedUntil,
    animation || window.isTutorialBlockingCheatChoice?.(), renderCheatChoice);
}

function renderPowerChoice() {
  const container = document.getElementById("power-choice-container");
  const list = document.getElementById("power-choice-list");
  const titleEl = document.getElementById("power-choice-title");
  const currentCardEl = document.getElementById("power-choice-current-card");
  const footerEl = document.getElementById("power-choice-footer");

  if (!container || !list) return;

  const animation = state.powerChoiceAnimating;
  clearTimeout(choiceTimers.get(container));
  container.classList.toggle("is-closing", animation?.stage === "closing");
  container.classList.toggle("is-flying", animation?.stage === "flying");
  const choiceOptions = state.pendingPowerOptions.length
    ? state.pendingPowerOptions
    : Array.isArray(animation?.optionsSnapshot)
      ? animation.optionsSnapshot
      : [];
  list.dataset.count = String(choiceOptions.length || 0);

  if (state.powerChoiceRevealPending && !animation) {
    document.body.classList.remove("choice-modal-open", "power-choice-open");
    container.classList.add("hidden");
    container.setAttribute("aria-hidden", "true");
    list.innerHTML = "";
    delete list.dataset.optionsSignature;
    if (currentCardEl) {
      currentCardEl.innerText = "";
      currentCardEl.classList.add("hidden");
    }
    return;
  }

  if (!choiceOptions.length) {
    document.body.classList.remove("choice-modal-open", "power-choice-open");
    container.classList.add("hidden");
    container.setAttribute("aria-hidden", "true");
    list.innerHTML = "";
    delete list.dataset.optionsSignature;
    if (currentCardEl) {
      currentCardEl.innerText = "";
      currentCardEl.classList.add("hidden");
    }
    return;
  }

  document.body.classList.remove("cheat-choice-open");
  document.body.classList.add("choice-modal-open", "power-choice-open");
  container.classList.remove("hidden");
  container.setAttribute("aria-hidden", "false");

  if (titleEl) {
    titleEl.innerText = state.activePowerAwardReason ? "Pick a bonus Power" : "Pick a Power";
  }
  if (footerEl) {
    footerEl.innerText = "";
    footerEl.hidden = true;
  }
  const updateLocks = () => syncChoiceLock(container, state.powerChoiceLockedUntil,
    animation || window.isTutorialBlockingPowerPick?.(), renderPowerChoice);
  if (!isNewOffer(list, state.powerChoiceIntroToken, choiceOptions)) {
    updateLocks();
    return;
  }
  const powerCardLabel = state.activePowerAwardReason ? "Current card" : "Starting card";
  renderChoiceCurrentCard(currentCardEl, "power", powerCardLabel);

  choiceOptions.forEach((power, i) => {
    const option = document.createElement("div");
    option.className = `power-choice-option ${power.rarity || "common"} choice-intro`;
    option.style.setProperty("--choice-index", String(i));

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `choice-card power-choice-card ${power.rarity || "common"}`.trim();
    btn.setAttribute("aria-describedby", `power-choice-desc-${i}`);
    btn.innerHTML = buildPowerChoiceMarkup(power);

    const desc = document.createElement("div");
    desc.className = "choice-desc";
    desc.id = `power-choice-desc-${i}`;
    const powerDescription = getPowerDescription(power, {
      deckKey: state.pendingDeckKey || state.selectedDeckKey || loadSelectedDeck(),
      levelNumber: state.pendingLevelNumber || state.selectedLevelNumber || loadSelectedLevel(),
    });
    desc.innerText = powerDescription;

    let powerHoldTimer = null;
    let powerHeld = false;

    const showPowerTooltip = () => {
      showTooltip(power.name, powerDescription, btn);
    };

    btn.oncontextmenu = (e) => e.preventDefault();

    btn.onpointerdown = () => {
      powerHeld = false;
      powerHoldTimer = setTimeout(() => {
        powerHeld = true;
        showPowerTooltip();
        const tooltip = document.getElementById("cheat-tooltip");
        if (tooltip) tooltip.dataset.keepOpenOnce = "1";
      }, 300);
    };

    btn.onpointerup = () => {
      clearTimeout(powerHoldTimer);
      if (!powerHeld) {
        setTimeout(hideCheatTooltip, 50);
      }
    };

    btn.onpointercancel = () => {
      clearTimeout(powerHoldTimer);
      hideCheatTooltip(true);
    };

    btn.onpointerleave = () => {
      clearTimeout(powerHoldTimer);
      if (!powerHeld) {
        hideCheatTooltip(true);
      }
    };

    btn.onclick = () => {
      if (powerHeld) return;
      if (btn.disabled || state.powerChoiceAnimating) return;
      hideCheatTooltip(true);
      beginPowerChoiceSelection(i, btn);
    };

    btn.appendChild(desc);
    option.appendChild(btn);
    list.appendChild(option);
  });

  updateLocks();
  if (!state.activePowerAwardReason && state.pendingRunMode !== "daily" && typeof window.maybeStartPowerChoiceTutorial === "function") {
    window.setTimeout(() => window.maybeStartPowerChoiceTutorial(), 0);
  }
}

function renderSeenGrid() {
  const gridWrapEl = document.getElementById("seen-grid-wrap");
  const grid = document.getElementById("seen-grid");
  const labelEl = document.getElementById("seen-grid-label");
  if (!grid || !gridWrapEl) return;

  gridWrapEl.hidden = false;
  const foundCount = state.seenCardIds instanceof Set ? state.seenCardIds.size : 0;
  const gridCardIds = state.gridCardIds instanceof Set ? state.gridCardIds : state.seenCardIds;
  const pendingReveal = state.pendingRevealAnimation;
  const displayedCurrentCard = pendingReveal?.initialDeal
    ? null
    : pendingReveal?.fromCard || state.gameOverDisplayCards?.leftCard || state.current;

  if (seenGridRenderedElement !== grid || seenGridCells.size !== 52) {
    seenGridRenderedElement = grid;
    seenGridCells = new Map();
    grid.innerHTML = "";
    const fragment = document.createDocumentFragment();

    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const card = {
          id: getCardId(suit, rank.r),
          suit,
          rank: rank.r,
          value: rank.v,
        };
        const cell = document.createElement("div");
        cell.dataset.cardId = card.id;
        cell.dataset.suit = suit;
        cell.dataset.rank = rank.r;
        cell.dataset.red = isRed(card) ? "true" : "false";
        seenGridCells.set(card.id, cell);
        fragment.appendChild(cell);
      }
    }

    grid.appendChild(fragment);
  }

  if (labelEl) {
    const deckSize = typeof getCurrentDeckTargetCount === "function" ? getCurrentDeckTargetCount() : 52;
    const label = `${foundCount}/${deckSize}`;
    if (labelEl.dataset.renderValue !== label) {
      labelEl.dataset.renderValue = label;
      labelEl.innerHTML = `<strong>${foundCount}</strong><span>/${deckSize}</span>`;
      labelEl.setAttribute("aria-label", `${foundCount} of ${deckSize} cards found`);
    }
  }

  for (const suit of SUITS) {
    for (const rank of RANKS) {
      const cardId = getCardId(suit, rank.r);
      const cell = seenGridCells.get(cardId);
      if (!cell) continue;
      const card = { id: cardId, suit, rank: rank.r, value: rank.v };
      const seen = gridCardIds.has(cardId) && !(pendingReveal?.revealCard?.id === cardId && !pendingReveal.revealWasInGrid && !pendingReveal.messageReleased);
      const isFresh = state.recentlySeenCardId === cardId;
      const isCurrent = !isJokerCard(displayedCurrentCard) && displayedCurrentCard?.id === cardId;
      const isBanked = state.experienceBankedCardIds instanceof Set && state.experienceBankedCardIds.has(cardId);
      const className = `grid-cell ${seen ? "seen" : ""} ${isFresh ? "fresh" : ""} ${isCurrent ? "current" : ""} ${isBanked ? "xp-banked-source" : ""} ${isRed(card) ? "red" : "black"}`.trim();
      if (cell.className !== className) cell.className = className;
      cell.dataset.seen = seen ? "true" : "false";
      cell.setAttribute("aria-label", `${describeCard(card)} ${seen ? "found" : "not found"}`);

      if (seen && !cell.hasChildNodes()) {
        cell.innerHTML = `<span>${rank.r}</span>${Pips.suitIcon(suit)}`;
      } else if (!seen && cell.hasChildNodes()) {
        cell.replaceChildren();
      }
    }
  }

  let note = document.getElementById("seen-grid-note");
  if (!note) {
    note = document.createElement("div");
    note.id = "seen-grid-note";
    grid.insertAdjacentElement("afterend", note);
  }

  note.className = "seen-grid-note";
  note.hidden = true;
  note.innerText = "";
}

function getVictoryCrown() {
  if (!state.deckCleared || isDevModeRun()) return null;
  const id = state.runMode === "daily" ? "gold" : state.currentDeckKey === "red" ? "orange" : state.currentDeckKey;
  return CROWN_REWARDS.find(crown => crown.id === id);
}

function renderMessage() {
  const el = document.getElementById("message-bar");
  if (!el) return;

  clearTimeout(messageExpiryTimer);
  messageExpiryTimer = null;
  el.classList.remove("is-game-over", "is-victory", "is-awaiting-reveal", "is-expiring", "message-pop");
  el.dataset.messageDensity = "normal";
  const pendingReveal = state.pendingRevealAnimation;
  const temporaryText = state.temporaryMessageText || "";

  if (temporaryText && state.message !== temporaryText) {
    state.temporaryMessageText = "";
    state.temporaryMessageUntil = 0;
  }

  if (state.tableFeedback?.message !== state.message) state.tableFeedback = null;
  if (pendingReveal && !pendingReveal.messageReleased) {
    state.tableFeedback = null;
    el.classList.add("has-message", "is-awaiting-reveal");
    return;
  }

  if (state.victoryMessageActive) {
    addPlayerLogEntry(state.message || "Congratulations!");
    const crown = getVictoryCrown();
    if (crown) {
      el.innerHTML = `<span class="victory-crown" role="img" aria-label="${crown.name}">${Pips.crown(crown.id)}</span>Deck cleared!`;
    } else {
      el.innerText = state.deckCleared ? "Deck cleared!" : getShortPlayerMessage(state.message || "Congratulations!");
    }
    state.victoryMessageJustReleased = false;
    el.classList.add("has-message", "is-victory");
    return;
  }

  if (state.gameOver && state.gameOverMessageReady === false) {
    el.innerText = "";
    el.classList.remove("has-message");
    return;
  }

  if (pendingReveal?.messageReleased && state.message && !state.gameOver && !state.temporaryMessageText) {
    state.temporaryMessageText = state.message;
    state.temporaryMessageUntil = Date.now() + 2000;
  }

  if (state.temporaryMessageText && state.temporaryMessageUntil > 0) {
    const remainingMs = state.temporaryMessageUntil - Date.now();
    if (remainingMs <= 0) {
      el.classList.add("has-message", "is-expiring");
      const expiringText = state.temporaryMessageText;
      clearTimeout(messageFadeTimer);
      messageFadeTimer = setTimeout(() => {
        if (state.message === expiringText && state.temporaryMessageText === expiringText) {
          state.message = "";
        }
        if (state.temporaryMessageText === expiringText) {
          state.temporaryMessageText = "";
          state.temporaryMessageUntil = 0;
        }
        messageFadeTimer = null;
        renderMessage();
      }, 170);
      return;
    }

    messageExpiryTimer = setTimeout(renderMessage, remainingMs);
  }

  if (state.gameOver) {
    addPlayerLogEntry(state.message || "Game over.");
    el.innerText = state.deckCleared ? "Deck cleared!" : "Game over";
    el.classList.add("is-game-over");
    if (pendingReveal) pendingReveal.messageJustReleased = false;
    state.gameOverMessageJustReleased = false;
    el.classList.add("has-message");
    return;
  }

  if (!state.message) {
    el.innerText = "";
    el.classList.remove("has-message");
    return;
  }

  if (!state.tableFeedback) {
    state.tableFeedback = { message: state.message, cue: PipsFeedback.turn(state.message, pendingReveal) };
  }
  const { cue } = state.tableFeedback;
  addPlayerLogEntry(state.message, { summary: PipsFeedback.summary(cue) });
  PipsFeedback.paint(el, cue, state.message);
  if (pendingReveal) pendingReveal.messageJustReleased = false;
  el.classList.add("has-message");
  const densitySteps = ["normal", "compact", "tight"];
  for (const density of densitySteps) {
    el.dataset.messageDensity = density;
    const call = el.firstElementChild;
    if (call.offsetHeight <= el.clientHeight + 1 && call.scrollWidth <= el.clientWidth + 1) {
      return;
    }
  }
  el.dataset.messageDensity = "tight";
}

function renderNextInfo() {
  const el = document.getElementById("next-info");
  if (!el) return;
  el.innerText = "";
}

function isRevealConcealed() {
  const pending = state.pendingRevealAnimation;
  return !!pending && !pending.initialDeal && !pending.messageReleased;
}

function render() {
  if (state.pendingRevealAnimation || state.gameOver || state.pendingCheatOptions.length) PipsFX.endPlay();
  renderLocalizedStaticText();
  if (!state.gameOver && state.gameOverDisplayCards) {
    state.gameOverDisplayCards = null;
  }

  // Resolution runs before the flip. Keep the last painted counters until
  // the face is visible, while still locking controls immediately.
  const concealed = isRevealConcealed();
  if (!concealed) {
    renderScores();
    renderHeaderStatus();
  }
  renderStartPowerSelector();
  renderCheatGuide();
  renderActivePowers();
  renderCurrentCard();
  renderNudgeControls();
  renderFaceDownDeck();
  renderButtons();
  renderHandCard();
  if (!concealed) renderCheats();
  renderCheatProgress();
  renderCheatChoice();
  renderPowerChoice();
  const choosing = !!document.querySelector("#cheat-choice-container:not(.hidden), #power-choice-container:not(.hidden)");
  document.body.classList.toggle("choice-modal-open", choosing);
  document.getElementById("main-layout").inert = choosing;
  if (!concealed) renderSeenGrid();
  renderRestartButton();
  renderMessage();
  renderNextInfo();
  playPendingCardRevealAnimation();
  playPendingCheatChoiceAnimation();
  playPendingPowerChoiceAnimation();
  saveActiveDaily();
}
