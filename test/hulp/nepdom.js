// Heel kleine nep-DOM om de scripts van de site met Node te testen (geen pakket nodig).
// getElementById maakt een onbekend element ter plekke aan, zodat de pagina-HTML niet nagebouwd hoeft te worden.
const fs = require('node:fs');
const path = require('node:path');
const wortel = path.resolve(__dirname, '..', '..');

class El {
  constructor(naam) {
    this.tagName = String(naam).toUpperCase();
    this.childNodes = []; this.attrs = {}; this.luisteraars = {}; this.parentNode = null;
    this.style = {}; this.hidden = false; this.disabled = false; this.checked = false; this.value = ''; this._tekst = '';
    this.className = ''; this.gespeeld = 0; this.gepauzeerd = 0;
    this.classList = {
      add: (k) => { if (!this.classList.contains(k)) this.className = (this.className + ' ' + k).trim(); },
      remove: (k) => { this.className = this.className.split(' ').filter((x) => x && x !== k).join(' '); },
      contains: (k) => this.className.split(' ').indexOf(k) !== -1
    };
  }
  appendChild(k) { if (k.parentNode) k.parentNode.removeChild(k); k.parentNode = this; this.childNodes.push(k); return k; }
  removeChild(k) { this.childNodes = this.childNodes.filter((x) => x !== k); k.parentNode = null; return k; }
  get firstChild() { return this.childNodes[0] || null; }
  get children() { return this.childNodes; }
  get textContent() { return this._tekst + this.childNodes.map((k) => k.textContent).join(''); }
  set textContent(t) { this.childNodes.forEach((k) => { k.parentNode = null; }); this.childNodes = []; this._tekst = String(t); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(soort, fn) { (this.luisteraars[soort] = this.luisteraars[soort] || []).push(fn); }
  dispatch(soort, ev) {
    const gebeurtenis = Object.assign({ type: soort, target: this, preventDefault() {}, stopPropagation() {} }, ev);
    (this.luisteraars[soort] || []).slice().forEach((fn) => fn(gebeurtenis));
  }
  click() { this.dispatch('click'); }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  play() { this.gespeeld++; return Promise.resolve(); }
  pause() { this.gepauzeerd++; }
  load() {}
  matches() { return false; }
  // alle afstammelingen (in volgorde) die aan de test voldoen
  zoek(test) { const uit = []; this.childNodes.forEach((k) => { if (test(k)) uit.push(k); uit.push(...k.zoek(test)); }); return uit; }
  querySelector(sel) { return this.zoek(kiezer(sel))[0] || null; }
  querySelectorAll(sel) { return this.zoek(kiezer(sel)); }
}
// alleen 'tag' en '.klasse'
function kiezer(sel) {
  return sel.charAt(0) === '.' ? (e) => e.classList.contains(sel.slice(1)) : (e) => e.tagName === sel.toUpperCase();
}

// opties: { reducedMotion, saveData, globals }. -> { window, document, body, laad(bestanden, namen), el(id) }
function maakNepDom(opties) {
  const o = opties || {};
  const perId = {};
  const maak = (naam) => { const e = new El(naam); e.ownerDocument = document; return e; };
  const document = {
    body: null, activeElement: null, title: '',
    createElement: (n) => maak(n),
    createElementNS: (ns, n) => maak(n),
    createTextNode: (t) => { const e = maak('#tekst'); e.textContent = t; return e; },
    getElementById: (id) => {
      const gevonden = body.zoek((e) => e.id === id)[0];
      if (gevonden) return gevonden;
      if (!perId[id]) { perId[id] = maak('div'); perId[id].id = id; body.appendChild(perId[id]); }
      return perId[id];
    },
    querySelectorAll: (s) => body.querySelectorAll(s),
    addEventListener: () => {}
  };
  const body = maak('body');
  document.body = body;
  const window = {
    location: { search: '', hash: '' }, innerWidth: 390, innerHeight: 844,
    addEventListener: () => {}, scrollTo: () => {},
    matchMedia: (v) => ({ matches: /reduced-motion/.test(v) ? !!o.reducedMotion : false })
  };
  const navigator = { connection: { saveData: !!o.saveData } };
  const omgeving = Object.assign({ window, document, navigator }, o.globals || {});
  // laadt bestanden als één script; `namen` komen terug
  function laad(bestanden, namen) {
    const bron = bestanden.map((b) => fs.readFileSync(path.join(wortel, b), 'utf8')).join('\n;\n');
    return new Function(...Object.keys(omgeving), bron + '\nreturn {' + namen.join(',') + '};')(...Object.values(omgeving));
  }
  return { window, document, body, laad, el: (id) => document.getElementById(id) };
}

module.exports = { maakNepDom };
