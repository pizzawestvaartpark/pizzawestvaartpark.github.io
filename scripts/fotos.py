#!/usr/bin/env python3
"""Zet foto's om naar de plaatjes op de bestelpagina (draait alleen lokaal, niet op de site).

Gebruik: python3 scripts/fotos.py <map met foto's> [--uit site/afbeeldingen]

Bestandsnaam = wat het plaatje wordt:
  margherita.jpg      -> pizza-margherita.webp   (id van het recept)
  extra-burrata.heic  -> extra-burrata.webp      (foto bij een extra)
Elke foto: EXIF-draaiing toepassen, vierkant uit het midden, 800x800, alle metadata (ook GPS) weg.
Daarna wordt de fotolijst (lijst.js) bijgewerkt. HEIC werkt alleen als pillow_heif al geinstalleerd is.
"""
import argparse
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

try:
    from PIL import ImageCms
except ImportError:  # zonder kleurbeheer blijven de kleuren zoals ze in het bestand staan
    ImageCms = None

HEIC = False
try:
    import pillow_heif
    pillow_heif.register_heif_opener()
    HEIC = True
except ImportError:
    pass

SOORTEN = {'.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'}


def doelnaam(stam):
    stam = stam.lower().replace('_', '-').replace(' ', '-')
    if not re.fullmatch(r'[a-z0-9-]{2,46}', stam):
        return None
    return stam if stam.startswith(('pizza-', 'extra-')) else 'pizza-' + stam


def naar_srgb(beeld):
    profiel = beeld.info.get('icc_profile')
    if profiel and ImageCms:
        try:
            return ImageCms.profileToProfile(beeld.convert('RGB'), ImageCms.ImageCmsProfile(io.BytesIO(profiel)),
                                             ImageCms.createProfile('sRGB'), outputMode='RGB')
        except Exception:  # kapot profiel: dan gewoon omzetten
            pass
    return beeld.convert('RGB')


def omzetten(bron, doel):
    with Image.open(bron) as beeld:
        recht = ImageOps.exif_transpose(beeld)
        vierkant = ImageOps.fit(naar_srgb(recht), (800, 800), Image.LANCZOS, centering=(0.5, 0.5))
    schoon = Image.new('RGB', vierkant.size)  # nieuw beeld: niets van de oude metadata gaat mee
    schoon.paste(vierkant)
    schoon.save(doel, 'WEBP', quality=82, method=6)


def schrijf_lijst(map_uit):
    # zelfde vorm als schrijfFotoLijst in sync.mjs
    namen = sorted(p.stem for p in map_uit.glob('*.webp') if re.fullmatch(r'(pizza|extra)-[a-z0-9-]+', p.stem))
    (map_uit / 'lijst.js').write_text(
        "// Gemaakt door scripts/sync.mjs; niet met de hand wijzigen.\nvar FOTOS = %s;\n" % json.dumps(namen, separators=(',', ':')),
        encoding='utf-8')
    return namen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('bron', type=Path)
    ap.add_argument('--uit', type=Path, default=Path(__file__).resolve().parent.parent / 'site' / 'afbeeldingen')
    args = ap.parse_args()
    if not args.bron.is_dir():
        sys.exit('Geen map: %s' % args.bron)
    args.uit.mkdir(parents=True, exist_ok=True)
    for bron in sorted(args.bron.iterdir()):
        soort = bron.suffix.lower()
        if soort not in SOORTEN:
            continue
        naam = doelnaam(bron.stem)
        if naam is None:
            print('Overgeslagen (naam): %s' % bron.name)
            continue
        if soort in ('.heic', '.heif') and not HEIC:
            print('Overgeslagen (HEIC vraagt pillow_heif): %s' % bron.name)
            continue
        omzetten(bron, args.uit / (naam + '.webp'))
        print('%s -> %s.webp' % (bron.name, naam))
    print('Lijst: %s' % ', '.join(schrijf_lijst(args.uit)))


if __name__ == '__main__':
    main()
