const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const wortel = path.join(__dirname, '..');

test('fotolijst: precies de pizza-/extra-webp\'s die er zijn, zodat er geen 404\'s ontstaan', async () => {
  const { schrijfFotoLijst } = await import('../scripts/sync.mjs');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-'));
  try {
    for (const n of ['pizza-b.webp', 'extra-burrata.webp', 'pizza-a.webp', 'pizza.webp', 'pizza-c.jpg', 'sfeer.webp']) fs.writeFileSync(path.join(map, n), 'x');
    assert.deepEqual(schrijfFotoLijst(map), ['extra-burrata', 'pizza-a', 'pizza-b']);
    assert.match(fs.readFileSync(path.join(map, 'lijst.js'), 'utf8'), /var FOTOS = \["extra-burrata","pizza-a","pizza-b"\];\n$/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

const metPillow = spawnSync('python3', ['-c', 'import PIL']).status === 0;

test('fotos.py: draait volgens EXIF, snijdt vierkant, 800x800 webp zonder metadata', { skip: !metPillow && 'Pillow niet beschikbaar' }, () => {
  const bron = fs.mkdtempSync(path.join(os.tmpdir(), 'bron-'));
  const uit = fs.mkdtempSync(path.join(os.tmpdir(), 'uit-'));
  try {
    // liggend 1200x900, links rood en rechts blauw, met "90 graden draaien" en een GPS-blok: na draaien is boven rood
    execFileSync('python3', ['-I', '-c', `
from PIL import Image
i = Image.new('RGB', (1200, 900), (255, 0, 0)); i.paste((0, 0, 255), (600, 0, 1200, 900))
e = Image.Exif(); e[0x0112] = 6; e[0x8825] = {1: 'N', 2: (52.0, 6.0, 0.0)}
i.save(r'${path.join(bron, 'margherita.jpg')}', exif=e.tobytes())
i.save(r'${path.join(bron, 'extra-burrata.png')}')
`]);
    execFileSync('python3', [path.join(wortel, 'scripts', 'fotos.py'), bron, '--uit', uit]);
    assert.ok(fs.existsSync(path.join(uit, 'pizza-margherita.webp')));
    assert.ok(fs.existsSync(path.join(uit, 'extra-burrata.webp')));
    const info = execFileSync('python3', ['-I', '-c', `
from PIL import Image
i = Image.open(r'${path.join(uit, 'pizza-margherita.webp')}')
r = i.convert('RGB')
print(i.size[0], i.size[1], len(i.getexif()), int('exif' in i.info or 'icc_profile' in i.info or 'xmp' in i.info), int(r.getpixel((400, 40))[0] > 200), int(r.getpixel((400, 760))[2] > 200))
`]).toString().trim();
    assert.equal(info, '800 800 0 0 1 1');
    assert.match(fs.readFileSync(path.join(uit, 'lijst.js'), 'utf8'), /"extra-burrata","pizza-margherita"/);
  } finally { fs.rmSync(bron, { recursive: true, force: true }); fs.rmSync(uit, { recursive: true, force: true }); }
});

// de meegeleverde foto's op de site: geen EXIF, XMP of kleurprofiel (dus ook geen GPS)
test('foto\'s op de site bevatten geen metadata', () => {
  const map = path.join(wortel, 'site', 'afbeeldingen');
  for (const n of fs.readdirSync(map).filter((x) => /^(pizza|extra)-.*\.webp$/.test(x))) {
    const inhoud = fs.readFileSync(path.join(map, n)).toString('latin1');
    for (const blok of ['EXIF', 'XMP ', 'ICCP']) assert.ok(!inhoud.includes(blok), n + ' bevat ' + blok);
  }
});
