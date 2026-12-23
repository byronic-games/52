# 52! (USETHIS)

Mobile-first browser card game (higher/lower) with deck progression, powers, cheats, Normal/Hard Daily modes, Collection/discovery, Profile stats, and a final pure-score Black Deck.

## Start
- On Windows, double-click `Play 52.cmd`. It starts the local server and opens the game.
- Alternatively run `npm start` (requires Node.js).
- Keep the server window open while playing. The address is always `http://127.0.0.1:5252/index.html`; you can bookmark it. Opening the launcher again reuses the existing server.
- Open the game through that address instead of double-clicking `index.html`: browsers block the game's page fetches under `file://`.

## Live / Deploy
- Current public version: `https://byronicman.com/52/`.
- Target deployment URL: `https://onelifeleft.com/52/`.
- Deploy command: `npm run deploy`.
- The deploy script syncs this static site to `/home/onelifeleft/onelifeleft.comejversion/52` using the same DreamHost account/key pattern as OLL Chuckie. Override with `FIFTYTWO_DEPLOY_USER`, `FIFTYTWO_DEPLOY_HOST`, `FIFTYTWO_DEPLOY_PATH`, or `FIFTYTWO_DEPLOY_KEY` if needed.

## Core Pages

- Optional artist artwork: [spreadsheet and handoff](artwork/README.md). Drop the documented PNGs into `images/artist/`; missing files keep the generated visuals. The handoff includes a spreadsheet, CSV, AI prompt and reference images.
- `index.html` - menu/hub
- `game.html` - gameplay
- `daily.html` - daily run + board
- `heroes.html` - heroes board
- `profile.html` - profile/crowns
- `settings.html` - settings/reset
- `shop.html` - Collection: card backs, deck repairs, and discovered Cheats/Powers/Jokers
- `shop-index.html` - card-back shop catalog editor and artwork exporter
- `text-index.html` - shared interface and run-log language editor

## Handover Docs
- `HANDOVER.md` (entry summary)
- `RUNBOOK.md` (smoke tests / ops checks)
- `KNOWN_ISSUES.md` (active risks)
- `NEXT_TASKS.md` (priority queue)
- `DATA_CONTRACTS.md` (Supabase expectations)
- `STATE_MAP.md` (storage keys)
- `AI_STARTER_PROMPT.md` (copy/paste takeover prompt)
- `archive/` (dated, reversible storage for unused imports and prototypes)

## Developer Rules
- Keep unlock order: Blue -> Green -> Yellow -> Orange -> Black. Green unlocks from Blue L1, Yellow from Green L1, Orange from Yellow L1, and Black from clearing every level of Blue/Green/Yellow/Orange.
- Do not wipe local storage unless explicitly requested.
- Keep mobile UX stable first.
- After JS/CSS edits, bump asset query strings in HTML entry pages.
- HTML, JS and CSS revalidate through `.htaccess`. The service worker refreshes code from the network and uses only the current release cache when offline. Keep asset versions aligned in HTML, `js/app-shell.js`, `CACHE_VERSION` and `GAME_ASSET_VERSION` when releasing.

## Visual Layout Notes
- `game.html` owns the gameplay layout skeleton. The main screen is an explicit vertical stack: top spacer, card area, lower spacer, message bar, cheat gap, cheat panel, controls, bottom spacer, memory grid.
- `styles.css` owns the sizing system for that stack. The late-file "Structured vertical layout system" uses container queries and fixed row variables (`--header-height`, `--info-height`, `--cheats-height`, `--buttons-height`) so mobile screens fit without scrolling.
- `js/fullscreen.js` updates `--app-height` from `visualViewport.height`; layout checks should include Android browser chrome and standalone/home-screen mode.
- The `NEW` visuals mode is the default in `game.html` settings. `js/render.js` emits different card markup for `body[data-visuals="new"]`, and `styles.css` maps suit icons from `images/Suits/`.
- Cheat inventory and cheat-choice items are styled as circular rarity coins. Nudge controls are permanent coins beside the cheat window. Power choice and the header power indicator use shield-shaped SVG styling.
- Yellow and Orange runs show remaining Jokers in the compact `next-info` area and use the main message bar for Joker effects.

## Current Priority
- Keep Daily Normal/Hard leaderboards and share links separated and stable across devices.
- Re-check the Android reveal animation after reveal/render changes; it has previously rotated without showing the face during the flip.
- Regression-test deck progression across Blue, Green, Yellow, Orange, and Black after animation/layout changes.

## Recent Ops Notes
- Yellow deck adds harmful Joker hazards from a level-gated pool: Tearless, RONG, Gridless, Nudgeless, Timeless, Cheatless, and Powerless. Jokers are safe/correct reveals and count toward Cheat cadence. Orange combines Blue nudge rewards, Green Energy costs, and Yellow Jokers. Black is the final pure run: no Powers, Cheats, or Nudges.
- Unlock Decks in settings opens Level 1 of every visible deck for testing.
- Players can choose Lower / Higher or Higher / Lower guess button order and Down / Up or Up / Down nudge order in Settings; the controls keep their existing styles.
- Daily has separate Normal and Hard variants. Hard unlocks after Normal is attempted for the date, uses a different seed, ignores permanent card marks such as tears and enchantments, and does not score tears.
- Daily result sharing is enabled on the Daily board. Shares are spoiler-light text snippets: cards found, suit totals for newly completed attempts, and "You've one chance to tackle the same deck" with the Daily URL. The share copy does not name Normal/Hard; the URL still targets the matching variant.
- Daily leaderboard loads retry-upload a completed local Daily attempt when that player's online row is missing for the matching `date_key` + `variant` + `player_id`.
- Supabase `daily_52` rows require `variant`; uniqueness must include variant so Normal and Hard attempts do not block or leak into each other.
- Tutorial highlighting uses a thin yellow focus treatment. Most tutorial copy sits over the grid; the grid step uses a measured focus box. Tutorial guesses are protected until the tutorial completes, including by moving a suitable next card into place when needed.
- Choice modals are intended to hide the gameplay `Higher / Lower` row while open.
- Power offers must include a standard Nudge-starting Power when offering Nudge-support Powers such as Double Bubble, Erratic, or Double Your Luck. Double Bubble doubles Nudge movement; Erratic makes each spent Nudge charge randomly move 0, 1, 2, or 3 before other Nudge multipliers apply; Double Your Luck gives each Nudge charge a 50% chance not to be consumed.
- Recent Power additions:
  - `Insurance`: one broad wrong-guess save, used only after card-specific and other specific saves have had priority.
  - `Lucky Charm`: offers three Cheat selections before the first guess.
- Recent Cheat additions/fixes:
  - `Assemble`: moves the remaining cards of the current, possibly nudged, value to the top of the deck.
  - `Sell Your Soul`: next reveal saves a wrong guess, but a right guess costs all held Cheats and Nudges.
  - `Coming soon`: reports whether the card after next is higher/lower than the current face-down card.
  - `Burn The Next One`: destroys the top face-down card without marking it on the grid and reduces the deck total.
  - `Enchant`: permanently marks the bottom face-down card; if it is the only way to save a wrong guess, it jumps to the top and the enchantment is consumed.
  - `Save Scum`: restores the deck, grid, Cheats, Powers, and run state to its checkpoint on game over.
  - `Next Card Parity`, `Killer Queen`, and reveal-triggered Cheats/Powers should resolve against the revealed card, after any allowed deck manipulation.

## Repairing an update without losing progress

Open `repair.html` on the same game origin (production: `https://onelifeleft.com/52/repair.html`) while online, or choose **Refresh Game Files (Keep Progress)** in Settings/the loading error screen. The standalone page unregisters only the game scope and removes only `byronic-52-` asset caches. It does not clear localStorage, sessionStorage, cookies or IndexedDB. XP, unlocks, card changes, purchases and Daily history remain. A progress-backup download is also available. Do not tell players to clear all browsing/site data.

Regression checks: `node tools/check-update-recovery.cjs` (local server and Chrome required). Deploy `repair.html`, `js/load-recovery.js`, `.htaccess`, the versioned HTML/assets and the updated service worker together. Existing installations need the new release or can open the repair URL directly after it is deployed.
