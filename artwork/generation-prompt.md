You are creating an optional artwork pack for the game 52!.

Read asset-inventory.xlsx (Asset list) or asset-inventory.csv. Work from the rows, not from filenames you invent. Use the prompt column as the complete per-image brief. Every row is a separate file, not a sprite sheet or contact sheet.

1. Start with priority "1 - Main artwork", then supporting assets. Currently excluded items are optional. For priority "4 - Reuse existing art", copy the supplied existing image to the exact filename; do not regenerate it.
2. Produce each image at the exact export_width and export_height in its row. Those are requested delivery sizes, NOT claims that the original generated UI had fixed bitmap dimensions. Native/vector dimensions, CSS sizing rules and measured display sizes are separate columns/sheets.
3. Use PNG with real alpha transparency except the two background textures, which should be opaque. Maintain one consistent premium, playful casino-card-game style. Readable silhouettes at tiny sizes are more important than fine texture. Follow the individual brief and existing reference gallery.
4. Do NOT bake game text, names, charge counters, rarity labels, progress indicators or interaction states into images. Do NOT draw a coin/shield behind per-item symbol artwork: shared coin/shield skins are separate rows. Joker illustrations must leave the quiet areas specified for live HTML captions.
5. Use lowercase paths and exact filenames from the filename column. Keep a transparent safe margin of about 8% for symbols. Shield skins use the original 100:128 SVG canvas; coin skins are circular on a square transparent canvas. UI skins stretch, so keep edge texture simple.
6. Return a ZIP whose root contains images/artist/... with the full directory structure. Also return a completion CSV with key, filename, delivered width, delivered height, status and notes. Never replace unrelated files or change asset IDs.
7. Validate that every completed file is a decodable PNG of the exact dimensions. Do not claim completion for placeholders. If you cannot create a file, mark that row pending: the game's current generated visual will remain as the fallback.

The PNGs are artwork layers. Animation, game rules, live text, disabled/hover/focus styling and hit targets remain in code. Do not attempt to replace the entire game screenshot with a single image.
