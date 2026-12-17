// Dunne laag om de Apps Script-webapp: GET voor de config, POST als text/plain (geen preflight).
var Api = (function () {
  function leesJson(antwoord) {
    return antwoord.json();
  }
  function haalConfig() {
    return fetch(API_URL + (API_URL.indexOf('?') === -1 ? '?' : '&') + 'actie=config', { method: 'GET' }).then(leesJson);
  }
  function stuur(object) {
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(object)
    }).then(leesJson);
  }
  return { haalConfig: haalConfig, stuur: stuur };
})();
