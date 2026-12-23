# Imported Cheat pictograms

Imported `52-cheats-for-codex.zip`: 100 PNGs, matching all 100 active Cheat IDs and their existing manifest filenames. The initial install was byte-for-byte identical to the ZIP. Four icons have since been intentionally refined locally; see cheat-icon-refinements.md. The remaining 96 files retain their original bytes. No filename mismatches, missing mappings or missing active icons were found. All PNGs decode as non-empty transparent 512 × 512 images.

The catalogue also contains 11 inactive Cheats without PNGs. They remain inactive; their existing generated fallbacks are retained. Their IDs are listed in `cheat-import-report.json`.

`recipe-review.csv` is copied from the ZIP without modification. The supplied CSV marks five icons reference-approved and 95 draft-needs-mechanics-review. Four drafts have since been refined locally and recorded separately in the import report. These are illustration review statuses only. No gameplay, names, descriptions, rarities or selection rules were changed to match recipes. Some draft icons reuse the same illustration; each still resolves by its own exact Cheat ID and filename.

The supplied artwork already has navy symbols. The obsolete symbol-coordinate overrides for the earlier five-icon sample have been removed to avoid recolouring the new artwork. PNG colours and alpha are preserved. Visible-bound fitting, the current icon-above-label layout and adaptive live label colours remain in place. A fine light shadow supports navy artwork on purple coins without recolouring it.

## Local review gallery

Start the local server with `npm start`, then open:

<http://127.0.0.1:5252/tools/cheat-gallery.html>

The gallery is restricted to localhost and is not linked from the game or included in the offline pre-cache. It loads the current game catalogue and rendering helpers without loading gameplay/main/input scripts. It shows all 100 active icons grouped by rarity (24 Common, 39 Uncommon, 33 Rare, 4 Legendary), current names/descriptions, filenames, recipes and draft statuses. Tap a coin to preview its selection highlight.

## Verification

Run `node tools/export-artwork-catalog.cjs`, then `python tools/audit-cheat-import.py PATH_TO_ZIP` to compare installed files, hashes, paths, review rows and manifest mappings. The resulting `cheat-import-report.json` includes all 100 filenames and SHA-256 hashes.

With the server running, `node tools/check-cheat-pack.cjs` checks all 100 active PNGs in actual game choices at 320 × 568, 390 × 844 and 412 × 760, label bounds, centring, gaps, rarity backgrounds, preview/tap buffering/selection, unavailable-image fallback and recovery. It also checks every gallery image, current copy, grouping and mobile widths. `check-cheat-choice-art.cjs` remains an alias for this check.

Changed for this import:

- All 100 `images/artist/cheats/*.png` paths listed in `cheat-import-report.json` (five replaced, 95 added).
- `artwork/recipe-review.csv`, `artwork/cheat-import-report.json`, this document and two `verification-cheat-*-mobile.png` screenshots.
- `artwork/asset-manifest.json` and `tools/build-artwork-handoff.py` (remove obsolete sample-symbol overrides).
- `styles.css` (light outline on darker coin backgrounds; no button geometry changes).
- `game.html`, `index.html`, `js/app-shell.js`, `service-worker.js` (cache versions).
- `tools/cheat-gallery.html`, `tools/cheat-gallery.css`, `tools/cheat-gallery.js`.
- `tools/audit-cheat-import.py`, `tools/check-cheat-pack.cjs`, `tools/check-cheat-choice-art.cjs`.
