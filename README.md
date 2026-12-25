# 52!

Mobile-first browser card game (higher/lower) with deck progression, powers, cheats, Normal/Hard Daily modes, Collection/discovery, Profile stats, and a final pure-score Black Deck.

## Start
- On Windows, double-click `Play 52.cmd`. It starts the local server and opens the game.
- Alternatively run `npm start` (requires Node.js).
- Keep the server window open while playing. The address is always `http://127.0.0.1:5252/index.html`; you can bookmark it. Opening the launcher again reuses the existing server.
- Open the game through that address instead of double-clicking `index.html`: browsers block the game's page fetches under `file://`.

## Web beta
- [Play the Pips beta](https://onelifeleft.com/52/beta/). The [original game](https://onelifeleft.com/52/) stays at its existing address.
- A first visit copies saved progress in the same browser. Later beta changes stay in separate storage. Leaderboards still use the existing service.
- Preview with `DRY_RUN=1 npm run deploy:beta`. Publish the player files to `/52/beta/` with `npm run deploy:beta`. The separate `npm run deploy` command targets the original game.
- The deploy script syncs this static site to `/home/onelifeleft/onelifeleft.comejversion/52` using the same DreamHost account/key pattern as OLL Chuckie. Override with `FIFTYTWO_DEPLOY_USER`, `FIFTYTWO_DEPLOY_HOST`, `FIFTYTWO_DEPLOY_PATH`, or `FIFTYTWO_DEPLOY_KEY` if needed.

## Mobile betas
- Install dependencies with `npm ci`. The apps bundle the game for offline play. Daily links open the web beta and leaderboards need a connection.
- For TestFlight, run `npm run ios:sync:beta` and `npm run ios:open`. The [mobile runbook](RUNBOOK.md#mobile-betas) covers build numbers and tester groups.
- For Android, run `npm run android:apk` on the signing Mac. Share the verified `52-friends-*.apk` in `android/app/build/outputs/apk/beta/`. The Friends package has its own save data and signing key.

## Core Pages

- The [artist handoff](artwork/README.md) preserves the previous PNG set, spreadsheet and references. Pips draws its playing cards and collectible art with the SVG helpers in `js/pips*.js`.
- `index.html` - menu/hub
- `game.html` - gameplay
- `daily.html` - daily run + board
- `heroes.html` - heroes board
- `profile.html` - profile/crowns
- `settings.html` - settings/reset
- `index.html?view=collection` - the album of card backs, Cheats, Powers, Jokers and crowns
- `index.html?view=profile&tab=deck` - deck marks and repairs
- `shop.html` - standalone card-back browser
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

## Pips

- Tap the home screen suggestion to open the recommended deck and level or the current Daily. You can still review the challenge before you start.
- Tap **Play** to choose a deck and level. Pick a Power, then guess Higher or Lower. The arrow keys also work. Correct guesses fill the stars. Tap a Cheat to preview it, then **Collect** to keep it.
- A gold **NEW** sticker flashes the first time you see a Cheat or Power in an offer. You can still earn its collection reveal later if you pass on it.
- **Collection** opens on the first tab with a new find. Tap a marked item or **Take a look** to reveal it. Each tab keeps its sticker until you open every new item on that tab. The home button keeps its sticker until you open them all.
- Tap your crowns on the home screen to open **Collection → Crowns**. Blue, Green, Yellow, Orange, Black and the Daily each have a crown. Tap one to see its goal or clear count. Old wins count towards both new crowns.
- Finish the Black deck to see its full-screen celebration. Choose **Black Crown → Replay** in the album to watch again.
- Tap the result above the cards to open the run log. Badges on the face-up card show active effects and remaining charges.
- Open **Collection → Backs** to try a new look. The 32 standard backs include Pips, 13 milestone rewards and 18 XP purchases. Blush unlocks after 3 correct guesses across runs. The chosen design appears on the home screen, in the deck and on the flip.
- The album also tracks 101 Cheats, 21 Powers and 7 Jokers. Picking a Cheat or Power adds it to the album. You discover a Joker by revealing it.
- Fuzzy Logic is a Legendary Cheat. Once you play it, every wrong guess that misses by exactly one rank is safe for the rest of the run. Nudges count. Aces and Kings do not wrap around for this rule.
- Tap a back in Collection to see its animation. Your chosen back also moves occasionally at home and during a hand. Turn off **Settings → Animate Card Backs** for still artwork while keeping particles and card flips.
- **Settings → Reduced Effects** turns off motion and particles. The game also respects the device’s reduced motion setting. **Fast Reveal** speeds up card flips.

## Artwork

Double Deal is the installed app icon. The tab icon uses a separate 52 design for clarity at 16 pixels. With Playwright and Chromium installed, run `node tools/build-brand.cjs --preview /tmp/pips-art` for the six designs or `node tools/build-brand.cjs --write pair` to rebuild the web and iOS icons, splash screens and both share cards. Run `node tools/build-brand.cjs --android pair` for the Android launcher and themed icons. The Daily has its own preview. Run `node tools/test-brand.cjs` to check the shipped files and metadata.

## UI checks

Run `node tools/local-server.cjs` and use a separate terminal with Playwright available. The checks use temporary browser profiles and block external requests.

```sh
node tools/test-pips.cjs chromium
node tools/test-pips.cjs webkit
node tools/test-gameplay.cjs chromium
node tools/test-gameplay.cjs webkit
node tools/test-collection.cjs chromium
node tools/test-collection.cjs webkit
node tools/test-backs.cjs chromium
node tools/test-backs.cjs webkit
node tools/test-beta.cjs
node tools/check-touch-home.cjs
node tools/check-gauge-wording.cjs
node tools/check-fuzzy-logic.cjs
node tools/check-save-scum.cjs
node tools/check-update-recovery.cjs
```

See [Project overview](PROJECT_OVERVIEW.md) for the layout, SVG artwork and animation code.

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
- The first run has an eight-step tutorial. Its three guided guesses are protected. A blue outline highlights the current control, and the last step highlights the memory grid.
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

Open `repair.html` from the game’s own directory while online, or choose **Refresh game files** from Settings or the loading error screen. The repair page checks connectivity before replacing the service worker and its cached files. The original game uses `byronic-52-` caches and the web beta uses `pips-52-beta-`. The backup includes only that installation’s progress. XP, unlocks, card changes, purchases, Daily history and active sessions stay on the device.

Regression checks: `node tools/check-update-recovery.cjs` (local server, Playwright and Chromium required). Deploy `repair.html`, `js/load-recovery.js`, `.htaccess`, the versioned HTML/assets and the updated service worker together. Existing installations need the new release or can open the repair URL directly after it is deployed.
