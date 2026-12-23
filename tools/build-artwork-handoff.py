"""Build the artist XLSX, CSV, runtime manifest and prompt using Python's stdlib.
Run node tools/export-artwork-catalog.cjs first. No third-party packages required.
"""
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED
import csv, json, struct, html

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artwork'
catalog = json.loads((OUT / 'source-catalog.json').read_text(encoding='utf-8'))
measurements = json.loads((OUT / 'display-measurements.json').read_text(encoding='utf-8')) if (OUT / 'display-measurements.json').exists() else []
assets = []

def add(key, category, name, brief, selector='', mode='replace', size=(512,512), source='', native='Responsive CSS/text; no intrinsic bitmap size', priority='2 - Supporting', reference='', sizing='Responsive; see Display sizes sheet', live='All names, counts and state labels stay live in HTML'):
    assets.append(dict(key=key, category=category, name=name, filename=f'images/artist/{key}.png', mode=mode,
                       selector=selector, export_width=size[0], export_height=size[1], native=native,
                       sizing=sizing, source=source, priority=priority, reference=reference, live=live, brief=brief))

for item in catalog['cheats']:
    add('cheats/'+item['id'], 'Cheat symbol', item['name'],
        f"A single clear visual metaphor for this card-game effect: {item['description']} Current shorthand: {item['glyph']}. Keep the design simple enough to read at 18-30 CSS pixels. Do not draw a coin, frame or text; the game supplies those separately.",
        source='js/render.js::buildCheatButtonMarkup / getCheatIcon; styles.css::.cheat-icon',
        priority='1 - Main artwork' if item['included'] else '3 - Currently excluded',
        sizing='Cheat icon: clamp(1rem,4.8cqw,1.8rem), line-height:1. Coins: clamp(74px,20cqw,108px), constrained by row height.', reference=item['glyph'])
for item in catalog['powers']:
    add('powers/'+item['id'], 'Power symbol', item['name'],
        f"A single clear emblem for this persistent power: {item['description']} Current shorthand: {item['glyph']}. No shield, text, digits or border: the rarity shield and labels are separate. Must remain recognizable in a tiny header shield.",
        source='js/powers.js::getPowerIcon; js/render.js::buildPowerChoiceShieldMarkup; js/app-shell.js::buildShellPowerStackMarkup',
        priority='1 - Main artwork' if item['included'] else '3 - Currently excluded',
        sizing='Choice icon and header glyph use different responsive containers; same PNG scales to both.', reference=item['glyph'])
for item in catalog['jokers']:
    add('jokers/'+item['id'], 'Joker illustration', item['name'],
        f"A mischievous hazard illustration for {item['name']}: {item['description']} Keep the top 25% and bottom 30% quiet and low contrast for the game's live title and explanation. No lettering, card frame or numbers.",
        mode='skin', size=(704,1024), source='js/render.js::renderCardFaceMarkup; styles.css::.joker-card-face',
        priority='1 - Main artwork', sizing='Full face-up card container, responsive; export uses existing LargeCards 352:512 aspect ratio.')
    add('joker-symbols/'+item['id'], 'Joker collection symbol', item['name']+' small emblem',
        f"A simple emblem matching the {item['name']} Joker illustration, representing: {item['description']} Transparent background; no text or card frame.",
        source='js/app-shell.js::renderCollection; js/collection.js::renderDiscoveryGrid', reference=item.get('icon','?'), sizing='Collection tile / selected-info symbol, responsive.')

for rarity in ['common','uncommon','rare','legendary']:
    colour = {'common':'ivory white','uncommon':'green','rare':'blue','legendary':'purple'}[rarity]
    add('skins/cheat-coin-'+rarity, 'Shared rarity skin', rarity.title()+' Cheat coin',
        f"A clean round {colour} casino token, empty center and no lettering. Keep texture quiet behind the live symbol and name. Transparent outside the circular silhouette. This is a shared base for every {rarity} Cheat.",
        selector=f'.cheat-button.{rarity}:not(.nudge-cheat-button)', mode='skin',
        source='styles.css::.cheat-button / .cheat-choice-card', sizing='Responsive circle: min(clamp(74px,20cqw,108px),100cqh - 2px); aspect-ratio 1:1.')
    parents = '.power-shield-svg, .top-power-shield-svg' if rarity=='common' else ', '.join(f'.{rarity} > {svg}' for svg in ['.power-shield-svg','.top-power-shield-svg'])
    add('skins/power-shield-'+rarity, 'Shared rarity skin', rarity.title()+' Power shield',
        f"An empty {colour} shield silhouette matching the reference's broad upper edge and tapered point. Transparent outside the shield; quiet interior for live labels and the separate Power emblem. No text or central emblem.",
        selector=parents, size=(800,1024), source='js/render.js::POWER_SHIELD_SVG; js/app-shell.js::SHELL_POWER_SHIELD_SVG',
        native='SVG viewBox 0 0 100 128 (vector units, not pixels)', sizing='Choice max width154px, aspect100/128; header and flyout scale the same shield.')

symbols = [
 ('home','Home','#top-home-btn .home-glyph','A simple house silhouette','SVG viewBox 0 0 28 28'),
 ('shop','Shop / basket','#top-shop-btn .sf-icon','A simple shopping basket outline','SVG viewBox 0 0 28 28'),
 ('profile','Profile','#top-profile-btn .sf-icon','A person bust within a circle','SVG viewBox 0 0 28 28'),
 ('menu','Menu','.hamburger-glyph','Three clear horizontal menu lines','Text glyph; no intrinsic bitmap'),
 ('unknown','Unknown item','.setup-card.locked .setup-card-mark','A question-mark shaped mystery emblem without lettering','Text glyph; no intrinsic bitmap'),
 ('home-play','Home Play symbol','#home-play-btn .tile-symbol','A bold spade playing-card suit','Text glyph; no intrinsic bitmap'),
 ('home-daily','Home Daily symbol','#home-daily-btn .tile-symbol','A bold diamond playing-card suit','Text glyph; no intrinsic bitmap'),
 ('home-collection','Home Collection symbol','#home-collection-btn .tile-symbol','A bold five-point star','Text glyph; no intrinsic bitmap'),
 ('nudge-up','Nudge Up symbol','#nudge-up-btn .nudge-symbol','A clear upward arrow','Text glyph; no intrinsic bitmap'),
 ('nudge-down','Nudge Down symbol','#nudge-down-btn .nudge-symbol','A clear downward arrow','Text glyph; no intrinsic bitmap'),
 ('close','Close icon','.help-close-icon, .shell-modal-close','A simple close cross','Text glyph; no intrinsic bitmap'),
 ('blank-card','Blank Space symbol','.blank-space-icon','An empty rectangle with a small magical gleam','Text glyph; no intrinsic bitmap'),
 ('shield-badge','Cursed Shield badge','.card-shield-badge','A compact shield emblem','CSS/glyph; no intrinsic bitmap'),
 ('life-badge','Life badge symbol','.card-life-badge > span:first-child','A single heart symbol','Text glyph; no intrinsic bitmap'),
 ('insurance-badge','Insurance badge symbol','.card-insurance-badge > span:first-child','A small protective insurance shield','Text glyph; no intrinsic bitmap'),
 ('rescue-shield','Shield rescue emblem','.rescue-shield .rescue-glyph, .rescue-token.rescue-shield','A protective shield with a visible fracture','Text glyph and CSS crack; no intrinsic bitmap'),
 ('rescue-queen','Killer Queen rescue emblem','.rescue-queen .rescue-glyph, .rescue-token.rescue-queen','A queen chess crown crossed by a dynamic diagonal strike','Text glyph and CSS strike; no intrinsic bitmap'),
 ('rescue-magic','Magic rescue emblem','.rescue-magic .rescue-glyph, .rescue-token.rescue-magic','A bright magical four-point star','Text glyph; no intrinsic bitmap'),
 ('previous','Previous page arrow','.pager-row > .pager-btn:first-child, #daily-month-prev, #daily-nav-prev','A simple left-pointing chevron','Text glyph; no intrinsic bitmap'),
 ('next','Next page arrow','.pager-row > .pager-btn:last-child, #daily-month-next, #daily-nav-next','A simple right-pointing chevron','Text glyph; no intrinsic bitmap'),
]
for key,name,selector,brief,native in symbols:
    add('ui/'+key,'Interface symbol',name,brief+'. Transparent background, no text.',selector=selector,native=native,
        source='index.html / game.html / js/render.js / js/app-shell.js',size=(256,256))
for colour in ['blue','green','orange','gold']:
    add('ui/crown-'+colour,'Achievement symbol',colour.title()+' crown',
        f'A small bold {colour} royal crown, transparent background, no text. Match the other three achievement crowns.',
        selector='.crown-'+colour,source='js/leaderboard.js::getCrownBadgesHtml; profile.css / heroes.css::.crown-icon',
        size=(256,256),sizing='Font-size 1.04em, line-height1; scales with profile/leaderboard text.')
for suit,name in [('♠','spades'),('♥','hearts'),('♦','diamonds'),('♣','clubs')]:
    add('effects/grid-suit-'+name,'Animated particle',name.title()+' grid trail',
        f"A single luminous {name} suit symbol on a small warm-white disc. Transparent outside the disc. No motion blur: the game supplies the flight animation.",
        selector=f'.grid-suit-trail[data-suit="{suit}"]',source='js/render.js::playRevealGridAccent',native='24 x 24 CSS px particle (fixed)',size=(192,192),sizing='Fixed 24 x 24 CSS px; animated transform scales 1 -> 1.2 -> 0.5.')

for key,name,selector,size,brief in [
 ('higher','Higher button','#higher-btn',(768,192),'A lime-green rounded control surface, empty center'),
 ('lower','Lower button','#lower-btn',(768,192),'A pink-red rounded control surface, empty center'),
 ('nudge','Nudge control surface','.nudge-cheat-button',(512,640),'An ivory rounded-rectangle control, empty center'),
 ('log','Log button surface','.run-log-button',(256,192),'A dark steel-blue rounded control surface, empty center'),
 ('primary','Primary menu button','.primary-btn',(768,192),'A warm ivory rounded control surface, empty center'),
 ('secondary','Secondary menu button','.secondary-btn',(768,192),'A muted purple rounded control surface, empty center'),
 ('energy','Energy chip','.run-energy-chip',(512,160),'A dark electric-blue pill surface, empty center'),
 ('empty-coin','Empty Cheat slot','.cheat-slot',(512,512),'A subtle empty circular socket with a fine outline'),
 ('home-tile','Home action tile','.tile-btn',(512,640),'An ivory playing-card styled panel with soft rounded corners and an empty center'),
 ('collection-tile','Collection item tile','.item-tile',(512,512),'A quiet dark square card with rounded corners and an empty center'),
 ('modal','Dialog panel','.help-dialog, .shell-modal-panel',(1024,1024),'A quiet dark purple dialog panel, no lettering; keep texture away from center'),
 ('profile-stamp','Profile achievement stamp','.profile-stamp',(512,256),'An empty casino-style achievement stamp surface; the changing rank label remains live'),
]:
    add('skins/'+key,'Interface skin',name,brief+'. No icon, text, count or baked glow. Keep edges simple: this surface stretches to fit several viewport sizes.',
        selector=selector,mode='skin',size=size,source='styles.css / app-shell.css; selector '+selector)

for deck in ['blue','green','yellow','orange','black']:
    add('setup/deck-'+deck,'Deck selection skin',deck.title()+' deck tile',
        f"A {deck} playing-card back texture with a clean repeating geometric pattern. No letter or number: the deck mark stays live.",
        selector=f'.setup-deck-card[data-deck="{deck}"]',mode='skin',size=(704,1024),source='js/app-shell.js::renderSetup; app-shell.css::.setup-card')
for back in catalog['backs']:
    if not back.get('image') and back['id']!='classic':
        add('card-backs/'+back['id'],'Generated card back',back['name'],back['description']+' Full card-back pattern, no lettering. Preserve clear edges and a centered composition.',
            selector='.card-back-cosmetic-'+back['id'].replace('_','-'),mode='skin',size=(704,1024),source='styles.css / shop.css / js/cosmetics.js',priority='1 - Main artwork')
for key,selector,brief in [
 ('table','.app-shell, body:not(.black-deck-active) #game','A very dark aubergine tabletop texture. Low contrast, no objects, figures or lettering. UI legibility takes priority.'),
 ('black-table','body.black-deck-active #game','A dark navy-black starfield, low contrast, no lettering. Keep stars sparse so the live cards remain dominant.'),
]:
    add('backgrounds/'+key,'Background',key.replace('-',' ').title(),brief,selector=selector,mode='skin',size=(1536,2048),source='styles.css / app-shell.css',sizing='Viewport-sized responsive surface; image stretches to available game area.')

for card in catalog['cards']:
    filename=Path(card['filename']).stem
    copy_size=struct.unpack('>II',(ROOT/card['filename']).read_bytes()[16:24])
    add('mini-cards/'+filename,'Generated card-state tile',card['rank']+card['suit']+' card-state thumbnail',
        'Reuse the existing SmallCards PNG listed in the reference column: copy it to the suggested path. Do not regenerate the deck. The image replaces the text-only miniature in card repair/state views; torn/enchantment state indicators remain live.',
        selector=f'.deck-state-card[data-card-id="{card["id"]}"], .profile-card-state-cell[data-card-id="{card["id"]}"]',
        size=copy_size,source='js/app-shell.js::renderDeckState; js/collection.js::renderCardStateGrid',priority='4 - Reuse existing art',reference=card['filename'])

add('effects/confetti','Animated particle','Confetti chip','One decorative confetti chip, no blur or shadows outside its silhouette. Transparent background. The game controls all particle colors, movement and timing.',
    selector='.confetti-piece',mode='skin',size=(160,288),source='styles.css::.confetti-piece; js/logic.js::triggerVictoryConfetti',native='10 x 18 CSS px default; individual particles can override dimensions',sizing='CSS width10px height18px by default; animation and per-particle inline dimensions vary.')
add('effects/sparkle','Animated particle','Enchantment sparkle','One bright gold magical sparkle on transparent background. No motion trails; animation stays in code.',
    selector='.card-enchant-sparkles > span',size=(96,96),source='styles.css::.card-enchant-sparkles span',native='6 x 6 CSS px default',sizing='Default 6 x 6 CSS px; child-specific sizes and opacity animate.')
for side in ['face','back']:
    add('effects/tear-'+side,'Card decoration',side.title()+' torn-corner patch','A small paper-fibre torn-corner patch. Transparent background. Keep art inside the triangular original silhouette; the game still clips the actual card.',
        selector='.tear-mark-face' if side=='face' else '.tear-mark-back, .tear-mark',mode='skin',size=(256,256),source='styles.css::.tear-mark-face / .tear-mark-back',sizing='Square patch: 26% of parent card width, clipped to a triangle.')

STYLE = ('Use a consistent premium playful casino-card-game visual language: clean silhouettes, restrained ivory, charcoal and jewel colors, readable at small sizes, softly dimensional rather than photorealistic. No watermarks, letters, words, numbers or labels. ')
for asset in assets:
    asset['prompt'] = f"Create ONE PNG at exactly {asset['export_width']} x {asset['export_height']} pixels. {'Keep a transparent alpha background outside the artwork.' if asset['category']!='Background' else 'Use an opaque background.'} {STYLE}{asset['brief']} Save as {asset['filename']}."
    asset['reference_390x844'] = next((m['width_height'] for m in measurements if m['key']==asset['key'] and m['viewport']=='390x844'), 'Not visible in measured state; use sizing rule')

manifest = {'schema':1,'base':'images/artist/','format':'PNG','assets':[{k:a[k] for k in ['key','filename','mode','selector']} for a in assets]}
(OUT/'asset-manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
headers=['key','category','name','priority','filename','native','reference_390x844','sizing','export_width','export_height','live','brief','reference','source','mode','selector','prompt']
with (OUT/'asset-inventory.csv').open('w',encoding='utf-8-sig',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=headers);writer.writeheader();writer.writerows({h:a[h] for h in headers} for a in assets)

PROMPT = '''You are creating an optional artwork pack for the game 52!.

Read asset-inventory.xlsx (Asset list) or asset-inventory.csv. Work from the rows, not from filenames you invent. Use the prompt column as the complete per-image brief. Every row is a separate file, not a sprite sheet or contact sheet.

1. Start with priority "1 - Main artwork", then supporting assets. Currently excluded items are optional. For priority "4 - Reuse existing art", copy the supplied existing image to the exact filename; do not regenerate it.
2. Produce each image at the exact export_width and export_height in its row. Those are requested delivery sizes, NOT claims that the original generated UI had fixed bitmap dimensions. Native/vector dimensions, CSS sizing rules and measured display sizes are separate columns/sheets.
3. Use PNG with real alpha transparency except the two background textures, which should be opaque. Maintain one consistent premium, playful casino-card-game style. Readable silhouettes at tiny sizes are more important than fine texture. Follow the individual brief and existing reference gallery.
4. Do NOT bake game text, names, charge counters, rarity labels, progress indicators or interaction states into images. Do NOT draw a coin/shield behind per-item symbol artwork: shared coin/shield skins are separate rows. Joker illustrations must leave the quiet areas specified for live HTML captions.
5. Use lowercase paths and exact filenames from the filename column. Keep a transparent safe margin of about 8% for symbols. Shield skins use the original 100:128 SVG canvas; coin skins are circular on a square transparent canvas. UI skins stretch, so keep edge texture simple.
6. Return a ZIP whose root contains images/artist/... with the full directory structure. Also return a completion CSV with key, filename, delivered width, delivered height, status and notes. Never replace unrelated files or change asset IDs.
7. Validate that every completed file is a decodable PNG of the exact dimensions. Do not claim completion for placeholders. If you cannot create a file, mark that row pending: the game's current generated visual will remain as the fallback.

The PNGs are artwork layers. Animation, game rules, live text, disabled/hover/focus styling and hit targets remain in code. Do not attempt to replace the entire game screenshot with a single image.
'''
(OUT/'generation-prompt.md').write_text(PROMPT,encoding='utf-8')

existing=[]
for p in sorted((ROOT/'images').rglob('*')):
    if not p.is_file() or 'artist' in p.parts:continue
    width=height='';kind=p.suffix.lower().lstrip('.')
    if kind=='png':
        data=p.read_bytes()
        if data[:8]==b'\x89PNG\r\n\x1a\n':width,height=struct.unpack('>II',data[16:24])
    existing.append([p.relative_to(ROOT).as_posix(),kind,width,height,'Existing file; left in place. LargeCards/SmallCards remain the live playing-card artwork.'])

procedural=[
 ['Card flip / slide','Responsive card container','Transform animation, timing and live card face swap','Keep procedural; optional Joker and symbol art moves with its original element.'],
 ['Nudge rank / temporary marks','Responsive text / rank counters','Live values, old-value strikethrough, TEMP chip','Keep as live HTML; no baked numbers.'],
 ['Torn-card silhouette','Card-sized clip-path','CSS polygon actually removes the card corner','Keep procedural; optional tear patch is only a texture layer.'],
 ['Correct / wrong feedback','Card-sized glow and shake','CSS animation and inset borders','Keep procedural; wrong/correct states must remain distinguishable.'],
 ['Enchant aura','Card-sized glow plus moving sparkles','CSS glow and 5 particle nodes','Aura stays procedural; optional sparkle PNG is in Asset list.'],
 ['Rescue feedback','Card-sized border plus emblem and live caption','Timing, danger/rescue colors, animated token flight','Keep animation and captions; optional emblems are in Asset list.'],
 ['Grid trail / stamp','24px particle and responsive cell','JS trajectory and cell scale/brightness animation','Optional suit-particle files in Asset list; animation stays live.'],
 ['Victory confetti','10x18 CSS px default particles','Random colors, scale, position, timing and motion','Optional confetti PNG in Asset list; particle system stays live.'],
 ['XP reward flights','Responsive card clones / counters','Card flight, stagger, total-count animation','Reuse live card art and counters; no separate XP-flight bitmap.'],
 ['Cheat gauge','4 CSS px bar; segment count depends on rules','Live segments, ready glow, aria progress values','Keep procedural so difficulty/Quick Fingers remain accurate.'],
 ['Charge / life / stack counts','Responsive HTML badges','Live counts, count pulses and item grouping','Keep text live. Badge symbols can be replaced independently.'],
 ['Tutorial highlight','Measured target rect','Focus outline, backdrop cutout and throb','Keep procedural; target geometry changes with viewport.'],
 ['Black Deck starfield / background orbs','Viewport-sized layers','Background texture, moving pseudo-element stars, gradient orbs','Optional background texture in Asset list; motion and orb layers remain procedural.'],
 ['Calendar / grades / selection','Responsive grid','Dates, streak, selected cell, completed grade coloring','Keep live UI; no pre-rendered calendar.'],
 ['Rarity/hover/disabled/focus/selected states','Responsive control','Borders, colors, shadows, opacity, focus rings','Keep CSS interaction layers over optional image skins.'],
 ['Typography / wordmark / button labels','Responsive text','52!, Higher/Lower, titles, numbers, scores and descriptions','Keep live text; not artist image tasks.'],
 ['Scroll fades / dividers / modal backdrops','Container-sized masks','Layout and legibility primitives','Keep CSS; not standalone illustrations.'],
 ['Playing-card pips/corners/court fallback','Responsive card markup; some existing image layers','Legacy HTML pips and suit/court files behind current LargeCards/SmallCards artwork','Existing assets listed separately; no request to regenerate the standard deck.'],
]
readme=[['52! ARTWORK HANDOFF',''],['Asset rows',len(assets)],['What this is','A file contract and inventory for OPTIONAL art layers, not screenshots of a fixed-resolution UI.'],
 ['Original dimensions','Generated CSS/text has no native bitmap size. The Native column states this explicitly; Display sizes records measured CSS-pixel bounding boxes. SVG viewBox dimensions are vector units.'],
 ['Measurements','Browser measurements use three viewports and actual game/choice/header/collection states. Unmeasured items are explicitly marked; use their source sizing rules rather than inventing an original pixel size.'],
 ['Export sizes','Requested PNG delivery dimensions. They are separate from original/native dimensions and can be scaled by CSS.'],
 ['Layering','Per-item files replace symbols only. Shared coin and shield skins are separate images. Names, counts and changing values remain live. Joker art is an illustration below its live caption.'],
 ['Drop-in use','Place each PNG at the exact repository-relative filename in Asset list. Refresh the game. Missing or corrupt files leave the old generated visual intact.'],
 ['Retry / caching','Missing files are tried once per page session. Reload after adding a file, or call GameArtwork.retry(). For published releases bump artwork.js query versions and service-worker cache versions.'],
 ['Existing files','Existing images are inventoried separately with real PNG dimensions and remain in use. Do not overwrite them for this task. Mini-card assets can simply reuse the existing SmallCards images.'],
 ['Coverage','Asset list = actionable PNG slots with code support. Procedural effects = dynamic/generated visuals intentionally retained in code, with size notes and optional supporting image slots. Ordinary borders, spacers and live text are not separate image tasks.'],
 ['Source / regeneration','node tools/export-artwork-catalog.cjs, then python tools/build-artwork-handoff.py. Re-measure with tools/check-artwork.cjs when display geometry changes.'],
 ['Reference gallery','Open artwork/reference-gallery.html through the local server. It shows the current symbol names and delivery layers.'],
 ['AI instructions','Pass generation-prompt.md, this workbook/CSV and the reference gallery/assets to the image generation agent.'],
 ['Build date','2026-10-20'],['No generated pack included','This handoff does not generate the final artwork. It defines and tests the game integration.']]

def col_name(n):
    out=''
    while n:n,r=divmod(n-1,26);out=chr(65+r)+out
    return out

def sheet_xml(rows, widths, header=True):
    cols=''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i,w in enumerate(widths,1))
    body=[]
    for ri,row in enumerate(rows,1):
        cells=[]
        for ci,val in enumerate(row,1):
            address=f'{col_name(ci)}{ri}';style='1' if ri==1 and header else '2'
            if isinstance(val,(int,float)):
                cells.append(f'<c r="{address}" s="{style}" t="n"><v>{val}</v></c>')
            else:
                text=escape(str(val or ''))
                cells.append(f'<c r="{address}" s="{style}" t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>')
        body.append(f'<row r="{ri}" ht="{28 if ri==1 else 72}" customHeight="1">'+''.join(cells)+'</row>')
    filters=f'<autoFilter ref="A1:{col_name(len(rows[0]))}{len(rows)}"/>' if header and rows else ''
    return f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>{cols}</cols><sheetData>'+''.join(body)+f'</sheetData>{filters}</worksheet>'

sheets=[('Read me',readme,[30,120]),('Asset list',[headers]+[[a[h] for h in headers] for a in assets],[34,26,30,26,62,48,28,85,16,16,64,100,58,85,15,90,140]),
 ('Display sizes',[['Asset key','Viewport CSS px','State / surface','Measured box CSS px','Width CSS px','Height CSS px','Interpretation']]+[[m['key'],m['viewport'],m['state'],m['width_height'],m['width'],m['height'],'Measured bounding box; responsive, not intrinsic bitmap size'] for m in measurements],[36,22,40,25,18,18,75]),
 ('Existing images',[['Existing file','Type','Intrinsic width px','Intrinsic height px','Treatment']]+existing,[75,14,22,22,100]),
 ('Procedural effects',[['Generated visual','Original sizing','Current implementation','Artist / code treatment']]+procedural,[35,55,85,110]),
 ('AI prompt',[['Instructions','Text']]+[[str(i+1),line] for i,line in enumerate(PROMPT.splitlines()) if line],[16,160])]
with ZipFile(OUT/'asset-inventory.xlsx','w',ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1,len(sheets)+1))+'</Types>')
    z.writestr('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr('xl/workbook.xml','<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+''.join(f'<sheet name="{name}" sheetId="{i}" r:id="rId{i}"/>' for i,(name,_,_) in enumerate(sheets,1))+'</sheets></workbook>')
    z.writestr('xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1,len(sheets)+1))+f'<Relationship Id="rId{len(sheets)+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
    z.writestr('xl/styles.xml','<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF30213F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf fontId="0" fillId="0" borderId="0" xfId="0"/><xf fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
    for i,(_,rows,widths) in enumerate(sheets,1):z.writestr(f'xl/worksheets/sheet{i}.xml',sheet_xml(rows,widths))

gallery='''<!doctype html><html><head><meta charset="utf-8"><title>52! Artwork reference gallery</title><style>body{background:#18121f;color:#f6f0e7;font:14px Arial;padding:24px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:16px}article{padding:16px;background:#2a2134;border-radius:12px;overflow-wrap:anywhere}.sample{font-size:34px;color:#18121f;background:#f6f0e7;border-radius:50%;width:90px;height:90px;display:grid;place-items:center;margin:auto}code{font-size:11px}p{line-height:1.5}</style></head><body><h1>52! Artwork reference gallery</h1><p>This is a symbol/name contact sheet, not a pixel-perfect game screenshot. Original game CSS dimensions are in the workbook. Symbols replace glyphs; shared skins replace coin/shield surfaces; text stays live. Start with the Main artwork rows.</p><main>'''
gallery+=''.join(f'<article><div class="sample">{html.escape(a["reference"] if a["reference"] and not a["reference"].startswith("images/") else "✦")}</div><h3>{html.escape(a["name"])}</h3><p>{html.escape(a["category"])} · {a["export_width"]}×{a["export_height"]}</p><code>{html.escape(a["filename"])}</code><p>{html.escape(a["brief"])}</p></article>' for a in assets)
(OUT/'reference-gallery.html').write_text(gallery+'</main></body></html>',encoding='utf-8')
for a in assets:(ROOT/a['filename']).parent.mkdir(parents=True,exist_ok=True)
(ROOT/'images/artist/README.md').write_text('Drop optional PNGs into the exact paths listed in artwork/asset-inventory.xlsx. Missing/corrupt files keep the current generated fallback. See artwork/generation-prompt.md. Do not rename existing card image files.\n',encoding='utf-8')
(OUT/'README.md').write_text('''# 52! artist handoff

Open asset-inventory.xlsx, starting with Read me. Asset list contains the exact optional PNG filenames, original/vector sizing information, measured CSS-pixel display sizes, suggested export sizes, briefs and per-image prompts.

Give artist-handoff.zip to the artist or image-generation agent with generation-prompt.md. The ZIP includes the workbook, CSV, reference contact sheet, actual game screenshots and all existing image files for reference/reuse. It is the input brief, not a completed artwork pack.

The game is already wired to accept the listed files under images/artist/. Missing or corrupt PNGs preserve the current generated visuals. Names, counters, rarity labels and interaction states remain live. No final artwork has been generated by this handoff.

To regenerate after catalog changes:

    node tools/export-artwork-catalog.cjs
    python tools/build-artwork-handoff.py

To re-measure and validate, run the local server (npm start), then:

    node tools/check-artwork.cjs
    python tools/build-artwork-handoff.py

The browser check requires Windows Chrome (or CHROME_PATH), uses a fresh temporary browser profile and intercepts all backend/art-image test requests. It does not add fake PNGs to the game. Source references are repository-relative paths. Measurements are CSS pixels and include actual responsive contexts; they are not claims of fixed native raster dimensions.
''',encoding='utf-8')
with ZipFile(OUT/'artist-handoff.zip','w',ZIP_DEFLATED) as archive:
    for name in ['asset-inventory.xlsx','asset-inventory.csv','generation-prompt.md','reference-gallery.html','README.md','source-catalog.json']:
        archive.write(OUT/name,name)
    for p in sorted(OUT.glob('reference-*.png')):archive.write(p,'references/'+p.name)
    for p in sorted((ROOT/'images').rglob('*')):
        if p.is_file() and 'artist' not in p.parts:archive.write(p,p.relative_to(ROOT).as_posix())
    archive.write(ROOT/'images/artist/README.md','images/artist/README.md')
print(f'Built {len(assets)} optional PNG slots, {len(measurements)} display measurements and {len(existing)} existing-image references in artwork/asset-inventory.xlsx')
