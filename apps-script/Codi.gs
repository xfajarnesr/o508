/**
 * O508 · pont entre la web i aquest full de Google.
 *
 * Instal·lació (una sola vegada):
 *  1. Crea un full nou (sheets.new) i anomena'l «O508 seguiment».
 *  2. Extensions → Apps Script. Esborra el que hi hagi i enganxa aquest fitxer sencer.
 *  3. Canvia la CLAU de sota per una paraula secreta teva (sense espais) i desa.
 *  4. Implementa → Implementació nova → tipus «Aplicació web».
 *     - Executa com a: Jo
 *     - Qui hi té accés: Qualsevol usuari
 *     Autoritza-ho amb el teu compte (avís «app no verificada» → Avançat → Ves a…).
 *  5. Copia l'URL que acaba en /exec i enganxa-la, amb la clau, a la web: Temes → ⚙ Sincronització.
 *
 * El full tindrà dues pestanyes que es creen soles:
 *  - «dades»:  una fila per clau (repassos, respostes, pla…) amb el valor en JSON.
 *  - «intents»: una fila per cada exercici que registris (data, exercici, punts, error…).
 */
const CLAU = 'canvia-aquesta-clau';

const COLS_INTENTS = ['id', 'data', 'exercici', 'materia', 'any', 'conv', 'num', 'bloc', 'tipus',
  'punts', 'max', 'minuts', 'error', 'repetir', 'nota'];

function full_(nom, capcalera) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    sh.appendRow(capcalera);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, capcalera.length).setFontWeight('bold');
  }
  return sh;
}

function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function llegeixTot_() {
  const kv = {};
  const d = full_('dades', ['clau', 'valor', 'actualitzat']).getDataRange().getValues();
  for (let i = 1; i < d.length; i++) {
    if (!d[i][0]) continue;
    try { kv[d[i][0]] = { v: JSON.parse(d[i][1]), t: Number(d[i][2]) || 0 }; } catch (e) {}
  }
  const s = full_('intents', COLS_INTENTS).getDataRange().getValues();
  const intents = [];
  for (let i = 1; i < s.length; i++) {
    if (!s[i][0]) continue;
    const o = {};
    COLS_INTENTS.forEach((c, j) => (o[c] = s[i][j] instanceof Date ? s[i][j].toISOString().slice(0, 10) : s[i][j]));
    intents.push(o);
  }
  return { ok: true, kv, intents };
}

function doGet(e) {
  if ((e.parameter.clau || '') !== CLAU) return resposta_({ ok: false, error: 'clau' });
  return resposta_(llegeixTot_());
}

function doPost(e) {
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return resposta_({ ok: false, error: 'json' }); }
  if (p.clau !== CLAU) return resposta_({ ok: false, error: 'clau' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (p.accio === 'kv') {
      const sh = full_('dades', ['clau', 'valor', 'actualitzat']);
      const d = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
      const fila = d.findIndex((r) => r[0] === p.key) + 1;
      const valors = [[p.key, JSON.stringify(p.value), p.t || Date.now()]];
      if (fila > 0) sh.getRange(fila, 1, 1, 3).setValues(valors);
      else sh.appendRow(valors[0]);
      return resposta_({ ok: true });
    }
    if (p.accio === 'intent') {
      const sh = full_('intents', COLS_INTENTS);
      sh.appendRow(COLS_INTENTS.map((c) => (p.fila[c] === undefined ? '' : p.fila[c])));
      return resposta_({ ok: true });
    }
    if (p.accio === 'esborra-intent') {
      const sh = full_('intents', COLS_INTENTS);
      const d = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
      const fila = d.findIndex((r) => String(r[0]) === String(p.id)) + 1;
      if (fila > 1) sh.deleteRow(fila);
      return resposta_({ ok: true });
    }
    return resposta_({ ok: false, error: 'accio' });
  } finally {
    lock.releaseLock();
  }
}
