# Four deterministic icon refinements

Review the four corrected icons at actual 74 × 74 mobile button size:

<http://127.0.0.1:5252/tools/cheat-gallery.html?review=refinements>

The full gallery remains available without the query string. `verification-four-cheats-mobile.png` captures the four-icon view at a 390 × 844 mobile viewport.

- Split the Difference: approved face-up seven and red-backed card with a clear minus between them.
- Corporate Icebreaker: navy speech bubble, two cream dots and one red dot.
- Emergency Services: a nine of hearts with nine centre pips, approved card frame and reused heart artwork, plus a large upward arrow.
- Blackjack: approved ace and king, slightly overlapped, with a large 21 in the composition.

All four remain transparent 512 × 512 PNGs under their original filenames. Individual cards keep exact 5:7 proportions. No Recraft or image-generation API was used. Original card masters were copied unchanged from the existing local generator into `tools/cheat-icon-masters/` for reproducible builds.

Run `python tools/refine-cheat-icons.py` to regenerate only these four PNGs using Pillow. It also updates their hashes and review notes in `cheat-import-report.json`. The original supplied `recipe-review.csv` remains unchanged. The ZIP audit accepts these four recorded refinements and continues to require exact ZIP bytes for the other 96 files.

Names now wrap at spaces and use the available button text width. The renderer measures the longest whole word and reduces its font only when needed; it recalculates on resize and after fonts load. All 100 active names pass checks for intact words, at most three lines, centring, icon separation and label bounds at 320 × 568, 390 × 844 and 412 × 760. Existing selection, fallback and rarity checks also pass. The focused gallery is additionally checked at actual 74-pixel button size.

Files changed for this refinement:

- Four PNGs: `split_the_difference.png`, `corporate_icebreaker.png`, `emergency_services.png`, `blackjack.png` under `images/artist/cheats/`.
- `tools/refine-cheat-icons.py` and four approved source masters under `tools/cheat-icon-masters/`.
- `styles.css`, `js/artwork.js` (whole-word label fitting).
- `tools/cheat-gallery.js`, `tools/cheat-gallery.css` (focused mobile review).
- `tools/check-cheat-pack.cjs`, `tools/audit-cheat-import.py` (word checks, focused gallery and recorded local refinements).
- `artwork/cheat-import-report.json`, this document and verification screenshots.
- Cache versions in `game.html`, `index.html`, `js/app-shell.js`, `service-worker.js`.
