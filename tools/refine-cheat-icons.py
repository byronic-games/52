"""Deterministic local compositions using the existing generator's approved masters.

Requires Pillow. No API calls. Card scaling uses the generator's exact 5:7 rule.
"""
from pathlib import Path
import hashlib
import json
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
MASTERS = Path(__file__).parent / 'cheat-icon-masters'
NAVY, CREAM, RED = '#112b38', '#fff4dc', '#e94343'

def font(size):
    return ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', size)

def card_master(name, width):
    # Same approved card-master assembly as the original deterministic generator.
    image = Image.open(MASTERS / f'card_{name}.png').convert('RGBA')
    assert image.size == (250, 350)
    return image.resize((width, width * 7 // 5), Image.Resampling.LANCZOS)

def nine():
    image = card_master('seven_hearts', 250)
    draw = ImageDraw.Draw(image)
    # Retain the approved frame; reuse its heart artwork for the new rank/pip layout.
    draw.rectangle((15, 15, 235, 335), fill=CREAM)
    draw.text((40, 46), '9', font=font(67), fill='#dc221f', anchor='mm')
    master = Image.open(MASTERS / 'card_seven_hearts.png').convert('RGBA')
    image.alpha_composite(master.crop((22, 83, 61, 120)), (22, 83))
    corner = image.crop((17, 18, 67, 121))
    image.alpha_composite(corner.rotate(180), (183, 229))
    # Reuse an approved heart pip, removing only the cream around its silhouette.
    source = master.crop((57, 54, 116, 112))
    mask = Image.new('L', source.size)
    pixels = source.load()
    mask.putdata([255 if pixels[x, y][0] > 150 and pixels[x, y][1] < 140 and pixels[x, y][2] < 140 else 0
                  for y in range(source.height) for x in range(source.width)])
    source.putalpha(mask)
    pip = source.resize((39, 39), Image.Resampling.LANCZOS)
    for x in (77, 174):
        for y in (83, 142, 208, 267):
            image.alpha_composite(pip if y < 175 else pip.rotate(180), (x-19, y-19))
    image.alpha_composite(pip, (106, 156))
    return image

def centred(image):
    bounds = image.getchannel('A').getbbox()
    art = image.crop(bounds)
    out = Image.new('RGBA', (512, 512))
    out.alpha_composite(art, ((512-art.width)//2, (512-art.height)//2))
    return out

def compose(key):
    image = Image.new('RGBA', (512, 512))
    draw = ImageDraw.Draw(image)
    if key == 'split_the_difference':
        image.alpha_composite(card_master('seven_hearts', 135), (70, 155))
        image.alpha_composite(card_master('back', 135), (307, 155))
        draw.rectangle((225, 240, 287, 258), fill=NAVY)
    elif key == 'corporate_icebreaker':
        draw.rounded_rectangle((81, 119, 431, 354), radius=48, fill=NAVY)
        draw.polygon([(152, 340), (143, 402), (222, 346)], fill=NAVY)
        for x in (163, 256):
            draw.ellipse((x-25, 211, x+25, 261), fill=CREAM)
        # A red third dot distinguishes the lie without extra detail at small sizes.
        draw.ellipse((324, 211, 374, 261), fill=RED)
    elif key == 'emergency_services':
        image.alpha_composite(nine().resize((200, 280), Image.Resampling.LANCZOS), (86, 116))
        draw.polygon([(370, 145), (432, 220), (392, 220), (392, 358), (348, 358), (348, 220), (308, 220)], fill=NAVY)
    elif key == 'blackjack':
        image.alpha_composite(card_master('ace_hearts', 145), (53, 161))
        image.alpha_composite(card_master('king_spades', 145), (143, 144))
        draw.text((375, 250), '21', font=font(112), fill=NAVY, anchor='mm')
    else:
        raise ValueError(key)
    return centred(image)

if __name__ == '__main__':
    keys = ['split_the_difference', 'corporate_icebreaker', 'emergency_services', 'blackjack']
    report_path = ROOT / 'artwork/cheat-import-report.json'
    report = json.loads(report_path.read_text(encoding='utf-8'))
    recipes = ['face-up seven | minus | red-backed card', 'navy speech bubble | two cream dots | one red dot', 'face-up nine of hearts | upward arrow', 'overlapping ace and king | 21']
    for key, recipe in zip(keys, recipes):
        path = ROOT / 'images/artist/cheats' / f'{key}.png'
        compose(key).save(path)
        for asset in report['assets']:
            if asset['id'] == key:
                asset.setdefault('importedSha256', asset['sha256'])
                asset['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
                asset['recipe'] = recipe
                asset['status'] = 'local-refinement-awaiting-review'
        print(path.relative_to(ROOT))
    report['localRefinements'] = keys
    report['draftCount'] = sum(a['status'] == 'draft-needs-mechanics-review' for a in report['assets'])
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
