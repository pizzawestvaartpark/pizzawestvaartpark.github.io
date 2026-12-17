const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('bouw-pages: prod en test krijgen eigen config.js, zonder scripts en apps-script', async () => {
  const { bouwPages } = await import('../scripts/bouw-pages.mjs');
  const wortel = path.join(__dirname, '..');
  const uit = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  try {
    bouwPages(wortel, uit);
    const prod = fs.readFileSync(path.join(uit, 'config.js'), 'utf8');
    const tst = fs.readFileSync(path.join(uit, 'test', 'config.js'), 'utf8');
    assert.match(prod, /^var API_URL = "[^"]*"; var SITE_URL = "https:\/\/pizzawestvaartpark\.github\.io\/"; var OAUTH_CLIENT_ID = "[^"]*";\n$/);
    assert.match(tst, /^var API_URL = "[^"]*"; var SITE_URL = "https:\/\/pizzawestvaartpark\.github\.io\/test\/"; var OAUTH_CLIENT_ID = "[^"]*";\n$/);
    for (const m of [uit, path.join(uit, 'test')]) {
      assert.ok(fs.existsSync(path.join(m, 'index.html')));
      assert.ok(fs.existsSync(path.join(m, 'keuken.html')));
      assert.ok(fs.existsSync(path.join(m, 'regels')));
    }
    assert.doesNotMatch(prod + tst, /LOKAAL/);
    assert.ok(fs.existsSync(path.join(uit, '.nojekyll')));
    for (const naam of ['index.html', 'keuken.html']) {
      const h = fs.readFileSync(path.join(uit, 'test', naam), 'utf8');
      assert.match(h, /<meta name="robots" content="noindex">/, 'test/' + naam);
      assert.equal(h.split('noindex').length, 2, 'precies één keer in test/' + naam);
    }
    assert.doesNotMatch(fs.readFileSync(path.join(uit, 'index.html'), 'utf8'), /noindex/);
    for (const verboden of ['scripts', 'apps-script']) {
      assert.ok(!fs.existsSync(path.join(uit, verboden)));
      assert.ok(!fs.existsSync(path.join(uit, 'test', verboden)));
    }
  } finally {
    fs.rmSync(uit, { recursive: true, force: true });
  }
});
