"""Read-only ZIP/install/catalog audit; writes the development gallery's review report."""
import csv
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

root = Path(__file__).resolve().parent.parent
archive = Path(sys.argv[1])
catalog = json.loads((root / 'artwork/source-catalog.json').read_text(encoding='utf-8'))['cheats']
manifest = json.loads((root / 'artwork/asset-manifest.json').read_text(encoding='utf-8'))['assets']
active = {c['id']: c for c in catalog if c['included']}
previous = json.loads((root / 'artwork/cheat-import-report.json').read_text(encoding='utf-8'))
refined = {a['id']: a for a in previous['assets'] if a['id'] in previous.get('localRefinements', [])}
assets, issues = [], []
with zipfile.ZipFile(archive) as bundle:
    rows = list(csv.DictReader(io.StringIO(bundle.read('recipe-review.csv').decode('utf-8-sig'))))
    review = {row['key']: row for row in rows}
    pngs = [i.filename for i in bundle.infolist() if i.filename.endswith('.png')]
    if len(set(pngs)) != len(pngs): issues.append('Duplicate ZIP filenames')
    expected = {f'images/artist/cheats/{key}.png' for key in active}
    for filename in sorted(set(pngs) - expected): issues.append('Unexpected PNG: ' + filename)
    for filename in sorted(expected - set(pngs)): issues.append('Missing PNG: ' + filename)
    for key, cheat in active.items():
        filename = f'images/artist/cheats/{key}.png'
        if filename not in pngs: continue
        supplied = bundle.read(filename)
        installed = (root / filename).read_bytes()
        local = refined.get(key)
        known_refinement = local and local.get('importedSha256') == hashlib.sha256(supplied).hexdigest() and local['sha256'] == hashlib.sha256(installed).hexdigest()
        if supplied != installed and not known_refinement: issues.append('Installed bytes differ unexpectedly: ' + filename)
        if supplied[:8] != b'\x89PNG\r\n\x1a\n': issues.append('Invalid PNG signature: ' + filename)
        width, height = struct.unpack('>II', supplied[16:24])
        if supplied[25] != 6: issues.append('Expected RGBA PNG: ' + filename)
        entry = next((a for a in manifest if a['key'] == 'cheats/' + key), None)
        if not entry or entry['filename'] != filename: issues.append('Manifest mismatch: ' + filename)
        note = review.get(key, {})
        if note.get('filename') != filename: issues.append('Review filename mismatch: ' + filename)
        asset = dict(id=key, name=cheat['name'], description=cheat['description'], rarity=cheat['rarity'],
                           filename=filename, width=width, height=height,
                           sha256=hashlib.sha256(installed).hexdigest(), recipe=note.get('recipe', ''), status=note.get('status', ''))
        if known_refinement:
            asset.update({k:local[k] for k in ['importedSha256', 'recipe', 'status']})
        assets.append(asset)
report = dict(archive=archive.name, installed=len(assets), active=len(active), issues=issues,
              inactiveWithoutPng=[c['id'] for c in catalog if not c['included']],
              draftCount=sum(a['status'] == 'draft-needs-mechanics-review' for a in assets),
              localRefinements=list(refined), assets=assets)
(root / 'artwork/cheat-import-report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k != 'assets'}, indent=2))
if issues: sys.exit(1)
