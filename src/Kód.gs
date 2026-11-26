/**
 * Coff Cleaning – QR-kódos jelenléti rendszer
 * Önálló Apps Script projekt, a Coff Jelenlét táblázatot használja. Lásd a beállítási útmutatót.
 */

const LAP = {
  OBJ: 'Objektumok',
  DOLG: 'Dolgozók',
  ESZK: 'Eszközök',
  NAPLO: 'Bejelentkezések',
  MUSZ: 'Műszakok',
  NAPI: 'Napi jelenlét',
  OSSZ: 'Havi összesítő',
  BEALL: 'Beállítások'
};
const TZ = 'Europe/Budapest';
const MAX_MUSZAK_ORA = 16;           // ennél hosszabb érkezés–távozás párt nem fogad el műszaknak
const AUTO_LEALLITAS_ORA = 8;     // ennyi óra után a rendszer automatikusan leállítja a munkaidőt (Távozást rögzít)
const KESES_PERC = 5;              // ennyi perc késéstől jelöljük a késést (Műszakrend lap)
const ZARAS_ELOTT_PERC = 30;        // műszak vége előtt ennyi perccel jelenik meg a vezetőknek a „ha hazament, állítsd le” lista
const MUSZAK_TURELEM_PERC = 0;      // a műszak végén pontban áll le automatikusan, ha nincs kijelentkezés
const JELEN_LEJARAT_PERC = 0;       // a „Jelen vagyok” gombot a műszak vége előtt legkésőbb ennyi perccel kell megnyomni
const JELEN_LEVONAS_PERC = 30;      // ha nem nyomja meg, ennyi percet vonunk le a műszakból
const JELEN_MIN_ABLAK_PERC = 20;    // a gomb legalább ennyi ideig elérhető a lejárat előtt
const JELEN_KEZDET_MS = 1795256437934; // a bevezetés pillanata: korábbi érkezésekre nincs jelenlét-ellenőrzés
// Levonás csak az ennél későbbi érkezésekre (2026-11-26 19:28): a 11.21–26. közötti levonásokat visszaadtuk,
// mert a gomb láthatósága miatt senki nem tudott igazolni; mostantól a vezetői felület is jelzi, kinek kell nyomnia.
const JELEN_LEVONAS_KEZDET_MS = 1795717695347;
const LAP_JELEN = 'Jelenlét-ellenőrzés';
const ALAP_KORZET = 150;             // méter, ha az objektumnál nincs megadva
const TIPUSOK = ['Érkezés', 'Távozás'];
const TABLAZAT_ID = '1y8QAXBd5XY41EP1u-Mydtef6_9u2UpUZBbb4Olx-9mE'; // a Coff Jelenlét táblázat

function ss_() { return SpreadsheetApp.openById(TABLAZAT_ID); }

/* ---------- Kezdeti beállítás ---------- */

/**
 * Egyszer kell futtatni az Apps Script szerkesztőből.
 * Létrehozza a lapokat és a triggereket (napi összesítő-frissítés, frissítés a Beállítások lapról).
 */
function beallitas() {
  const ss = ss_();
  const fejlecek = {};
  fejlecek[LAP.OBJ] = ['Kód', 'Objektum neve', 'Cím', 'Szélesség (lat)', 'Hosszúság (lng)', 'Körzet (m)', 'QR-link', 'QR-kód'];
  fejlecek[LAP.DOLG] = ['Kód', 'Név', 'Aktív (igen/nem)', 'PIN (4 számjegy)'];
  fejlecek[LAP.ESZK] = ['Eszköz-azonosító', 'Dolgozó kódja', 'Dolgozó neve', 'Regisztrálva', 'Állapot', 'Megjegyzés'];
  fejlecek[LAP.NAPLO] = ['Időpont', 'Dátum', 'Idő', 'Dolgozó kódja', 'Dolgozó neve', 'Objektum kódja', 'Objektum',
    'Típus', 'Eredmény', 'Távolság (m)', 'GPS-pontosság (m)', 'Szélesség', 'Hosszúság'];
  fejlecek[LAP.BEALL] = ['Beállítás', 'Érték'];

  Object.keys(fejlecek).forEach(function (nev) {
    let lap = ss.getSheetByName(nev);
    if (!lap) lap = ss.insertSheet(nev);
    if (lap.getLastRow() === 0) {
      lap.appendRow(fejlecek[nev]);
      lap.getRange(1, 1, 1, fejlecek[nev].length).setFontWeight('bold').setBackground('#E6F3F1');
      lap.setFrozenRows(1);
    }
  });

  const beall = ss.getSheetByName(LAP.BEALL);
  if (beall.getLastRow() < 2) {
    beall.appendRow(['Webapp URL', 'IDE MÁSOLD A WEBAPP LINKJÉT A TELEPÍTÉS UTÁN']);
    beall.appendRow(['Összesítő hónapja (ÉÉÉÉ-HH, üresen: aktuális)', '']);
    beall.appendRow(['Összesítő frissítése most (pipáld be)', false]);
    beall.getRange('B3').setNumberFormat('@');
    beall.getRange('B4').insertCheckboxes();
    beall.setColumnWidth(1, 220);
    beall.setColumnWidth(2, 520);
  }

  const obj = ss.getSheetByName(LAP.OBJ);
  if (obj.getLastRow() < 2) {
    obj.appendRow(['OBJ1', 'Minta objektum (írd át)', 'Budapest, …', 47.4979, 19.0402, ALAP_KORZET]);
  }
  // QR-link és QR-kép képletek az első 100 objektumsorhoz
  const linkek = [], kepek = [];
  const v = /^(en|ja|zh|ko|th|he)/.test(ss.getSpreadsheetLocale()) ? ',' : ';'; // képlet-elválasztó a táblázat nyelve szerint
  for (let r = 2; r <= 101; r++) {
    linkek.push(['=IF(A' + r + '=""' + v + '""' + v + '\'' + LAP.BEALL + '\'!$B$2&"?o="&A' + r + ')']);
    kepek.push(['=IF(G' + r + '=""' + v + '""' + v + 'IMAGE("https://quickchart.io/qr?size=300&margin=1&text="&ENCODEURL(G' + r + ')))']);
  }
  obj.getRange(2, 7, 100, 1).setFormulas(linkek);
  obj.getRange(2, 8, 100, 1).setFormulas(kepek);
  obj.setColumnWidth(8, 160);
  obj.setRowHeights(2, 100, 150);

  const dolg = ss.getSheetByName(LAP.DOLG);
  if (dolg.getLastRow() < 2) {
    dolg.appendRow(['D1', 'Takarító 1 (írd át)', 'igen']);
  }
  dolg.getRange('D1').setValue('PIN (4 számjegy)').setFontWeight('bold').setBackground('#E6F3F1');
  pinekKiosztasa();

  ss.getSheetByName(LAP.NAPLO).getRange('A:A').setNumberFormat('yyyy.mm.dd HH:mm:ss');
  const lap1 = ss.getSheetByName('Munkalap1') || ss.getSheetByName('Sheet1');
  if (lap1 && ss.getSheets().length > 1 && lap1.getLastRow() === 0) ss.deleteSheet(lap1);

  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('szerkesztesFigyelo').forSpreadsheet(TABLAZAT_ID).onEdit().create();
  ScriptApp.newTrigger('napiFrissites').timeBased().everyDays(1).atHour(3).inTimezone(TZ).create();
  ScriptApp.newTrigger('haviOsszesito').timeBased().everyMinutes(10).create();
  figyeloTelepites();
  vezetoLink();
  Logger.log('Kész. Töltsd ki az Objektumok és a Dolgozók lapot, majd telepítsd a webappot.');
}

/** Ha a Beállítások lapon a hónapot vagy a frissítés-pipát módosítják, újraszámolja az összesítőt. */
function szerkesztesFigyelo(e) {
  if (!e || !e.range) return;
  pinSzerkesztesnel_(e);
  const lap = e.range.getSheet();
  if (lap.getName() === LAP.DOLG || lap.getName() === LAP_TER) { try { teruletiNezet(); } catch (x) {} }
  if (lap.getName() !== LAP.BEALL || e.range.getColumn() !== 2) return;
  const sor = e.range.getRow();
  if (sor !== 3 && sor !== 4) return;
  if (sor === 4 && e.range.getValue() !== true) return;
  haviOsszesito();
  lap.getRange('B4').setValue(false);
}

/** Minden éjjel frissíti az összesítőt, és PIN-t ad az új dolgozóknak. */
function napiFrissites() {
  try { kifizetesLap(); } catch (x) {}
  pinekKiosztasa();
  haviOsszesito();
  try { teruletiNezet(); } catch (x) {}
}

/** Minden PIN nélküli dolgozónak egyedi, véletlen 4 jegyű PIN-t ad (a D oszlopba). */
function pinekKiosztasa() {
  const lap = lap_(LAP.DOLG);
  const utolso = lap.getLastRow();
  if (utolso < 2) return;
  const tart = lap.getRange(2, 1, utolso - 1, 4);
  tart.offset(0, 3, utolso - 1, 1).setNumberFormat('@');
  const adat = tart.getDisplayValues();
  const foglalt = {};
  adat.forEach(function (r) { if (/^\d{4}$/.test(r[3])) foglalt[r[3]] = true; });
  adat.forEach(function (r, i) {
    if (!String(r[0]).trim() || /^\d{4}$/.test(r[3])) return;
    let pin;
    do { pin = ('000' + Math.floor(Math.random() * 10000)).slice(-4); } while (foglalt[pin] || pin === '0000');
    foglalt[pin] = true;
    lap.getRange(i + 2, 4).setValue(pin);
  });
}

/** Ha a Dolgozók lapon új sor kerül be, azonnal kap PIN-t. */
function pinSzerkesztesnel_(e) {
  if (e && e.range && e.range.getSheet().getName() === LAP.DOLG && e.range.getColumn() <= 2) pinekKiosztasa();
}

/* ---------- Webapp ---------- */

function doGet(e) {
  if (e && e.parameter && (e.parameter.admin !== undefined || e.parameter.v !== undefined)) {
    return HtmlService.createTemplateFromFile('Vezeto').evaluate()
      .setTitle('Coff – Admin')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  const t = HtmlService.createTemplateFromFile('Index');
  t.objKod = String((e && e.parameter && e.parameter.o) || '').slice(0, 40);
  return t.evaluate()
    .setTitle('Coff Cleaning – Jelenlét')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1');
}

/** Az oldal betöltésekor hívja a telefon. */
function indulas(objKod, eszkoz, ujj, friss) {
  try { autoLeallitas_(); } catch (x) {}
  const obj = objektum_(objKod);
  if (!obj) return { hiba: 'Ismeretlen objektum. Olvasd be újra a kihelyezett QR-kódot.' };
  if (!ervenyesEszkoz_(eszkoz)) return { hiba: 'Hibás eszköz-azonosító. Töltsd újra az oldalt.' };

  let dolg = eszkozDolgozo_(eszkoz);
  let visszaallitva = false;
  if (dolg) {
    ujjMent_(eszkoz, ujj);
  }
  // A telefont csak a saját, véletlen azonosítója alapján ismerjük fel (a típus alapján történő felismerés kikapcsolva).
  // A PIN megadása után a belépés 7 napig érvényes, utána újra PIN kell.
  if (dolg && !belepesErvenyes_(eszkoz, dolg.kod)) dolg = null;
  if (!dolg) {
    const vk = eszkozok_().filter(function (x) { return x.id === eszkoz && x.varakozik; })[0];
    if (vk) return { cim: 'Jóváhagyásra vár', hiba: 'Ez a telefon még nincs jóváhagyva ' + vk.nev + ' nevére. Szólj a területi vezetőnek, hogy hagyja jóvá az admin felületen, aztán töltsd újra az oldalt.' };
    return {
      obj: { nev: obj.nev },
      regisztralt: false,
      // PIN előtt a takarító kiválasztja, hol dolgozik most.
      helyszinek: lap_(LAP.OBJ).getDataRange().getValues().slice(1)
        .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); })
        .map(function (r) { return { kod: String(r[0]).trim(), nev: String(r[1]).trim() }; })
    };
  }
  if (!dolg.aktiv) return { hiba: 'Ez a telefon inaktív dolgozóhoz tartozik. Szólj a területi vezetőnek.' };
  const ny0 = nyitott_(dolg.kod);
  return { obj: { nev: (ny0 && ny0.oKod && ny0.oKod !== obj.kod) ? ny0.obj : obj.nev }, regisztralt: true, dolgozo: dolg.nev, utolso: utolsoMai_(dolg.kod), ell: ny0 ? jelenAllapot_(dolg.kod, ny0) : null,
    fut: ny0, szerverMs: Date.now(), visszaallitva: visszaallitva,
    adminUrl: dolg.adminPin ? ScriptApp.getService().getUrl() + '?admin=1' : '',
    helyszinek: helyszinLista_(dolg.kod, obj.kod), alapUrl: ScriptApp.getService().getUrl() };
}

/** Helyszínváltáshoz: az összes objektum (a mostanit kivéve); elöl azok, ahol a dolgozó az utóbbi időben már dolgozott. */
function helyszinLista_(dolgKod, aktKod) {
  const sajat = {};
  try {
    const nl = lap_(LAP.NAPLO), n = nl.getLastRow();
    if (n > 1) {
      const k = Math.max(2, n - 2000);
      nl.getRange(k, 4, n - k + 1, 3).getValues().forEach(function (r) {
        if (String(r[0]).trim() === dolgKod) sajat[String(r[2]).trim()] = true;
      });
    }
  } catch (e) {}
  return lap_(LAP.OBJ).getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim() && String(r[0]).trim() !== aktKod; })
    .map(function (r) { const kod = String(r[0]).trim(); return { kod: kod, nev: String(r[1]).trim(), sajat: !!sajat[kod] }; });
}

/**
 * A telefon a dolgozóhoz kötése név + PIN alapján.
 * Ha a dolgozónak már volt telefonja (pl. a telefon elfelejtette), a régi kötést lecseréli.
 */
function regisztral_(eszkoz, dolgKod, pin) {
  if (!ervenyesEszkoz_(eszkoz)) return { hiba: 'Hibás eszköz-azonosító.' };
  pin = String(pin || '').trim();
  const cache = CacheService.getScriptCache();
  const kulcs = 'pinhiba_' + dolgKod;
  const hibak = Number(cache.get(kulcs) || 0);
  if (hibak >= 5) return { hiba: 'Túl sok hibás PIN. Próbáld újra egy óra múlva, vagy szólj a területi vezetőnek.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const dolg = dolgozok_().filter(function (d) { return d.kod === dolgKod && d.aktiv; })[0];
    if (!dolg) return { hiba: 'Ismeretlen dolgozó.' };
    if (!/^\d{4}$/.test(dolg.pin)) return { hiba: 'Ehhez a névhez még nincs PIN-kód. Szólj a területi vezetőnek.' };
    if (pin !== dolg.pin) {
      cache.put(kulcs, String(hibak + 1), 3600);
      return { hiba: 'Hibás PIN-kód.', pinHiba: true };
    }
    cache.remove(kulcs);
    const lap = lap_(LAP.ESZK);
    const adat = lap.getDataRange().getValues();
    for (let i = adat.length - 1; i >= 1; i--) {
      if (String(adat[i][0]).trim() === eszkoz || String(adat[i][1]).trim() === dolg.kod) lap.deleteRow(i + 1);
    }
    lap.appendRow([eszkoz, dolg.kod, dolg.nev, new Date()]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Azonosítás csak PIN-kóddal (a PIN-ek egyediek), a telefon a dolgozóhoz kötése.
 * A takarító így senki más nevét nem látja.
 */
function regisztralPin(eszkoz, pin, ujj) {
  if (!ervenyesEszkoz_(eszkoz)) return { hiba: 'Hibás eszköz-azonosító. Töltsd újra az oldalt.' };
  pin = String(pin || '').trim();
  if (!/^\d{4}$/.test(pin)) return { hiba: 'A PIN-kód 4 számjegy.', pinHiba: true };
  const cache = CacheService.getScriptCache();
  const kE = 'pinhiba_e_' + eszkoz, kG = 'pinhiba_glob';
  const hE = Number(cache.get(kE) || 0), hG = Number(cache.get(kG) || 0);
  if (hE >= 5 || hG >= 40) return { hiba: 'Túl sok hibás PIN. Próbáld újra egy óra múlva, vagy szólj a területi vezetőnek.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const dolg = dolgozok_().filter(function (d) { return d.aktiv && d.pin === pin; })[0];
    if (!dolg) {
      cache.put(kE, String(hE + 1), 3600);
      cache.put(kG, String(hG + 1), 3600);
      return { hiba: 'Hibás PIN-kód.', pinHiba: true };
    }
    cache.remove(kE);
    const kot = eszkozKotes_(eszkoz, dolg, ujj);
    if (kot && kot.ok) PropertiesService.getScriptProperties().setProperty('ses_' + eszkoz, JSON.stringify({ kod: dolg.kod, lej: Date.now() + BELEPES_NAP * 86400000 }));
    if (kot && kot.ok) { try { kot.utolsoObj = utolsoObjKod_(dolg.kod); } catch (x) {} }
    return kot;
  } finally {
    lock.releaseLock();
  }
}

/** A dolgozó legutóbbi be- vagy kijelentkezésének objektumkódja a Naplóból (üres, ha még nem volt). */
function utolsoObjKod_(dolgKod) {
  const adat = lap_(LAP.NAPLO).getDataRange().getValues();
  for (let i = adat.length - 1; i >= 1; i--) {
    if (String(adat[i][3]).trim() === String(dolgKod) && String(adat[i][5]).trim()) return String(adat[i][5]).trim();
  }
  return '';
}

/** Érkezés / távozás rögzítése. */
function rogzit(objKod, eszkoz, tipus, lat, lng, pontossag, nyomasMs, indok) {
  try { autoLeallitas_(); } catch (x) {}
  if (TIPUSOK.indexOf(tipus) < 0) return { hiba: 'Ismeretlen művelet.' };
  let obj = objektum_(objKod);
  if (!obj) return { hiba: 'Ismeretlen objektum.' };
  const dolg = ervenyesEszkoz_(eszkoz) ? eszkozDolgozo_(eszkoz) : null;
  if (!dolg || !dolg.aktiv) return { hiba: 'Ez a telefon nincs dolgozóhoz rendelve. Szólj a területi vezetőnek.' };
  if (!belepesErvenyes_(eszkoz, dolg.kod)) return { cim: 'Lejárt a belépés', hiba: 'Olvasd be újra a QR-kódot, és add meg a PIN-kódodat.' };
  lat = Number(lat); lng = Number(lng); pontossag = Math.round(Number(pontossag) || 0);
  if (!isFinite(lat) || !isFinite(lng)) return { hiba: 'Nem sikerült a helymeghatározás.' };
  if (tipus === 'Érkezés') {
    const mar = nyitott_(dolg.kod);
    if (mar) return { cim: 'Már dolgozol', hiba: 'Már bejelentkeztél ' + mar.ido + '-kor (' + mar.obj + '), a stopper fut. Új érkezés előtt nyomd meg a Távozás gombot.' };
  }
  // Távozásnál a futó műszak helyszínéhez mérünk (ha pl. a főképernyő-ikon másik helyszínhez nyílt meg).
  if (tipus === 'Távozás') {
    const nyM = nyitott_(dolg.kod);
    if (nyM && nyM.oKod && nyM.oKod !== obj.kod) { const o2 = objektum_(nyM.oKod); if (o2) obj = o2; }
  }

  const tav = Math.round(tavolsag_(lat, lng, obj.lat, obj.lng));
  const korzet = obj.korzet || ALAP_KORZET;
  // Területen kívüli távozás: csak indokkal rögzíthető, az admin felület jelzi.
  const indokSz = String(indok || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const kivulIndok = tav > korzet && tipus === 'Távozás' && indokSz.length >= 3;
  const elfogadva = tav <= korzet || kivulIndok;
  const nyitva = (elfogadva && tipus === 'Távozás') ? nyitott_(dolg.kod) : null;
  // A gombnyomás pillanata számít (a GPS-keresés ideje nem), legfeljebb 5 perccel korábbra.
  let most = new Date();
  const nyomas = Number(nyomasMs);
  if (nyomas && nyomas <= most.getTime() && most.getTime() - nyomas <= 5 * 60000) most = new Date(nyomas);

  // Műszakrend: korábbi érkezésnél a fizetett idő a műszak kezdetétől számít, késésnél a tényleges érkezéstől (és jelöljük).
  let megj = '', info = '';
  if (elfogadva && tipus === 'Érkezés') {
    const msz = muszakKeres_(obj.nev, obj.kod, most, dolg.kod);
    if (msz) {
      const tenyl = Utilities.formatDate(most, TZ, 'HH:mm');
      if (most.getTime() < msz.kezd.getTime()) {
        megj = 'Műszak ' + msz.cimke + ' · tényleges érkezés ' + tenyl;
        info = 'Korábban érkeztél (' + tenyl + '), a munkaidőd a műszak kezdetétől, ' + Utilities.formatDate(msz.kezd, TZ, 'HH:mm') + '-tól számít.';
        most = new Date(msz.kezd.getTime());
      } else {
        const kes = Math.floor((most.getTime() - msz.kezd.getTime()) / 60000);
        megj = 'Műszak ' + msz.cimke + (kes >= KESES_PERC ? ' · Késés: ' + kes + ' perc' : '');
      }
    }
  }

  if (kivulIndok) megj = (megj ? megj + ' · ' : '') + 'Területen kívül (' + tav + ' m) · Indok: ' + indokSz;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    lap_(LAP.NAPLO).appendRow([
      most,
      Utilities.formatDate(most, TZ, 'yyyy.MM.dd'),
      Utilities.formatDate(most, TZ, 'HH:mm'),
      dolg.kod, dolg.nev, obj.kod, obj.nev, tipus,
      elfogadva ? 'Elfogadva' : 'Elutasítva – távol',
      tav, pontossag, lat, lng, megj
    ]);
  } finally {
    lock.releaseLock();
  }
  return {
    ok: elfogadva,
    tipus: tipus,
    ido: Utilities.formatDate(most, TZ, 'HH:mm'),
    tav: tav,
    dolgozo: dolg.nev,
    obj: obj.nev,
    kezdMs: (elfogadva && tipus === 'Érkezés') ? most.getTime() : null,
    ell: (elfogadva && tipus === 'Érkezés') ? jelenAllapot_(dolg.kod, { ms: most.getTime(), obj: obj.nev, oKod: obj.kod, megj: megj }) : null,
    perc: nyitva ? Math.round((most.getTime() - nyitva.ms) / 60000) : null,
    info: info,
    indokKell: !elfogadva && tipus === 'Távozás',
    szerverMs: Date.now()
  };
}

/* ---------- Hiányzó távozás figyelő ---------- */

/**
 * Egyszer futtasd az Apps Script szerkesztőből: létrehozza a beállítás-sorokat és a félóránkénti figyelőt.
 * A már meglévő (régi) eseteket csendben tudomásul veszi, hogy ne jöjjön róluk utólag e-mail.
 */
function figyeloTelepites() {
  const lap = lap_(LAP.BEALL);
  if (!String(lap.getRange('A5').getValue()).trim()) {
    lap.getRange('A5:B6').setValues([
      ['Hiányzó távozás: figyelmeztetés ennyi óra után', 9],
      ['Figyelmeztetés címzettje (e-mail, több cím vesszővel)', 'mfg@coffcleaning.hu']
    ]);
  }
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tavozasFigyelo') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('tavozasFigyelo').timeBased().everyMinutes(30).create();
  tavozasFigyelo(true);
  Logger.log('Hiányzó távozás figyelő bekapcsolva. Címzett: ' + figyeloErtekek_().cimek);
}

function figyeloErtekek_() {
  const v = lap_(LAP.BEALL).getRange('B5:B6').getDisplayValues();
  let ora = Number(String(v[0][0]).replace(',', '.'));
  if (!isFinite(ora) || ora <= 0) ora = 9;
  const cimek = String(v[1][0]).split(/[,;\s]+/).filter(function (c) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c); }).join(',');
  return { ora: ora, cimek: cimek };
}

/**
 * Hiányzó távozást keres az elmúlt 2 nap elfogadott bejegyzéseiben:
 *  - érkezés után X óra eltelt, és nincs távozás;
 *  - vagy jött egy újabb érkezés (másik objektumon, vagy X óránál később) előtte távozás nélkül.
 */
function hianyzoTavozasok_(oraHatar) {
  const most = Date.now(), hatarMs = oraHatar * 3600000;
  const adat = lap_(LAP.NAPLO).getDataRange().getValues();
  const sorok = [];
  for (let i = 1; i < adat.length; i++) {
    const r = adat[i];
    if (r[8] !== 'Elfogadva' || !(r[0] instanceof Date)) continue;
    const t = r[0].getTime();
    if (most - t > 48 * 3600000) continue;
    sorok.push({ t: t, dKod: String(r[3]), dNev: String(r[4]), oKod: String(r[5]), oNev: String(r[6]), tipus: String(r[7]) });
  }
  sorok.sort(function (a, b) { return a.t - b.t; });

  const nyitott = {}, esetek = [];
  sorok.forEach(function (s) {
    const elozo = nyitott[s.dKod];
    if (s.tipus === 'Érkezés') {
      if (elozo && elozo.oKod === s.oKod && s.t - elozo.t < hatarMs) return; // dupla gombnyomás ugyanott
      if (elozo) {
        esetek.push(Object.assign({}, elozo, {
          ok: 'Később új érkezést rögzített (' + s.oNev + ', ' + Utilities.formatDate(new Date(s.t), TZ, 'MM.dd. HH:mm') + '), de előtte nem jelentkezett ki.'
        }));
      }
      nyitott[s.dKod] = s;
    } else if (s.tipus === 'Távozás') {
      delete nyitott[s.dKod];
    }
  });
  Object.keys(nyitott).forEach(function (k) {
    const s = nyitott[k];
    if (most - s.t >= hatarMs) esetek.push(Object.assign({}, s, { ok: 'Még mindig nem rögzített távozást.' }));
  });
  return esetek;
}

/** Félóránként fut: az új eseteket egy e-mailben elküldi, mindegyiket csak egyszer. */
function tavozasFigyelo(csendes) {
  try { autoLeallitas_(); } catch (x) {}
  csendes = csendes === true;
  const b = figyeloErtekek_();
  const props = PropertiesService.getScriptProperties();
  let kuldott = {};
  try { kuldott = JSON.parse(props.getProperty('figy_kuldott') || '{}'); } catch (e) { kuldott = {}; }
  const regi = Date.now() - 4 * 86400000;
  Object.keys(kuldott).forEach(function (k) { if (kuldott[k] < regi) delete kuldott[k]; });

  const uj = hianyzoTavozasok_(b.ora).filter(function (e) { return !kuldott[e.dKod + '_' + e.t]; });
  if (uj.length && !csendes && b.cimek) {
    const most = Date.now();
    const blokkok = uj.map(function (e) {
      const perc = Math.round((most - e.t) / 60000);
      return '• ' + e.dNev + ' – ' + e.oNev + '\n' +
        '   Érkezés: ' + Utilities.formatDate(new Date(e.t), TZ, 'MM.dd. HH:mm') +
        ' (' + Math.floor(perc / 60) + ' óra ' + (perc % 60) + ' perce)\n' +
        '   ' + e.ok;
    });
    MailApp.sendEmail({
      to: b.cimek,
      subject: 'Coff Jelenlét – hiányzó távozás: ' + uj.map(function (e) { return e.dNev; }).join(', '),
      body: 'Szia!\n\nAz alábbi bejelentkezéseknél nincs rögzítve távozás:\n\n' + blokkok.join('\n\n') +
        '\n\nÉrdemes felhívni a dolgozót, és egyeztetni, meddig dolgozott.\n\n' +
        'Táblázat: https://docs.google.com/spreadsheets/d/' + TABLAZAT_ID + '/edit\n\n' +
        '– Coff Jelenlét (automatikus üzenet; a küszöböt és a címzettet a Beállítások lapon tudod módosítani)'
    });
  }
  if (uj.length && (csendes || b.cimek)) uj.forEach(function (e) { kuldott[e.dKod + '_' + e.t] = e.t; });
  props.setProperty('figy_kuldott', JSON.stringify(kuldott));
}

/* ---------- Vezetői áttekintő ---------- */

function vezetoToken_() {
  const p = PropertiesService.getScriptProperties();
  let t = p.getProperty('vezeto_token');
  if (!t) {
    t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40);
    p.setProperty('vezeto_token', t);
  }
  return t;
}

function ervenyesVezetoToken_(v) {
  const t = PropertiesService.getScriptProperties().getProperty('vezeto_token');
  return !!t && String(v || '') === t;
}

/** Beírja a Beállítások lap 7. sorába a vezetői áttekintő titkos linkjét. */
function vezetoLink() {
  const lap = lap_(LAP.BEALL);
  const url = String(lap.getRange('B2').getDisplayValue()).trim();
  const link = url + '?admin=1';
  lap.getRange('A7:B7').setValues([['Admin felület (belépés névvel + admin PIN-nel)', link]]);
  Logger.log('Vezetői áttekintő: ' + link);
}

/** Ha a link illetéktelen kézbe került: új linket készít, a régi azonnal megszűnik. */
function vezetoLinkCsere() {
  PropertiesService.getScriptProperties().deleteProperty('vezeto_token');
  vezetoLink();
}

/* ---------- Jogosultság: teljes / területi admin ---------- */

/** Ékezet- és kisbetű-független névösszevetéshez. */
function nevNorm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Területi admin láthatósági köre, vagy null, ha teljes admin.
 * Teljes: a Dolgozók lap I oszlopában „teljes”. Minden más admin területi: csak a Területek lapon hozzá rendelt területeket látja.
 */
function jogKor_(admin) {
  if (!admin || /^teljes/.test(String(admin.jog || ''))) return null;
  const ter = {}, terNevek = [];
  teruletek_().forEach(function (t) {
    if (t.vezeto && nevNorm_(t.vezeto) === nevNorm_(admin.nev) && !ter[kis_(t.nev)]) { ter[kis_(t.nev)] = true; terNevek.push(t.nev); }
  });
  const obj = {}, ot = objektumTeruletek_();
  Object.keys(ot).forEach(function (o) { if (ter[kis_(ot[o])]) obj[kis_(o)] = true; });
  const dolg = {}, nevek = {};
  dolgozok_().forEach(function (d) {
    if (ter[kis_(d.terulet)] || d.kod === admin.kod) { dolg[d.kod] = true; nevek[kis_(d.nev)] = true; }
  });
  return { ter: ter, terNevek: terNevek, obj: obj, dolg: dolg, nevek: nevek };
}

/** Az admin oldal adatainak szűrése területi adminnak (a szerveren, hogy más terület adata el se jusson a telefonra). */
function korSzur_(admin, a) {
  const kor = jogKor_(admin);
  if (!kor) return a;
  const lat = function (kod, obj) { return !!(kor.dolg[kod] || kor.obj[kis_(obj)]); };
  a.korlatozott = true;
  a.sajatTeruletek = kor.terNevek;
  a.bent = a.bent.filter(function (b) { return lat(b.kod, b.obj); });
  a.muszakok = a.muszakok.filter(function (x) { return lat(x.kod, x.obj); });
  a.lezartPerc = a.muszakok.reduce(function (o, x) { return o + x.perc; }, 0);
  a.csapat = a.csapat.filter(function (c) { return kor.dolg[c.kod] || (c.allapot !== 'nem' && kor.obj[kis_(c.obj)]); });
  a.figyelmeztetes = a.figyelmeztetes.filter(function (f) { return lat(f.kod, f.obj); });
  a.elutasitva = a.elutasitva.filter(function (e) { return lat(e.kod, e.obj); });
  a.nemJott = a.nemJott.filter(function (n) { return kor.nevek[kis_(n)]; });
  a.objektumok = a.objektumok.filter(function (o) { return kor.obj[kis_(o.nev)]; });
  const ko = {};
  Object.keys(a.koltseg || {}).forEach(function (o) { if (kor.obj[kis_(o)]) ko[o] = a.koltseg[o]; });
  a.koltseg = ko;
  a.zaras = (a.zaras || []).filter(function (z) { return lat(z.kod, z.obj); });
  a.jelen = (a.jelen || []).filter(function (j) { return lat(j.kod, j.obj); });
  a.eszkozKerelmek = [];
  if (a.csoportok && a.csoportok.length) {
    a.csoportok = a.csoportok.filter(function (g) { return !g.vezetok && kor.ter[kis_(g.cim)]; });
    const benne = {};
    a.csoportok.forEach(function (g) { g.sorok.forEach(function (s) { if (s.kod) benne[s.kod] = true; }); });
    const vendeg = a.csapat.filter(function (c) { return !benne[c.kod] && c.allapot === 'bent'; });
    if (vendeg.length) a.csoportok.push({ cim: 'Más területről nálad dolgozik', sorok: vendeg });
  }
  return a;
}

/** Egyszer kell futtatni: kitölti a Dolgozók lap I oszlopát (Jogosultság), és naplózza, kit talált meg. */
function jogosultsagBeallitas() {
  const teljes = ['Molnár-Farkas Gergő', 'Németh Viktória', 'Olcsváry Zoltán', 'Olcsváry Zsófi'];
  const teruleti = ['Haumann Ádám', 'Györgyi Gábor', 'Kiss István', 'Törőcsik Attila'];
  const lap = lap_(LAP.DOLG);
  lap.getRange(1, 9).setValue('Jogosultság (teljes / területi)').setFontWeight('bold').setBackground('#E6F3F1');
  const adat = lap.getDataRange().getValues();
  const napl = [];
  const keres = function (nev, ertek) {
    const n = nevNorm_(nev);
    const talalat = [];
    for (let i = 1; i < adat.length; i++) {
      const dn = nevNorm_(String(adat[i][1]).replace(/\s*[-–(,]?\s*vezet[őo]\)?\s*$/i, ''));
      if (dn && (dn === n || dn.indexOf(n) === 0)) talalat.push(i);
    }
    if (talalat.length !== 1) { napl.push('NEM EGYÉRTELMŰ / NINCS: ' + nev + ' (' + talalat.length + ' találat)'); return; }
    const i = talalat[0];
    lap.getRange(i + 1, 9).setValue(ertek);
    napl.push(ertek.toUpperCase() + ': ' + nev + ' -> ' + adat[i][1] + ' | admin PIN: ' + (/^\d{6}$/.test(String(adat[i][4]).trim()) ? 'van' : 'NINCS'));
  };
  teljes.forEach(function (n) { keres(n, 'teljes'); });
  teruleti.forEach(function (n) { keres(n, 'területi'); });
  teruleti.forEach(function (n) {
    const t = teruletek_().filter(function (x) { return nevNorm_(x.vezeto) && nevNorm_(x.vezeto).indexOf(nevNorm_(n)) === 0; }).map(function (x) { return x.nev; });
    napl.push('Területei – ' + n + ': ' + (t.length ? t.join(', ') : 'NINCS a Területek lapon'));
  });
  Logger.log('\n' + napl.join('\n'));
}

/* ---------- Admin belépés ---------- */

/** Admin = aktív dolgozó, akinek a Dolgozók lap E oszlopában 6 jegyű admin PIN van. */
function adminNevek() {
  return dolgozok_().filter(function (d) { return d.aktiv && d.adminPin; })
    .map(function (d) { return { kod: d.kod, nev: d.nev }; });
}

function adminBelepes(kod, pin) {
  kod = String(kod || ''); pin = String(pin || '').trim();
  const cache = CacheService.getScriptCache();
  const kulcs = 'admhiba_' + kod;
  const hibak = Number(cache.get(kulcs) || 0);
  if (hibak >= 5) return { hiba: 'Túl sok hibás próbálkozás. Próbáld újra egy óra múlva.' };
  const d = dolgozok_().filter(function (x) { return x.kod === kod && x.aktiv && x.adminPin; })[0];
  if (!d || pin !== d.adminPin) {
    cache.put(kulcs, String(hibak + 1), 3600);
    return { hiba: 'Hibás admin PIN.', pinHiba: true };
  }
  cache.remove(kulcs);
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 48);
  PropertiesService.getScriptProperties().setProperty('adm_' + token, JSON.stringify({ kod: d.kod, lej: Date.now() + BELEPES_NAP * 86400000 }));
  return { munkamenet: token, nev: d.nev };
}

function adminEllenoriz_(munkamenet) {
  munkamenet = String(munkamenet || '');
  if (!/^[a-f0-9]{48}$/.test(munkamenet)) return null;
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('adm_' + munkamenet);
  if (!raw) return null;
  let m; try { m = JSON.parse(raw); } catch (e) { return null; }
  if (!m || m.lej < Date.now()) { props.deleteProperty('adm_' + munkamenet); return null; }
  // Fix lejárat: a PIN megadása után BELEPES_NAP napig érvényes, nem hosszabbodik. (A korábbi, hosszabb belépéseket erre vágja.)
  if (m.lej - Date.now() > BELEPES_NAP * 86400000) {
    m.lej = Date.now() + BELEPES_NAP * 86400000;
    props.setProperty('adm_' + munkamenet, JSON.stringify(m));
  }
  return dolgozok_().filter(function (x) { return x.kod === m.kod && x.aktiv && x.adminPin; })[0] || null;
}

function adminKilepes(munkamenet) {
  if (/^[a-f0-9]{48}$/.test(String(munkamenet || ''))) PropertiesService.getScriptProperties().deleteProperty('adm_' + munkamenet);
  return { ok: true };
}

/** Az admin oldal adatai: csapat élő stopperekkel, mai műszakok, figyelmeztetések. */
function vezetoAdat(munkamenet) {
  try { autoLeallitas_(); } catch (x) {}
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  const most = Date.now();
  const ma = Utilities.formatDate(new Date(), TZ, 'yyyy.MM.dd');
  const hm = function (t) { return Utilities.formatDate(new Date(t), TZ, 'HH:mm'); };
  const adat = lap_(LAP.NAPLO).getDataRange().getValues();
  const sorok = [], elutasitva = [], maiak = {}, kivulTav = [];
  for (let i = 1; i < adat.length; i++) {
    const r = adat[i];
    if (!(r[0] instanceof Date)) continue;
    const t = r[0].getTime();
    if (most - t > 48 * 3600000) continue;
    const s = {
      t: t, nap: Utilities.formatDate(r[0], TZ, 'yyyy.MM.dd'), dKod: String(r[3]), dNev: String(r[4]),
      oKod: String(r[5]), oNev: String(r[6]), tipus: String(r[7]), statusz: String(r[8]), tav: Number(r[9]) || 0,
      kesett: Number((/Késés: (\d+) perc/.exec(String(r[13] || '')) || [])[1]) || 0,
      megj: String(r[13] || '')
    };
    if (s.statusz === 'Elfogadva') {
      sorok.push(s);
      const kvM = /Területen kívül \((\d+) m\) · Indok: (.*)$/.exec(String(r[13] || ''));
      if (kvM && s.tipus === 'Távozás' && s.nap === ma) kivulTav.push({ kod: s.dKod, nev: s.dNev, obj: s.oNev, ido: hm(t), tav: Number(kvM[1]) || 0, indok: kvM[2] });
      if (s.nap === ma) maiak[s.dKod] = true;
    } else if (s.nap === ma) {
      elutasitva.push({ kod: s.dKod, nev: s.dNev, obj: s.oNev, tipus: s.tipus, ido: hm(t), tav: s.tav });
    }
  }
  sorok.sort(function (a, b) { return a.t - b.t; });

  const nyitott = {}, muszakok = [];
  sorok.forEach(function (s) {
    const elozo = nyitott[s.dKod];
    if (s.tipus === 'Érkezés') {
      if (elozo && elozo.oKod === s.oKod && s.t - elozo.t < 2 * 3600000) return; // dupla gombnyomás
      nyitott[s.dKod] = s;
    } else if (s.tipus === 'Távozás' && elozo) {
      if (s.nap === ma) {
        muszakok.push({ kod: s.dKod, nev: s.dNev, obj: elozo.oNev, erk: hm(elozo.t), tav: hm(s.t), t: s.t, perc: Math.round((s.t - elozo.t) / 60000), kesett: elozo.kesett });
      }
      delete nyitott[s.dKod];
    }
  });

  const vezKod = {};
  dolgozok_().forEach(function (d) { if (d.vezeto) vezKod[d.kod] = true; });
  const bent = Object.keys(nyitott).map(function (k) { return nyitott[k]; })
    .filter(function (s) { return most - s.t < MAX_MUSZAK_ORA * 3600000; })
    .sort(function (a, b) { return a.t - b.t; })
    .map(function (s) { return { kod: s.dKod, nev: s.dNev, obj: s.oNev, erk: (s.nap === ma ? '' : 'tegnap ') + hm(s.t), ms: s.t, vezeto: !!vezKod[s.dKod], kesett: s.kesett }; });

  muszakok.sort(function (a, b) { return b.t - a.t; });

  // Műszak vége előtt 30 perccel: figyelmeztetés a vezetőknek, hogy aki már hazament, azt állítsák le.
  const zaras = [];
  bent.forEach(function (b) {
    const s = nyitott[b.kod];
    if (!s) return;
    const msz = muszakKeres_(s.oNev, s.oKod, new Date(s.t), s.dKod);
    if (msz && most >= msz.veg.getTime() - ZARAS_ELOTT_PERC * 60000) {
      zaras.push({ kod: b.kod, nev: b.nev, obj: b.obj, veg: hm(msz.veg), lejart: most > msz.veg.getTime(), vegMs: msz.veg.getTime() });
    }
  });
  zaras.sort(function (a, b) { return a.vegMs - b.vegMs || a.nev.localeCompare(b.nev, 'hu'); });

  // Jelenlét-igazolás állapota a bent lévőknél: a vezető lássa, kinek kell most megnyomnia a JELEN VAGYOK gombot.
  // allapot: 'most' (nyitva, még nem igazolta) · 'kesobb' (még nem nyílt meg) · 'kesz' (igazolta) · 'lejart' (levonás lesz)
  const jelen = [], jelenSorrend = { most: 0, lejart: 1, kesobb: 2, kesz: 3 };
  const igazolasok = jelenIgazolasok_();
  bent.forEach(function (b) {
    const s = nyitott[b.kod];
    if (!s) return;
    const ab = jelenAblak_(s.oNev, s.oKod, new Date(s.t), s.dKod, s.megj);
    if (!ab) return;
    const kesz = igazolasok[s.dKod + '|' + s.t];
    const allapot = kesz ? 'kesz' : (most > ab.lejar ? 'lejart' : (most >= ab.nyit ? 'most' : 'kesobb'));
    jelen.push({ kod: b.kod, nev: b.nev, obj: b.obj, allapot: allapot, nyit: hm(ab.nyit), lejar: hm(ab.lejar),
      nyitMs: ab.nyit, kesz: kesz ? hm(kesz) : '', levonas: s.t >= JELEN_LEVONAS_KEZDET_MS ? JELEN_LEVONAS_PERC : 0 });
  });
  jelen.sort(function (a, b) { return jelenSorrend[a.allapot] - jelenSorrend[b.allapot] || a.nyitMs - b.nyitMs || a.nev.localeCompare(b.nev, 'hu'); });
  const figyelmeztetes = hianyzoTavozasok_(figyeloErtekek_().ora).map(function (e) {
    return { kod: e.dKod, nev: e.dNev, obj: e.oNev, erk: Utilities.formatDate(new Date(e.t), TZ, 'MM.dd. HH:mm'), ok: e.ok };
  });
  // Területen kívüli távozási kísérlet: figyelmeztetés az admin felületen.
  const tavSzov_ = function (tv) { tv = Number(tv) || 0; return tv >= 1000 ? (Math.round(tv / 100) / 10).toString().replace('.', ',') + ' km' : Math.round(tv) + ' m'; };
  kivulTav.forEach(function (k) {
    figyelmeztetes.push({ kod: k.kod, nev: k.nev, obj: k.obj, erk: k.ido, tavol: true, ok: 'területen kívül állította le a munkaidőt (' + tavSzov_(k.tav) + '-re) · Indok: „' + k.indok + '”' });
  });
  elutasitva.forEach(function (e) {
    if (e.tipus !== 'Távozás') return;
    if (kivulTav.some(function (k) { return k.kod === e.kod && k.ido >= e.ido; })) return; // utána indokkal leállította
    const tv = Number(e.tav) || 0;
    const tavSz = tv >= 1000 ? (Math.round(tv / 100) / 10).toString().replace('.', ',') + ' km' : Math.round(tv) + ' m';
    figyelmeztetes.push({ kod: e.kod, nev: e.nev, obj: e.obj, erk: e.ido, tavol: true, ok: 'távozni próbált, de nem volt a területen (' + tavSz + '-re)' });
  });
  const nemJott = dolgozok_().filter(function (d) { return d.aktiv && !maiak[d.kod]; })
    .map(function (d) { return d.nev; })
    .sort(function (a, b) { return a.localeCompare(b, 'hu'); });

  const bentKod = {}, maiPerc = {}, utolsoMuszak = {};
  bent.forEach(function (b) { bentKod[b.kod] = b; });
  muszakok.forEach(function (m) {
    maiPerc[m.kod] = (maiPerc[m.kod] || 0) + m.perc;
    if (!utolsoMuszak[m.kod]) utolsoMuszak[m.kod] = m;
  });
  const sorrend = { bent: 0, vegzett: 1, nem: 2 };
  const objTer = objektumTeruletek_();
  const csapat = dolgozok_().filter(function (d) { return d.aktiv; }).map(function (d) {
    const b = bentKod[d.kod], u = utolsoMuszak[d.kod];
    return {
      kod: d.kod, nev: d.nev,
      allapot: b ? 'bent' : (u ? 'vegzett' : 'nem'),
      obj: b ? b.obj : (u ? u.obj : ''),
      erk: b ? b.erk : '',
      ms: b ? b.ms : null,
      tav: u ? u.tav : '',
      maiPerc: maiPerc[d.kod] || 0,
      kesett: b ? b.kesett : (u ? u.kesett : 0),
      terulet: objTer[String(b ? b.obj : (u ? u.obj : '')).trim().toLowerCase()] || d.terulet || ''
    };
  }).sort(function (a, b) {
    return sorrend[a.allapot] - sorrend[b.allapot] || (a.ms || 0) - (b.ms || 0) || a.nev.localeCompare(b.nev, 'hu');
  });

  // Mai bérköltség helyszínenként (lezárt műszakok + a most futók; a futókat a telefon számolja tovább)
  const berek = {};
  dolgozok_().forEach(function (d) { berek[d.kod] = d.ber; });
  const vanBer = Object.keys(berek).some(function (k) { return berek[k] > 0; });
  const szorzo = vanBer ? szorzo_() : 1;
  const koltseg = {};
  const kt = function (o) { return koltseg[o] = koltseg[o] || { lezart: 0, futo: [], nincsBer: 0 }; };
  muszakok.forEach(function (m) { const k = kt(m.obj); if (berek[m.kod]) k.lezart += m.perc / 60 * berek[m.kod] * szorzo; else k.nincsBer++; });
  bent.forEach(function (b) { const k = kt(b.obj); if (berek[b.kod]) k.futo.push([b.ms, berek[b.kod] * szorzo]); else k.nincsBer++; });

  const csoportok = teruletiCsoportok_(bentKod, utolsoMuszak, maiPerc);
  const sajatNy = nyitott_(admin.kod);
  const kimenet = korSzur_(admin, {
    admin: admin.nev,
    sajat: sajatNy ? { ms: sajatNy.ms, obj: sajatNy.obj, ido: sajatNy.ido } : null,
    csoportok: csoportok,
    csapat: csapat,
    objektumok: objLista_(),
    koltseg: koltseg,
    vanBer: vanBer,
    szerverMs: Date.now(),
    bent: bent,
    muszakok: muszakok,
    lezartPerc: muszakok.reduce(function (o, m) { return o + m.perc; }, 0),
    figyelmeztetes: figyelmeztetes,
    eszkozKerelmek: eszkozKerelmek_(),
    zaras: zaras,
    jelen: jelen,
    elutasitva: elutasitva.reverse(),
    nemJott: nemJott
  });
  // Jogviszony betűk (B/E) a nevek mellé – csak azokhoz, akik a válaszban szerepelnek
  const jsonKi = JSON.stringify(kimenet);
  kimenet.jelleg = {};
  dolgozok_().forEach(function (d) {
    if (d.jelleg && jsonKi.indexOf(JSON.stringify(d.nev)) >= 0) kimenet.jelleg[d.nev] = d.jelleg;
  });
  return kimenet;
}

/* ---------- Területek és területi vezetők ---------- */

const LAP_TER = 'Területek';

/** Egyszer futtatandó: létrehozza a Területek lapot, a Dolgozók lap Terület oszlopát és a Területi nézetet. */
function teruletBeallitas() {
  teruletek_();
  teruletiNezet();
}

function teruletek_() {
  const ss = ss_();
  let lap = ss.getSheetByName(LAP_TER);
  if (!lap) {
    lap = ss.insertSheet(LAP_TER);
    lap.appendRow(['Terület', 'Területi vezető (a neve pontosan úgy, ahogy a Dolgozók lapon áll)']);
    lap.getRange(1, 1, 1, 2).setFontWeight('bold').setBackground('#E6F3F1');
    lap.setFrozenRows(1);
    lap.setColumnWidth(1, 220); lap.setColumnWidth(2, 380);
  }
  const dl = lap_(LAP.DOLG);
  if (!String(dl.getRange(1, 6).getValue()).trim()) dl.getRange(1, 6).setValue('Terület').setFontWeight('bold').setBackground('#E6F3F1');
  if (!String(dl.getRange(1, 7).getValue()).trim()) dl.getRange(1, 7).setValue('Beosztás (vezető / üres)').setFontWeight('bold').setBackground('#E6F3F1');
  return lap.getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return { nev: String(r[0]).trim(), vezeto: String(r[1] || '').trim() }; });
}

/**
 * Csoportok: legfelül "Területi vezetők" (mindegyik az összes területével),
 * utána területenként: vezető legfelül, aktívak ábécében, inaktívak alul.
 */
function teruletiCsoportok_(bentKod, utolsoMuszak, maiPerc) {
  const ter = teruletek_();
  // Az Objektumok lap "Terület" oszlopában szereplő területek is kapnak mappát, akkor is, ha a Területek lapon nincsenek (vezető nélkül).
  (function () {
    const van = {};
    ter.forEach(function (t) { van[String(t.nev).trim().toLowerCase()] = true; });
    const ot = objektumTeruletek_();
    Object.keys(ot).forEach(function (o) {
      const n = String(ot[o]).trim(), k = n.toLowerCase();
      if (n && !van[k]) { van[k] = true; ter.push({ nev: n, vezeto: '' }); }
    });
  })();
  if (!ter.length) return [];
  const mind = dolgozok_();
  const kis = function (x) { return String(x || '').trim().toLowerCase(); };
  const abc = function (a, b) { return a.nev.localeCompare(b.nev, 'hu'); };
  const allapot = function (d) {
    const b = bentKod[d.kod], u = utolsoMuszak[d.kod];
    return { kod: d.kod, nev: d.nev, allapot: !d.aktiv ? 'inaktiv' : (b ? 'bent' : (u ? 'vegzett' : 'nem')),
      obj: b ? b.obj : (u ? u.obj : ''), erk: b ? b.erk : '', ms: b ? b.ms : null, tav: u ? u.tav : '', maiPerc: maiPerc[d.kod] || 0, kesett: b ? b.kesett : (u ? u.kesett : 0) };
  };
  const nevSzerint = {};
  mind.forEach(function (d) { nevSzerint[kis(d.nev)] = d; });
  const vezSor = function (nev) { const d = nevSzerint[kis(nev)]; const s = d ? allapot(d) : { nev: nev, allapot: 'ismeretlen' }; s.vezeto = true; return s; };

  const vezTer = {}, vezNev = {};
  ter.forEach(function (t) { if (t.vezeto) { const k = kis(t.vezeto); (vezTer[k] = vezTer[k] || []).push(t.nev); vezNev[k] = t.vezeto; } });
  const csop = [{ cim: 'Területi vezetők', vezetok: true,
    sorok: Object.keys(vezTer).map(function (k) { const s = vezSor(vezNev[k]); s.teruletek = vezTer[k]; return s; }).sort(abc) }];

  const terKis = {};
  ter.forEach(function (t) { terKis[kis(t.nev)] = true; });
  // Aki most dolgozik, annál a területnél jelenik meg, ahol éppen dolgozik (a beolvasott QR-kód helyszíne szerint).
  const objTer = objektumTeruletek_();
  const holDolgozik = function (d) {
    const b = bentKod[d.kod];
    if (!b || !d.aktiv) return '';
    const t = objTer[kis(b.obj)];
    return t && terKis[kis(t)] ? kis(t) : '';
  };
  const teruleteNal = function (d) { return holDolgozik(d) || kis(d.terulet); };
  // Sorrend: aki most dolgozik, legfelül (ábécében), utána a többi aktív (ábécében).
  const munkaElol = function (a, b) { return (b.allapot === 'bent') - (a.allapot === 'bent') || abc(a, b); };
  // Területenként EGY mappa: ha egy területnek több vezetője van, mind a mappa tetejére kerül.
  const terSorrend = [], terVez = {}, terNevEredeti = {};
  ter.forEach(function (t) {
    const k = kis(t.nev);
    if (!terVez[k]) { terVez[k] = []; terSorrend.push(k); terNevEredeti[k] = t.nev; }
    if (t.vezeto && terVez[k].indexOf(t.vezeto) < 0) terVez[k].push(t.vezeto);
  });
  terSorrend.forEach(function (k) {
    const sorok = [];
    const vezKodok = {};
    terVez[k].slice().sort(function (x, y) { return x.localeCompare(y, 'hu'); }).forEach(function (vn) {
      const vd = nevSzerint[kis(vn)];
      if (vd) vezKodok[vd.kod] = true;
      sorok.push(vezSor(vn));
    });
    const tagok = mind.filter(function (d) { return teruleteNal(d) === k && !vezKodok[d.kod]; });
    tagok.filter(function (d) { return d.aktiv; }).map(allapot).sort(munkaElol).forEach(function (x) { sorok.push(x); });
    tagok.filter(function (d) { return !d.aktiv; }).map(allapot).sort(abc).forEach(function (x) { sorok.push(x); });
    csop.push({ cim: terNevEredeti[k], vezeto: terVez[k].join(', '), sorok: sorok });
  });
  const marad = mind.filter(function (d) { return d.aktiv && !terKis[teruleteNal(d)] && !(vezTer[kis(d.nev)] && !holDolgozik(d)); }).map(allapot).sort(munkaElol);
  if (marad.length) csop.push({ cim: 'Nincs területhez rendelve', sorok: marad });
  return csop;
}

/** A "Területi nézet" lap újraírása (a Dolgozók / Területek lap szerkesztésekor és éjjel). */
function teruletiNezet() {
  const csop = teruletiCsoportok_({}, {}, {});
  const l = ujLap_('Területi nézet', ['Név', 'Szerep', 'Állapot', 'Területek']);
  const sorok = [], fej = [];
  csop.forEach(function (c) {
    fej.push(sorok.length + 2);
    sorok.push(['📁 ' + c.cim + (c.vezeto ? '  (vezető: ' + c.vezeto + ')' : ''), '', '', '']);
    c.sorok.forEach(function (x) {
      sorok.push(['      ' + x.nev, x.vezeto ? 'Területi vezető' : 'Takarító',
        x.allapot === 'inaktiv' ? 'Inaktív' : (x.allapot === 'ismeretlen' ? 'Nincs a Dolgozók lapon!' : 'Aktív'),
        (x.teruletek || []).join(', ')]);
    });
  });
  if (sorok.length) {
    l.getRange(2, 1, sorok.length, 4).setValues(sorok);
    fej.forEach(function (r) { l.getRange(r, 1, 1, 4).setFontWeight('bold').setBackground('#CCE7E3'); });
  } else {
    l.getRange(2, 1).setValue('Töltsd ki a Területek lapot és a Dolgozók lap Terület (F) oszlopát.');
  }
  l.setColumnWidth(1, 260); l.setColumnWidth(2, 130); l.setColumnWidth(3, 170); l.setColumnWidth(4, 300);
}

/* ---------- Egy telefon = egy dolgozó ---------- */

const ESZK_VAR = 'Jóváhagyásra vár';

function eszkozFejlec_(lap) {
  if (!String(lap.getRange(1, 5).getValue()).trim()) lap.getRange(1, 5, 1, 2).setValues([['Állapot', 'Megjegyzés']]).setFontWeight('bold');
}

/**
 * PIN után: ha a dolgozónak még nincs telefonja és ez a telefon szabad, azonnal köti.
 * Ha a dolgozónak már van másik telefonja, vagy ezen a telefonon már más van regisztrálva,
 * jóváhagyási kérést hoz létre az admin felületre, és addig nem enged be.
 */
function eszkozKotes_(eszkoz, dolg, ujj) {
  const lap = lap_(LAP.ESZK);
  eszkozFejlec_(lap);
  const lista = eszkozok_();
  const ezen = lista.filter(function (x) { return x.id === eszkoz && !x.varakozik; })[0];
  if (ezen && ezen.dolgKod === dolg.kod) { ujjMent_(eszkoz, ujj); return { ok: true, nev: dolg.nev }; }
  const sajat = lista.filter(function (x) { return x.dolgKod === dolg.kod && !x.varakozik; });
  // Ugyanaz a telefon, csak elfelejtette az azonosítót: a PIN után jóváhagyás nélkül visszaköti.
  // (A régi, még ujjlenyomat nélküli kötéseknél egyszer szintén.)
  if (!ezen && sajat.length && ervenyesUjj_(ujj) && sajat.some(function (x) { return x.ujj === ujj || !x.ujj; })) {
    const cel = sajat.filter(function (x) { return x.ujj === ujj; })[0] || sajat[0];
    const ad = eszkozUjjak_();
    for (let i = 1; i < ad.length; i++) {
      if (String(ad[i][0]).trim() === cel.id) {
        lap.getRange(i + 1, 1).setValue(eszkoz);
        lap.getRange(i + 1, 6).setValue('PIN-nel visszaállítva ' + Utilities.formatDate(new Date(), TZ, 'MM.dd. HH:mm'));
        lap.getRange(i + 1, 7).setValue(ujj);
        break;
      }
    }
    return { ok: true, nev: dolg.nev };
  }
  if (!sajat.length && !ezen) {
    lap.appendRow([eszkoz, dolg.kod, dolg.nev, new Date(), 'Aktív', '', ervenyesUjj_(ujj) ? ujj : '']);
    return { ok: true, nev: dolg.nev };
  }
  const megj = ezen
    ? 'Ugyanarról a telefonról másik név: ezen a telefonon ' + (ezen.nev || ezen.dolgKod) + ' van regisztrálva'
    : 'Új telefonról próbálkozik (a régi telefonja még be van kötve)';
  const adat = lap.getDataRange().getValues();
  for (let i = adat.length - 1; i >= 1; i--) {
    if (String(adat[i][0]).trim() === eszkoz && String(adat[i][4] || '').trim() === ESZK_VAR) lap.deleteRow(i + 1);
  }
  lap.appendRow([eszkoz, dolg.kod, dolg.nev, new Date(), ESZK_VAR, megj, ervenyesUjj_(ujj) ? ujj : '']);
  return { cim: 'Jóváhagyásra vár', hiba: 'Ez a telefon még nincs jóváhagyva ' + dolg.nev + ' nevére. Szólj a területi vezetőnek, hogy hagyja jóvá az admin felületen, aztán töltsd újra az oldalt.' };
}

function eszkozKerelmek_() {
  return eszkozok_().filter(function (x) { return x.varakozik; }).map(function (x) {
    return { id: x.id, kod: x.dolgKod, nev: x.nev, megj: x.megj,
      ido: x.ido instanceof Date ? Utilities.formatDate(x.ido, TZ, 'MM.dd. HH:mm') : '' };
  });
}

/** Admin: telefon-kérés jóváhagyása vagy elutasítása. */
function eszkozDontes(munkamenet, id, kod, jovahagy) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  if (jogKor_(admin)) return { hiba: 'Telefont csak a teljes jogú admin hagyhat jóvá.' };
  id = String(id || ''); kod = String(kod || '');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const lap = lap_(LAP.ESZK);
    const keres = function () {
      const a = lap.getDataRange().getValues();
      for (let i = 1; i < a.length; i++) {
        if (String(a[i][0]).trim() === id && String(a[i][1]).trim() === kod && String(a[i][4] || '').trim() === ESZK_VAR) return { a: a, i: i };
      }
      return null;
    };
    let k = keres();
    if (!k) return { hiba: 'Ez a kérés már nem létezik.' };
    if (!jovahagy) { lap.deleteRow(k.i + 1); return { ok: true }; }
    for (let i = k.a.length - 1; i >= 1; i--) {
      if (i === k.i) continue;
      if (String(k.a[i][0]).trim() === id || String(k.a[i][1]).trim() === kod) lap.deleteRow(i + 1);
    }
    k = keres();
    if (!k) return { hiba: 'Ez a kérés már nem létezik.' };
    lap.getRange(k.i + 1, 5, 1, 2).setValues([['Aktív', 'Jóváhagyta: ' + admin.nev + ', ' + Utilities.formatDate(new Date(), TZ, 'yyyy.MM.dd HH:mm')]]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/** Admin / területi vezető saját munkaideje az admin oldalról, GPS-ellenőrzéssel (mint a takarítói oldalon). */
function adminSajat(munkamenet, tipus, objNev, lat, lng, pontossag) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  if (TIPUSOK.indexOf(tipus) < 0) return { hiba: 'Ismeretlen művelet.' };
  lat = Number(lat); lng = Number(lng); pontossag = Math.round(Number(pontossag) || 0);
  if (!isFinite(lat) || !isFinite(lng)) return { hiba: 'Nem sikerült a helymeghatározás.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ny = nyitott_(admin.kod);
    if (tipus === 'Érkezés' && ny) return { hiba: 'Már fut a munkaidőd (' + ny.obj + ', ' + ny.ido + ' óta).' };
    if (tipus === 'Távozás' && !ny) return { hiba: 'Most nem fut a munkaidőd.' };
    const nev = tipus === 'Érkezés' ? String(objNev || '').trim() : ny.obj;
    const objSor = lap_(LAP.OBJ).getDataRange().getValues().slice(1).filter(function (r) { return String(r[1]).trim() === String(nev).trim(); })[0];
    const obj = objSor ? objektum_(String(objSor[0]).trim()) : null;
    if (!obj) return { hiba: 'Ismeretlen helyszín.' };
    const kor = jogKor_(admin);
    if (tipus === 'Érkezés' && kor && !kor.obj[kis_(obj.nev)]) return { hiba: 'Ez a helyszín nem a te területedhez tartozik.' };
    const tav = Math.round(tavolsag_(lat, lng, obj.lat, obj.lng));
    const elfogadva = tav <= (obj.korzet || ALAP_KORZET);
    let most = new Date(), megj = 'Admin oldalról';
    if (elfogadva && tipus === 'Érkezés') {
      const msz = muszakKeres_(obj.nev, obj.kod, most, admin.kod);
      if (msz) {
        const tenyl = Utilities.formatDate(most, TZ, 'HH:mm');
        if (most.getTime() < msz.kezd.getTime()) { megj += ' · Műszak ' + msz.cimke + ' · tényleges érkezés ' + tenyl; most = new Date(msz.kezd.getTime()); }
        else { const kes = Math.floor((most.getTime() - msz.kezd.getTime()) / 60000); megj += ' · Műszak ' + msz.cimke + (kes >= KESES_PERC ? ' · Késés: ' + kes + ' perc' : ''); }
      }
    }
    lap_(LAP.NAPLO).appendRow([most, Utilities.formatDate(most, TZ, 'yyyy.MM.dd'), Utilities.formatDate(most, TZ, 'HH:mm'),
      admin.kod, admin.nev, obj.kod, obj.nev, tipus, elfogadva ? 'Elfogadva' : 'Elutasítva – távol', tav, pontossag, lat, lng, megj]);
    return { ok: elfogadva, tav: tav, obj: obj.nev, tipus: tipus, ido: Utilities.formatDate(most, TZ, 'HH:mm'),
      perc: (elfogadva && tipus === 'Távozás') ? Math.round((most.getTime() - ny.ms) / 60000) : null };
  } finally {
    lock.releaseLock();
  }
}

/** Admin: munkaidő kézi indítása (Érkezés most, a dolgozó helyett) – annak, akinek nincs telefonja. */
function adminInditas(munkamenet, kod, objNev, indok) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  kod = String(kod || ''); objNev = String(objNev || '').trim();
  const d = dolgozok_().filter(function (x) { return x.kod === kod; })[0];
  if (!d) return { hiba: 'Ismeretlen dolgozó.' };
  const objSor = lap_(LAP.OBJ).getDataRange().getValues().slice(1).filter(function (r) { return String(r[1]).trim() === objNev; })[0];
  const obj = objSor ? objektum_(String(objSor[0]).trim()) : null;
  if (!obj) return { hiba: 'Ismeretlen helyszín.' };
  const korI = jogKor_(admin);
  if (korI && !korI.obj[kis_(obj.nev)]) return { hiba: 'Ez a helyszín nem a te területedhez tartozik.' };
  if (korI && kod === admin.kod) return { hiba: 'A saját munkaidődet fent, a „Saját munkaidőm” kártyán indítsd, a helyszínen.' };
  indok = String(indok || '').trim().slice(0, 120);
  if (korI && !indok) return { hiba: 'Írd be, miért indítod kézzel (pl. nincs telefonja, lemerült a telefonja).' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const mar = nyitott_(kod);
    if (mar) return { hiba: d.nev + ' már dolgozik (' + mar.obj + ', ' + mar.ido + ' óta).' };
    let most = new Date();
    let megj = 'Kézi indítás: ' + admin.nev + (indok ? ' (ok: ' + indok + ')' : '');
    const msz = muszakKeres_(obj.nev, obj.kod, most, kod);
    if (msz) {
      const tenyl = Utilities.formatDate(most, TZ, 'HH:mm');
      if (most.getTime() < msz.kezd.getTime()) {
        megj += ' · Műszak ' + msz.cimke + ' · tényleges érkezés ' + tenyl;
        most = new Date(msz.kezd.getTime());
      } else {
        const kes = Math.floor((most.getTime() - msz.kezd.getTime()) / 60000);
        megj += ' · Műszak ' + msz.cimke + (kes >= KESES_PERC ? ' · Késés: ' + kes + ' perc' : '');
      }
    }
    lap_(LAP.NAPLO).appendRow([most, Utilities.formatDate(most, TZ, 'yyyy.MM.dd'), Utilities.formatDate(most, TZ, 'HH:mm'),
      d.kod, d.nev, obj.kod, obj.nev, 'Érkezés', 'Elfogadva', '', '', '', '', megj]);
    return { ok: true, nev: d.nev, ido: Utilities.formatDate(most, TZ, 'HH:mm') };
  } finally {
    lock.releaseLock();
  }
}

/** Admin: egy dolgozó futó munkaidejének kézi leállítása (Távozást rögzít most, a dolgozó helyett). */
function adminLeallitas(munkamenet, kod) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  kod = String(kod || '');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const lap = lap_(LAP.NAPLO);
    const adat = lap.getDataRange().getValues();
    let r = null;
    for (let i = adat.length - 1; i >= 1; i--) {
      if (String(adat[i][3]) === kod && adat[i][8] === 'Elfogadva' && adat[i][0] instanceof Date) { r = adat[i]; break; }
    }
    if (!r || r[7] !== 'Érkezés') return { hiba: 'Ennek a dolgozónak már nem fut a munkaideje.' };
    const korL = jogKor_(admin);
    if (korL && !korL.dolg[kod] && !korL.obj[kis_(r[6])]) return { hiba: 'Ez a dolgozó nem a te területeden dolgozik.' };
    if (korL && kod === admin.kod) return { hiba: 'A saját munkaidődet fent, a „Saját munkaidőm” kártyán állítsd le, a helyszínen.' };
    const most = new Date();
    lap.appendRow([most, Utilities.formatDate(most, TZ, 'yyyy.MM.dd'), Utilities.formatDate(most, TZ, 'HH:mm'),
      r[3], r[4], r[5], r[6], 'Távozás', 'Elfogadva', '', '', '', '',
      'Kézi leállítás: ' + admin.nev + ', ' + Utilities.formatDate(most, TZ, 'yyyy.MM.dd HH:mm')]);
    return { ok: true, nev: String(r[4]), perc: Math.round((most.getTime() - r[0].getTime()) / 60000) };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Havi összesítő ---------- */

function haviOsszesito() {
  const alap = Utilities.formatDate(new Date(), TZ, 'yyyy-MM');
  let ho = String(lap_(LAP.BEALL).getRange('B3').getDisplayValue() || '').trim().replace('.', '-');
  if (!/^\d{4}-\d{2}$/.test(ho)) ho = alap;

  const ev = Number(ho.slice(0, 4)), honap = Number(ho.slice(5, 7));
  const kezd = new Date(ev, honap - 1, 1);
  const veg = new Date(ev, honap, 1);
  const vegPlusz = new Date(ev, honap, 2); // éjszakás műszak a hónap utolsó napján

  const adat = lap_(LAP.NAPLO).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[8] === 'Elfogadva' && r[0] instanceof Date && r[0] >= new Date(kezd.getTime() - 86400000) && r[0] < vegPlusz; })
    .map(function (r) { return { t: r[0], dKod: String(r[3]), dNev: r[4], oKod: String(r[5]), oNev: r[6], tipus: r[7], m: String(r[13] || '') }; })
    .sort(function (a, b) { return a.t - b.t; });

  const dolgonkent = {};
  adat.forEach(function (r) { (dolgonkent[r.dKod] = dolgonkent[r.dKod] || []).push(r); });

  const muszakok = [];
  Object.keys(dolgonkent).forEach(function (kod) {
    let nyitott = null;
    dolgonkent[kod].forEach(function (r) {
      if (r.tipus === 'Érkezés') {
        if (nyitott) muszakok.push(muszak_(nyitott, null, 'Hiányzó távozás'));
        nyitott = r;
      } else {
        if (nyitott && (r.t - nyitott.t) <= MAX_MUSZAK_ORA * 3600000) {
          muszakok.push(muszak_(nyitott, r, nyitott.oKod !== r.oKod ? 'Más objektumon távozott' : ''));
        } else {
          if (nyitott) muszakok.push(muszak_(nyitott, null, 'Hiányzó távozás'));
          muszakok.push(muszak_(null, r, 'Hiányzó érkezés'));
        }
        nyitott = null;
      }
    });
    if (nyitott) {
      const folyamatban = (new Date() - nyitott.t) <= MAX_MUSZAK_ORA * 3600000;
      muszakok.push(muszak_(nyitott, null, folyamatban ? 'Még dolgozik' : 'Hiányzó távozás'));
    }
  });

  const honapban = muszakok.filter(function (m) { return m.kezd >= kezd && m.kezd < veg; })
    .sort(function (a, b) { return a.dNev.localeCompare(b.dNev, 'hu') || a.kezd - b.kezd; });

  // Műszakok lap
  const fmt = function (d) { return d ? Utilities.formatDate(d, TZ, 'yyyy.MM.dd HH:mm') : ''; };
  const musz = ujLap_(LAP.MUSZ, ['Dolgozó kódja', 'Dolgozó', 'Objektum', 'Érkezés', 'Távozás', 'Időtartam (ó:p)', 'Időtartam (óra)', 'Jelzés']);
  const sorok = honapban.map(function (m) {
    return [m.dKod, m.dNev, m.oNev, fmt(m.erk), fmt(m.tav), m.perc === null ? '' : oraPerc_(m.perc),
      m.perc === null ? '' : Math.round(m.perc / 60 * 100) / 100, m.jelzes];
  });
  if (sorok.length) musz.getRange(2, 1, sorok.length, 8).setValues(sorok);
  sorok.forEach(function (s, i) { if (s[7]) musz.getRange(i + 2, 1, 1, 8).setBackground('#FDEBD3'); });

  // Havi összesítő lap
  const ossz = {};
  honapban.forEach(function (m) {
    const o = ossz[m.dKod] = ossz[m.dKod] || { nev: m.dNev, db: 0, perc: 0, jel: 0 };
    if (m.perc !== null) { o.db++; o.perc += m.perc; }
    if (m.jelzes) o.jel++;
  });
  const osszLap = ujLap_(LAP.OSSZ, ['Hónap', 'Dolgozó kódja', 'Dolgozó', 'Műszakok száma', 'Összes idő (ó:p)', 'Összes idő (óra)', 'Ellenőrizendő tételek']);
  const osszSorok = Object.keys(ossz).map(function (k) {
    const o = ossz[k];
    return [ho, k, o.nev, o.db, oraPerc_(o.perc), Math.round(o.perc / 60 * 100) / 100, o.jel];
  }).sort(function (a, b) { return String(a[2]).localeCompare(String(b[2]), 'hu'); });
  if (osszSorok.length) osszLap.getRange(2, 1, osszSorok.length, 7).setValues(osszSorok);

  napiLap_(honapban);

  osszLap.getRange(osszSorok.length + 3, 1).setValue('Frissítve: ' + Utilities.formatDate(new Date(), TZ, 'yyyy.MM.dd HH:mm') +
    ' · ' + honapban.length + ' műszak · a narancssárga sorokat a Műszakok lapon ellenőrizd.');
}

/** Napi jelenlét: dolgozónként és naponként kezdés, befejezés, összes ledolgozott idő. */
function napiLap_(muszakok) {
  const NAPOK = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
  const napok = {};
  muszakok.forEach(function (m) {
    const nap = Utilities.formatDate(m.kezd, TZ, 'yyyy.MM.dd');
    const k = nap + '|' + m.dKod;
    const n = napok[k] = napok[k] || { nap: nap, datum: m.kezd, dKod: m.dKod, dNev: m.dNev, obj: [], kezd: null, veg: null, perc: 0, jel: [] };
    if (n.obj.indexOf(m.oNev) < 0) n.obj.push(m.oNev);
    if (m.erk && (!n.kezd || m.erk < n.kezd)) n.kezd = m.erk;
    if (m.tav && (!n.veg || m.tav > n.veg)) n.veg = m.tav;
    if (m.perc !== null) n.perc += m.perc;
    if (m.jelzes && n.jel.indexOf(m.jelzes) < 0) n.jel.push(m.jelzes);
  });
  const ido = function (d) { return d ? Utilities.formatDate(d, TZ, 'HH:mm') : ''; };
  const sorok = Object.keys(napok).map(function (k) { return napok[k]; })
    .sort(function (a, b) { return b.nap.localeCompare(a.nap) || a.dNev.localeCompare(b.dNev, 'hu'); })
    .map(function (n) {
      const napNev = NAPOK[Number(Utilities.formatDate(n.datum, TZ, 'u')) % 7];
      return [n.nap, napNev, n.dNev, n.obj.join(', '), ido(n.kezd), ido(n.veg),
        oraPerc_(n.perc), Math.round(n.perc / 60 * 100) / 100, n.jel.join(', ')];
    });
  if (!ss_().getSheetByName(LAP.NAPI)) ss_().insertSheet(LAP.NAPI, 0);
  const lap = ujLap_(LAP.NAPI, ['Dátum', 'Nap', 'Dolgozó', 'Objektum', 'Kezdés', 'Befejezés', 'Ledolgozott idő (ó:p)', 'Ledolgozott idő (óra)', 'Megjegyzés']);
  if (sorok.length) {
    lap.getRange(2, 1, sorok.length, 9).setValues(sorok);
    sorok.forEach(function (s, i) {
      if (s[8] === 'Még dolgozik') lap.getRange(i + 2, 1, 1, 9).setBackground('#E6F3F1');
      else if (s[8]) lap.getRange(i + 2, 1, 1, 9).setBackground('#FDEBD3');
    });
  }
  lap.setColumnWidth(4, 220);
  lap.setColumnWidth(9, 220);
}

/* ---------- Segédfüggvények ---------- */

function lap_(nev) {
  const l = ss_().getSheetByName(nev);
  if (!l) throw new Error('Hiányzik a(z) "' + nev + '" lap. Futtasd a beallitas függvényt az Apps Scriptben.');
  return l;
}

function ujLap_(nev, fejlec) {
  const ss = ss_();
  let l = ss.getSheetByName(nev);
  if (!l) l = ss.insertSheet(nev);
  l.clear();
  l.appendRow(fejlec);
  l.getRange(1, 1, 1, fejlec.length).setFontWeight('bold').setBackground('#E6F3F1');
  l.setFrozenRows(1);
  return l;
}

/** Objektum neve (kisbetűvel) -> terület, az Objektumok lap "Terület" oszlopából (ha nincs, létrehozza). */
function objektumTeruletek_() {
  const lap = lap_(LAP.OBJ);
  const adat = lap.getDataRange().getValues();
  const fej = adat[0].map(function (x) { return String(x).trim().toLowerCase(); });
  let oszl = fej.indexOf('terület');
  if (oszl < 0) {
    lap.getRange(1, lap.getLastColumn() + 1).setValue('Terület').setFontWeight('bold').setBackground('#E6F3F1');
    return {};
  }
  const m = {};
  adat.slice(1).forEach(function (r) {
    const nev = String(r[1] || '').trim().toLowerCase(), t = String(r[oszl] || '').trim();
    if (nev && t) m[nev] = t;
  });
  return m;
}

function objektum_(kod) {
  kod = String(kod || '').trim();
  if (!kod) return null;
  const sor = lap_(LAP.OBJ).getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim() === kod; })[0];
  if (!sor) return null;
  const lat = Number(sor[3]), lng = Number(sor[4]);
  if (!isFinite(lat) || !isFinite(lng)) return null;
  return { kod: kod, nev: String(sor[1]), lat: lat, lng: lng, korzet: Number(sor[5]) || ALAP_KORZET };
}

function dolgozok_() {
  const dAdat = lap_(LAP.DOLG).getDataRange().getValues();
  const fej = dAdat[0] || [];
  const oszlop = function (minta, alap) { const i = fej.findIndex(function (x) { return minta.test(String(x).trim()); }); return i >= 0 ? i : alap; };
  const jvOsz = oszlop(/^jogviszony/i, -1);
  // Oszlopok fejléc alapján, hogy egy oszlop törlése vagy áthelyezése ne keverje össze az adatokat
  const beosztOsz = oszlop(/^beoszt/i, -1);
  const berOsz = oszlop(/órab[ée]r/i, 7);
  const jogOsz = oszlop(/^jogosults/i, 8);
  return dAdat.slice(1)
    .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); })
    .map(function (r) {
      const vezMinta = /\s*[-–(,]?\s*vezet[őo]\)?\s*$/i;
      const nevNyers = String(r[1]).trim();
      return { kod: String(r[0]).trim(), nev: nevNyers.replace(vezMinta, '').trim() || nevNyers,
        vezeto: vezMinta.test(nevNyers) || (beosztOsz >= 0 && /vezet[őo]/i.test(String(r[beosztOsz] || ''))),
        aktiv: String(r[2]).trim().toLowerCase() !== 'nem',
        pin: ('0000' + String(r[3]).trim()).slice(-4).replace(/^0000$/, ''),
        adminPin: /^\d{6}$/.test(String(r[4] || '').trim()) ? String(r[4]).trim() : '',
        terulet: String(r[5] || '').trim(),
      ber: berSzam_(r[berOsz]),
        jelleg: jellegBetu_(jvOsz >= 0 ? r[jvOsz] : ''),
        // Jogosultság a Beosztás (G) oszlopból: "admin" = teljes hozzáférés, "vezető" = területi vezetői felület.
        // Ha a G oszlop egyik sem, a régi Jogosultság (I) oszlop számít.
        jog: (function () {
          const b = beosztOsz >= 0 ? String(r[beosztOsz] || '').trim().toLowerCase() : '';
          if (/admin/.test(b)) return 'teljes';
          if (/vezet[őo]/.test(b)) return 'területi';
          return String(r[jogOsz] || '').trim().toLowerCase();
        })() };
    });
}

/** Jogviszony betűje: B = bejelentett (fix), E = EFO, N = nincs megadva (üres vagy ismeretlen). */
function jellegBetu_(x) {
  const t = String(x || '').trim().toLowerCase();
  if (t.charAt(0) === 'b') return 'B';
  if (t.charAt(0) === 'e') return 'E';
  return 'N';
}

/** Létrehozza a Dolgozók lapon a Jogviszony oszlopot, ha még nincs. */
function jogviszonyOszlop() {
  const dl = lap_(LAP.DOLG);
  const fej = dl.getRange(1, 1, 1, Math.max(dl.getLastColumn(), 1)).getValues()[0];
  if (fej.some(function (x) { return /^jogviszony/i.test(String(x).trim()); })) return;
  const oszl = Math.max(dl.getLastColumn(), 9) + 1;
  dl.getRange(1, oszl).setValue('Jogviszony (B/E)').setFontWeight('bold').setBackground('#E6F3F1');
  dl.getRange(2, oszl, Math.max(dl.getMaxRows() - 1, 1), 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['B', 'E'], true).setAllowInvalid(true).build());
}

function eszkozok_() {
  return lap_(LAP.ESZK).getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) {
      return { id: String(r[0]).trim(), dolgKod: String(r[1]).trim(), nev: String(r[2]).trim(), ido: r[3],
        varakozik: String(r[4] || '').trim() === ESZK_VAR, megj: String(r[5] || '').trim(), ujj: String(r[6] || '').trim() };
    });
}

function eszkozDolgozo_(eszkoz) {
  const e = eszkozok_().filter(function (x) { return x.id === eszkoz && !x.varakozik; })[0];
  if (!e) return null;
  return dolgozok_().filter(function (d) { return d.kod === e.dolgKod; })[0] || null;
}

function ervenyesUjj_(u) {
  return typeof u === 'string' && /^[a-f0-9]{16}$/.test(u);
}

/** Az Eszközök lap adatai; a G oszlop a telefon jellemzőiből képzett ujjlenyomat. */
function eszkozUjjak_() {
  const lap = lap_(LAP.ESZK);
  if (!String(lap.getRange(1, 7).getValue()).trim()) lap.getRange(1, 7).setValue('Ujjlenyomat').setFontWeight('bold');
  return lap.getDataRange().getValues();
}

/** Elmenti vagy frissíti a felismert telefon ujjlenyomatát. */
function ujjMent_(eszkoz, ujj) {
  if (!ervenyesUjj_(ujj)) return;
  const lap = lap_(LAP.ESZK);
  const adat = eszkozUjjak_();
  for (let i = 1; i < adat.length; i++) {
    if (String(adat[i][0]).trim() === eszkoz && String(adat[i][6] || '').trim() !== ujj) lap.getRange(i + 1, 7).setValue(ujj);
  }
}

/**
 * Ha a telefon elfelejtette az azonosítóját, az ujjlenyomat alapján visszaköti PIN nélkül,
 * de csak ha pontosan egy dolgozó jóváhagyott telefonjával egyezik. Ha több dolgozóéval is, marad a PIN.
 */
function eszkozVisszaallit_(eszkoz, ujj) {
  if (!ervenyesUjj_(ujj)) return null;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const lap = lap_(LAP.ESZK);
    const adat = eszkozUjjak_();
    const sorok = [];
    for (let i = 1; i < adat.length; i++) {
      if (String(adat[i][0]).trim() && String(adat[i][6] || '').trim() === ujj && String(adat[i][4] || '').trim() !== ESZK_VAR) sorok.push(i);
    }
    const kodok = sorok.map(function (i) { return String(adat[i][1]).trim(); })
      .filter(function (k, j, a) { return a.indexOf(k) === j; });
    if (kodok.length !== 1) return null;
    const i = sorok[sorok.length - 1];
    lap.getRange(i + 1, 1).setValue(eszkoz);
    lap.getRange(i + 1, 6).setValue('Automatikusan visszaállítva ' + Utilities.formatDate(new Date(), TZ, 'MM.dd. HH:mm'));
    return eszkozDolgozo_(eszkoz);
  } finally {
    lock.releaseLock();
  }
}

/** A PIN-nel történt belépés érvényessége (telefononként, BELEPES_NAP napig). */
const BELEPES_NAP = 7;
function belepesErvenyes_(eszkoz, dolgKod) {
  let m = null;
  try { m = JSON.parse(PropertiesService.getScriptProperties().getProperty('ses_' + eszkoz) || 'null'); } catch (e) {}
  return !!(m && m.kod === dolgKod && m.lej > Date.now());
}

function ervenyesEszkoz_(e) {
  return typeof e === 'string' && /^[a-f0-9]{32}$/.test(e);
}

function utolsoMai_(dolgKod) {
  const ma = Utilities.formatDate(new Date(), TZ, 'yyyy.MM.dd');
  const adat = lap_(LAP.NAPLO).getDataRange().getValues();
  for (let i = adat.length - 1; i >= 1; i--) {
    const r = adat[i];
    if (String(r[3]) === dolgKod && r[8] === 'Elfogadva') {
      const nap = r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy.MM.dd')
        : (r[1] instanceof Date ? Utilities.formatDate(r[1], TZ, 'yyyy.MM.dd') : String(r[1]).trim());
      const ido = r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'HH:mm')
        : (r[2] instanceof Date ? Utilities.formatDate(r[2], TZ, 'HH:mm') : String(r[2]));
      return nap === ma ? (r[7] + ': ' + ido) : '';
    }
  }
  return '';
}

/**
 * Ha a dolgozó legutolsó elfogadott bejegyzése Érkezés (és 16 órán belüli), visszaadja a kezdést a stopperhez.
 * Így éjszakai, éjfélen átnyúló műszaknál is megy.
 */
function nyitott_(dolgKod) {
  const adat = lap_(LAP.NAPLO).getDataRange().getValues();
  for (let i = adat.length - 1; i >= 1; i--) {
    const r = adat[i];
    if (String(r[3]) === dolgKod && r[8] === 'Elfogadva') {
      if (r[7] === 'Érkezés' && r[0] instanceof Date && Date.now() - r[0].getTime() < 16 * 3600000) {
        return { ms: r[0].getTime(), ido: Utilities.formatDate(r[0], TZ, 'HH:mm'), obj: String(r[6]), oKod: String(r[5]), megj: String(r[13] || '') };
      }
      return null;
    }
  }
  return null;
}

function tavolsag_(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function muszak_(erk, tav, jelzes) {
  const m = muszakAlap_(erk, tav, jelzes);
  m.kezi = !!(erk && /^Kézi indítás/.test(erk.m || ''));
  if (m.perc !== null && jelenLevonas_(erk, tav)) {
    m.perc = Math.max(0, m.perc - JELEN_LEVONAS_PERC);
    m.levonas = JELEN_LEVONAS_PERC;
    m.jelzes = (m.jelzes ? m.jelzes + ' · ' : '') + 'Nem igazolta a jelenlétét (−' + JELEN_LEVONAS_PERC + ' perc)';
  }
  return m;
}

function muszakAlap_(erk, tav, jelzes) {
  const alap = erk || tav;
  return {
    dKod: alap.dKod, dNev: alap.dNev, oNev: erk ? erk.oNev : tav.oNev,
    erk: erk ? erk.t : null, tav: tav ? tav.t : null,
    kezd: alap.t,
    perc: erk && tav ? Math.round((tav.t - erk.t) / 60000) : null,
    jelzes: jelzes
  };
}

function oraPerc_(perc) {
  return Math.floor(perc / 60) + ':' + ('0' + (perc % 60)).slice(-2);
}


/** Az Objektumok lap összes helyszíne (név + terület) az admin felület csoportjaihoz. */
function objLista_() {
  const ter = objektumTeruletek_();
  return lap_(LAP.OBJ).getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); })
    .map(function (r) { const nev = String(r[1]).trim(); return { nev: nev, terulet: ter[nev.toLowerCase()] || '' }; });
}


/**
 * Ha valaki AUTO_LEALLITAS_ORA óránál régebben érkezett és azóta nem távozott,
 * a rendszer rögzít helyette egy Távozást pontosan az érkezés + ${AUTO_LEALLITAS_ORA} óra időpontra.
 */
function autoLeallitas_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;
  try {
    const lap = lap_(LAP.NAPLO);
    const adat = lap.getDataRange().getValues();
    const most = Date.now(), hatar = AUTO_LEALLITAS_ORA * 3600000;
    const utolso = {};
    for (let i = 1; i < adat.length; i++) {
      const r = adat[i];
      if (r[8] !== 'Elfogadva' || !(r[0] instanceof Date)) continue;
      if (most - r[0].getTime() > 48 * 3600000) continue;
      const k = String(r[3]);
      if (!utolso[k] || r[0].getTime() >= utolso[k][0].getTime()) utolso[k] = r;
    }
    let db = 0;
    Object.keys(utolso).forEach(function (k) {
      const r = utolso[k];
      if (r[7] !== 'Érkezés') return;
      const msz = muszakKeres_(String(r[6]), String(r[5]), r[0], String(r[3]));
      let veg, ok;
      if (msz) {
        if (most < msz.veg.getTime() + MUSZAK_TURELEM_PERC * 60000) return;
        veg = msz.veg; ok = 'Automatikus leállítás (műszak vége ' + Utilities.formatDate(msz.veg, TZ, 'HH:mm') + ')';
      } else {
        if (most - r[0].getTime() < hatar) return;
        veg = new Date(r[0].getTime() + hatar); ok = 'Automatikus leállítás (' + AUTO_LEALLITAS_ORA + ' óra)';
      }
      lap.appendRow([veg, Utilities.formatDate(veg, TZ, 'yyyy.MM.dd'), Utilities.formatDate(veg, TZ, 'HH:mm'),
        r[3], r[4], r[5], r[6], 'Távozás', 'Elfogadva', '', '', '', '', ok]);
      db++;
    });
    return db;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Műszakrend (helyszínenkénti műszakidők) ---------- */

const LAP_MUSZAKREND = 'Műszakrend';
let MUSZAKREND_CACHE = null;

/** Kézzel futtatható: létrehozza / kiegészíti a Műszakrend lapot, és naplózza a sorait. */
function muszakrendFeltoltes() {
  MUSZAKREND_CACHE = null;
  Logger.log(JSON.stringify(muszakrend_().map(function (s) { return s.obj + ' ' + s.kezdS + '–' + s.vegS; })));
}

/** A Műszakrend lap sorai. Ha nincs ilyen lap, létrehozza a Bocskai két műszakjával. */
function muszakrend_() {
  if (MUSZAKREND_CACHE) return MUSZAKREND_CACHE;
  const ss = ss_();
  let lap = ss.getSheetByName(LAP_MUSZAKREND);
  if (!lap) {
    lap = ss.insertSheet(LAP_MUSZAKREND);
    lap.getRange('A:D').setNumberFormat('@');
    lap.getRange(1, 1, 3, 4).setValues([
      ['Objektum (név eleje vagy kód)', 'Napok (pl. H-P, H-V, Szo-V, H,Sze,P)', 'Kezdés (óó:pp)', 'Vége (óó:pp)'],
      ['Bocskai', 'H-P', '07:00', '15:00'],
      ['Bocskai', 'H-P', '16:00', '20:00']
    ]);
    lap.getRange('1:1').setFontWeight('bold');
    lap.setFrozenRows(1);
    lap.setColumnWidths(1, 4, 220);
  }
  // Egyszeri feltöltés: Westend műszakjai (kezdési időpontonként a leghosszabb műszak vége). Ha törlöd a sorokat, nem jönnek vissza.
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('mr_westend')) {
    const ws = [
      ['Westend', 'H-V', '06:00', '22:00'],
      ['Westend', 'H,Szo,V', '08:00', '22:00'],
      ['Westend', 'K-P', '08:00', '16:00'],
      ['Westend', 'H-V', '09:00', '22:00'],
      ['Westend', 'H-V', '10:00', '22:00'],
      ['Westend', 'Szo-V', '11:00', '19:00'],
      ['Westend', 'H-V', '22:00', '06:00']
    ];
    lap.getRange(lap.getLastRow() + 1, 1, ws.length, 4).setNumberFormat('@').setValues(ws);
    props.setProperty('mr_westend', '1');
    props.setProperty('mr_westend2', '1');
  }
  // Egyszeri javítás: a Westend 12–16 (Sóház) és 14–22 (délutános) sorainak törlése.
  if (!props.getProperty('mr_westend2')) {
    const a = lap.getDataRange().getDisplayValues();
    for (let i = a.length - 1; i >= 1; i--) {
      const o = String(a[i][0]).trim().toLowerCase(), k = String(a[i][2]).trim(), v = String(a[i][3]).trim();
      if (o === 'westend' && ((k === '12:00' && v === '16:00') || (k === '14:00' && v === '22:00'))) lap.deleteRow(i + 1);
    }
    props.setProperty('mr_westend2', '1');
  }
  // Egyszeri feltöltés: Westend 6–14 és 14–22 műszak névre szólóan (E oszlop: Dolgozó). Az érkezés ideje dönti el, melyik.
  if (!props.getProperty('mr_westend3')) {
    lap.getRange(1, 5).setValue('Dolgozó (csak rájuk vonatkozik, vesszővel; üres = mindenki)').setFontWeight('bold');
    lap.setColumnWidth(5, 320);
    const nevek = 'Kiss István, Nagy László, Szplóris Renáta';
    const ws3 = [
      ['Westend', 'H-V', '06:00', '14:00', nevek],
      ['Westend', 'H-V', '14:00', '22:00', nevek]
    ];
    lap.getRange(lap.getLastRow() + 1, 1, ws3.length, 5).setNumberFormat('@').setValues(ws3);
    props.setProperty('mr_westend3', '1');
  }
  const perc = function (s) { const x = /^(\d{1,2})[:.](\d{2})/.exec(String(s || '').trim()); return x ? Number(x[1]) * 60 + Number(x[2]) : null; };
  MUSZAKREND_CACHE = lap.getDataRange().getDisplayValues().slice(1).map(function (r) {
    return { obj: String(r[0] || '').trim().toLowerCase(), napok: napokHalmaz_(r[1]), kezd: perc(r[2]), veg: perc(r[3]), kezdS: String(r[2]).trim(), vegS: String(r[3]).trim(), dolg: String(r[4] || '').split(/[,;]/).map(nevKulcs_).filter(Boolean) };
  }).filter(function (s) { return s.obj && s.kezd !== null && s.veg !== null; });
  return MUSZAKREND_CACHE;
}

/** "H-P", "H-V", "Szo-V", "H,Sze,P" -> 7 elemű tömb (0 = vasárnap … 6 = szombat). */
function napokHalmaz_(s) {
  const sor = ['h', 'k', 'sze', 'cs', 'p', 'szo', 'v'];
  const jsNap = { h: 1, k: 2, sze: 3, cs: 4, p: 5, szo: 6, v: 0 };
  const ki = [false, false, false, false, false, false, false];
  const t = String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[.]/g, '');
  if (!t) { return ki.map(function () { return true; }); }
  t.split(/[,;]/).forEach(function (resz) {
    const ab = resz.split(/[-–—]/);
    const a = sor.indexOf(ab[0]), b = sor.indexOf(ab[ab.length - 1]);
    if (a < 0 || b < 0) return;
    for (let i = a, n = 0; n < 7; i = (i + 1) % 7, n++) { ki[jsNap[sor[i]]] = true; if (i === b) break; }
  });
  return ki;
}

/**
 * Melyik műszakhoz tartozik egy érkezés ezen a helyszínen? A legközelebbi kezdésű műszakot adja vissza,
 * amelynek kezdete előtt legfeljebb 2 órával vagy a műszak közben érkezett. Éjfélen átnyúló műszakot is kezel.
 */
function muszakKeres_(objNev, objKod, t, dKod) {
  const nev = String(objNev || '').trim().toLowerCase(), kod = String(objKod || '').trim().toLowerCase();
  const osszes = muszakrend_().filter(function (s) { return s.obj === kod || (nev && nev.indexOf(s.obj) === 0); });
  // Névre szóló sorok (Műszakrend E oszlop): csak az ott felsorolt dolgozókra vonatkoznak. Ha a dolgozónak van ilyen sora
  // és az érkezése belefér valamelyikbe, abból választunk; különben az általános (név nélküli) sorokból.
  const dNev = dKod ? (dolgozok_().filter(function (d) { return d.kod === String(dKod).trim(); })[0] || {}).nev : '';
  const dKulcs = nevKulcs_(dNev);
  const sajat = dKulcs ? osszes.filter(function (s) { return s.dolg.some(function (x) { return nevEgyezik_(x, dKulcs); }); }) : [];
  const altalanos = osszes.filter(function (s) { return !s.dolg.length; });
  if (sajat.length) { const r = muszakValaszt_(sajat, t); if (r) return r; }
  return muszakValaszt_(altalanos, t);
}

function nevKulcs_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Az E oszlopba írt név (pl. "Renáta" vagy "Kiss István") akkor illik, ha minden szava szerepel a dolgozó nevében. */
function nevEgyezik_(minta, dKulcs) {
  const szavak = dKulcs.split(' ');
  return minta.split(' ').every(function (w) { return szavak.indexOf(w) >= 0; });
}

function muszakValaszt_(sorok, t) {
  if (!sorok.length || !(t instanceof Date)) return null;
  const ms = t.getTime();
  let legjobb = null;
  [0, -1].forEach(function (eltol) {
    const nap = Utilities.parseDate(Utilities.formatDate(new Date(ms + eltol * 86400000), TZ, 'yyyy-MM-dd') + ' 00:00', TZ, 'yyyy-MM-dd HH:mm');
    const hetNap = Number(Utilities.formatDate(nap, TZ, 'u')) % 7;
    sorok.forEach(function (s) {
      if (!s.napok[hetNap]) return;
      const kezd = nap.getTime() + s.kezd * 60000;
      const veg = nap.getTime() + s.veg * 60000 + (s.veg <= s.kezd ? 86400000 : 0);
      if (ms < kezd - 2 * 3600000 || ms >= veg) return;
      if (!legjobb || Math.abs(ms - kezd) < Math.abs(ms - legjobb.kezd.getTime())) {
        legjobb = { kezd: new Date(kezd), veg: new Date(veg), cimke: s.kezdS + '–' + s.vegS };
      }
    });
  });
  return legjobb;
}

/* ---------- Elszámolás, kifizetések, bérköltség ---------- */

const LAP_ELSZ = 'Elszámolás';
const LAP_KIF = 'Kifizetések';
const NINCS_TER = 'Nincs területhez rendelve';
const HET_NAPOK = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const HONAP_ROV = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

function kis_(x) { return String(x == null ? '' : x).trim().toLowerCase(); }

function berSzam_(x) {
  const n = Number(String(x == null ? '' : x).replace(/[\s ]/g, '').replace(/ft$/i, '').replace(',', '.'));
  return isFinite(n) && n > 0 ? n : 0;
}

/** Egyszer futtatható kézzel is: Elszámolás lap, Órabér oszlop, szorzó-beállítás, Kifizetések lap. */
function elszamolasBeallitas() {
  elszamolasSzabalyok_();
  berOszlop_();
  szorzo_();
  kifizetesLap();
}

function berOszlop_() {
  const dl = lap_(LAP.DOLG);
  if (!String(dl.getRange(1, 8).getValue()).trim()) dl.getRange(1, 8).setValue('Órabér (Ft)').setFontWeight('bold').setBackground('#E6F3F1');
}

/** Bérköltség-szorzó a Beállítások lapról (pl. 1,13 a járulékokkal). Ha nincs sora, létrehozza. */
function szorzo_() {
  const lap = lap_(LAP.BEALL);
  const cimke = 'Bérköltség szorzó (pl. 1,13 járulékkal; üresen 1)';
  const a = lap.getRange(1, 1, Math.max(lap.getLastRow(), 1), 2).getDisplayValues();
  for (let i = 0; i < a.length; i++) {
    if (String(a[i][0]).trim() === cimke) {
      const n = Number(String(a[i][1]).replace(/\s/g, '').replace(',', '.'));
      return isFinite(n) && n > 0 ? n : 1;
    }
  }
  lap.getRange(lap.getLastRow() + 1, 1, 1, 2).setValues([[cimke, '']]);
  return 1;
}

/** Az összes ismert terület neve: Területek lap + Objektumok lap Terület oszlopa. */
function teruletNevek_() {
  const nevek = [], lat = {};
  const add = function (t) { t = String(t || '').trim(); if (t && !lat[kis_(t)]) { lat[kis_(t)] = true; nevek.push(t); } };
  const terLap = ss_().getSheetByName(LAP_TER);
  if (terLap) terLap.getDataRange().getValues().slice(1).forEach(function (r) { add(r[0]); });
  const ot = objektumTeruletek_();
  Object.keys(ot).forEach(function (k) { add(ot[k]); });
  return nevek;
}

function hetNap_(x, alap) {
  if (typeof x === 'number' && isFinite(x)) return Math.round(x) % 7;
  const s = kis_(x);
  if (/^\d+$/.test(s)) return Number(s) % 7;
  if (s.indexOf('sze') === 0) return 3;
  if (s.indexOf('szo') === 0) return 6;
  if (s.indexOf('cs') === 0) return 4;
  if (s.indexOf('h') === 0) return 1;
  if (s.indexOf('k') === 0) return 2;
  if (s.indexOf('p') === 0) return 5;
  if (s.indexOf('v') === 0) return 0;
  return alap;
}

function napKezdet_(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function napPlusz_(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function napSzoveg_(d) { return HONAP_ROV[d.getMonth()] + ' ' + d.getDate() + '.'; }

/** Egy sor az Elszámolás lapról -> szabály. Üres vagy hibás ciklusnál: havi, 1-jétől, kifizetés 10-én. */
function szabaly_(r) {
  const c = kis_(r[1]);
  let ciklus = '';
  if (/^k[ée]t/.test(c)) ciklus = 'kétheti';
  else if (/^h[ée]t/.test(c)) ciklus = 'heti';
  else if (/^hav/.test(c)) ciklus = 'havi';
  const sz = { terulet: String(r[0]).trim(), ciklus: ciklus || 'havi', alap: !ciklus };
  if (sz.ciklus === 'havi') {
    sz.kezd = Math.min(Math.max(Math.round(Number(r[2])) || 1, 1), 28);
    sz.fiz = Math.min(Math.max(Math.round(Number(r[3])) || 10, 1), 28);
    sz.szoveg = 'Havi, a hónap ' + sz.kezd + '. napjától · kifizetés a következő ' + sz.fiz + '. napon';
  } else {
    sz.kezd = hetNap_(r[2], 1);
    sz.fiz = hetNap_(r[3], 5);
    if (sz.ciklus === 'kétheti') {
      let h = r[4] instanceof Date ? napKezdet_(r[4]) : null;
      if (!h) { const j1 = new Date(2026, 0, 1); h = napPlusz_(j1, (sz.kezd - j1.getDay() + 7) % 7); }
      sz.horgony = h;
    }
    const vegNap = (sz.kezd + 6) % 7;
    sz.szoveg = (sz.ciklus === 'heti' ? 'Heti' : 'Kétheti') + ', ' + HET_NAPOK[sz.kezd] + ' – ' + HET_NAPOK[vegNap] + ' · kifizetés: ' + HET_NAPOK[sz.fiz];
  }
  return sz;
}

/** Elszámolás lap: területenként egy szabály. Létrehozza, és felveszi az új területeket. */
function elszamolasSzabalyok_() {
  const ss = ss_();
  let lap = ss.getSheetByName(LAP_ELSZ);
  if (!lap) {
    lap = ss.insertSheet(LAP_ELSZ);
    lap.appendRow(['Terület', 'Ciklus (heti / kétheti / havi)', 'Időszak első napja', 'Kifizetés napja', 'Kétheti: egy időszak kezdő dátuma', 'Megjegyzés']);
    lap.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#E6F3F1');
    lap.setFrozenRows(1);
    lap.getRange('C1').setNote('Heti / kétheti: a hét napja, pl. szerda. Havi: a hónap napja (1–28).');
    lap.getRange('D1').setNote('Heti / kétheti: az időszak vége utáni első ilyen nap, pl. péntek. Havi: a következő hónap napja, pl. 10.');
    lap.getRange('E1').setNote('Csak kéthetinél: bármelyik időszak első napja, pl. 2026.11.18.');
    [200, 190, 160, 150, 230, 320].forEach(function (w, i) { lap.setColumnWidth(i + 1, w); });
    lap.getRange('B2:B200').setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(['heti', 'kétheti', 'havi'], true).setAllowInvalid(false).build());
  }
  const van = {};
  lap.getDataRange().getValues().slice(1).forEach(function (r) { if (String(r[0]).trim()) van[kis_(r[0])] = true; });
  const uj = [];
  const westend = function (t) { return [t, 'heti', 'szerda', 'péntek', '', 'Szerdától keddig, kifizetés pénteken']; };
  teruletNevek_().forEach(function (t) {
    if (van[kis_(t)]) return;
    van[kis_(t)] = true;
    uj.push(/westend/i.test(t) ? westend(t) : [t, '', '', '', '', 'Töltsd ki! Addig: havi, 1-jétől, kifizetés 10-én']);
  });
  if (!Object.keys(van).some(function (k) { return /westend/.test(k); })) uj.push(westend('Westend'));
  if (uj.length) lap.getRange(lap.getLastRow() + 1, 1, uj.length, 6).setValues(uj);
  return lap.getDataRange().getValues().slice(1)
    .filter(function (r) { return String(r[0]).trim(); })
    .map(szabaly_);
}

/** Az aktuális (vagy előző) elszámolási időszak: kezdet, vége (kizárólag), kifizetés napja. */
function idoszak_(sz, ref, elozo) {
  const ma = napKezdet_(ref);
  let kezd, veg;
  if (sz.ciklus === 'havi') {
    kezd = new Date(ma.getFullYear(), ma.getMonth() - (ma.getDate() >= sz.kezd ? 0 : 1), sz.kezd);
    if (elozo) kezd = new Date(kezd.getFullYear(), kezd.getMonth() - 1, sz.kezd);
    veg = new Date(kezd.getFullYear(), kezd.getMonth() + 1, sz.kezd);
  } else {
    const hossz = sz.ciklus === 'kétheti' ? 14 : 7;
    if (hossz === 14) {
      const k = Math.floor(Math.round((ma - sz.horgony) / 86400000) / 14);
      kezd = napPlusz_(sz.horgony, k * 14);
    } else {
      kezd = napPlusz_(ma, -((ma.getDay() - sz.kezd + 7) % 7));
    }
    if (elozo) kezd = napPlusz_(kezd, -hossz);
    veg = napPlusz_(kezd, hossz);
  }
  let fiz = veg;
  for (let i = 0; i < 40; i++) {
    const d = napPlusz_(veg, i);
    if (sz.ciklus === 'havi' ? d.getDate() === sz.fiz : d.getDay() === sz.fiz) { fiz = d; break; }
  }
  return { kezd: kezd, veg: veg, fiz: fiz };
}

/** Műszakok (érkezés–távozás párok), amelyek kezdete a [kezd, veg) időszakba esik. */
function muszakokTartomany_(kezd, veg) {
  const tol = kezd.getTime() - 86400000, ig = veg.getTime() + MAX_MUSZAK_ORA * 3600000;
  const adat = lap_(LAP.NAPLO).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[8] === 'Elfogadva' && r[0] instanceof Date && r[0].getTime() >= tol && r[0].getTime() < ig; })
    .map(function (r) { return { t: r[0], dKod: String(r[3]), dNev: String(r[4]), oKod: String(r[5]), oNev: String(r[6]), tipus: r[7], m: String(r[13] || '') }; })
    .sort(function (a, b) { return a.t - b.t; });
  const dolgonkent = {};
  adat.forEach(function (r) { (dolgonkent[r.dKod] = dolgonkent[r.dKod] || []).push(r); });
  const muszakok = [];
  Object.keys(dolgonkent).forEach(function (kod) {
    let nyitott = null;
    dolgonkent[kod].forEach(function (r) {
      if (r.tipus === 'Érkezés') {
        if (nyitott && nyitott.oKod === r.oKod && r.t - nyitott.t < 2 * 3600000) return; // dupla gombnyomás
        if (nyitott) muszakok.push(muszak_(nyitott, null, 'Hiányzó távozás'));
        nyitott = r;
      } else {
        if (nyitott && (r.t - nyitott.t) <= MAX_MUSZAK_ORA * 3600000) muszakok.push(muszak_(nyitott, r, ''));
        else {
          if (nyitott) muszakok.push(muszak_(nyitott, null, 'Hiányzó távozás'));
          muszakok.push(muszak_(null, r, 'Hiányzó érkezés'));
        }
        nyitott = null;
      }
    });
    if (nyitott) muszakok.push(muszak_(nyitott, null, (new Date() - nyitott.t) <= MAX_MUSZAK_ORA * 3600000 ? 'Még dolgozik' : 'Hiányzó távozás'));
  });
  return muszakok.filter(function (m) { return m.kezd >= kezd && m.kezd < veg; });
}

/**
 * Kifizetések területenként. Az órák a helyszín területéhez számítanak (Objektumok lap Terület oszlopa).
 * Aki egy időszakban több területen is dolgozott, mindegyiknél szerepel, megjegyzéssel.
 */
function kifizetesSzamol_(elozo, egyedi) {
  const szorzo = szorzo_();
  const szabalyok = elszamolasSzabalyok_();
  const most = new Date();
  const objTer = objektumTeruletek_();
  const ber = {};
  dolgozok_().forEach(function (d) { ber[d.kod] = d.ber; });
  const nincs = szabaly_([NINCS_TER, '', '', '', '']);
  const ter = szabalyok.concat([nincs]).map(function (sz) { return { sz: sz, id: egyedi ? { kezd: egyedi.kezd, veg: egyedi.veg, fiz: null } : idoszak_(sz, most, elozo) }; });
  const terIdx = {};
  ter.forEach(function (t, i) { if (terIdx[kis_(t.sz.terulet)] === undefined) terIdx[kis_(t.sz.terulet)] = i; });
  const nincsIdx = ter.length - 1;
  let minK = ter[0].id.kezd, maxV = ter[0].id.veg;
  ter.forEach(function (t) { if (t.id.kezd < minK) minK = t.id.kezd; if (t.id.veg > maxV) maxV = t.id.veg; });

  const eredm = ter.map(function (t) {
    return { terulet: t.sz.terulet, szabaly: t.sz.szoveg, alap: t.sz.alap && t.sz.terulet !== NINCS_TER,
      idoszak: napSzoveg_(t.id.kezd) + ' – ' + napSzoveg_(napPlusz_(t.id.veg, -1)),
      kifizetes: t.id.fiz ? napSzoveg_(t.id.fiz) + ' (' + HET_NAPOK[t.id.fiz.getDay()] + ')' : '', dolg: {} };
  });
  muszakokTartomany_(minK, maxV).forEach(function (m) {
    let i = terIdx[kis_(objTer[kis_(m.oNev)] || NINCS_TER)];
    if (i === undefined) i = nincsIdx;
    const t = ter[i];
    if (m.kezd < t.id.kezd || m.kezd >= t.id.veg) return;
    const d = eredm[i].dolg[m.dKod] = eredm[i].dolg[m.dKod] || { nev: m.dNev, perc: 0, db: 0, jel: 0, fut: false, obj: [], kezi: 0, levon: 0 };
    if (m.perc !== null) { d.perc += m.perc; d.db++; }
    if (m.jelzes === 'Még dolgozik') d.fut = true; else if (m.jelzes) d.jel++;
    if (d.obj.indexOf(m.oNev) < 0) d.obj.push(m.oNev);
    if (m.kezi) d.kezi++;
    if (m.levonas) d.levon++;
  });
  const hol = {};
  eredm.forEach(function (e, i) { Object.keys(e.dolg).forEach(function (k) { (hol[k] = hol[k] || []).push(i); }); });

  let teruletek = eredm.map(function (e, i) {
    const sorok = Object.keys(e.dolg).map(function (k) {
      const d = e.dolg[k], b = ber[k] || 0;
      return {
        kod: k, nev: d.nev, perc: d.perc, db: d.db, jel: d.jel, fut: d.fut, obj: d.obj, ber: b, kezi: d.kezi, levon: d.levon,
        osszeg: b ? Math.round(d.perc / 60 * b) : null,
        mashol: hol[k].filter(function (j) { return j !== i; }).map(function (j) {
          return eredm[j].terulet + ': ' + oraPerc_(eredm[j].dolg[k].perc) + ' óra' + (eredm[j].kifizetes ? ', kifizetés ' + eredm[j].kifizetes : '');
        })
      };
    }).sort(function (a, b) { return a.nev.localeCompare(b.nev, 'hu'); });
    return {
      terulet: e.terulet, szabaly: e.szabaly, alap: e.alap, idoszak: e.idoszak, kifizetes: e.kifizetes, sorok: sorok,
      osszPerc: sorok.reduce(function (o, s) { return o + s.perc; }, 0),
      osszFt: sorok.reduce(function (o, s) { return o + (s.osszeg || 0); }, 0),
      nincsBer: sorok.filter(function (s) { return s.osszeg === null; }).length,
      nincsTer: e.terulet === NINCS_TER
    };
  }).filter(function (t) { return !t.nincsTer || t.sorok.length; })
    .sort(function (a, b) { return a.nincsTer - b.nincsTer || a.terulet.localeCompare(b.terulet, 'hu'); });
  // Területi vezetők külön kifizetési részben (minden területük óráival összesítve), a területeknél nem szerepelnek.
  const vezKod = {}, nevKod = {};
  dolgozok_().forEach(function (d) { nevKod[nevNorm_(d.nev)] = d.kod; if (/^ter/.test(d.jog)) vezKod[d.kod] = true; });
  teruletek_().forEach(function (t) { const k = t.vezeto ? nevKod[nevNorm_(t.vezeto)] : null; if (k) vezKod[k] = true; });
  const vezSorok = {};
  const ujraOsszegez = function (t) {
    t.osszPerc = t.sorok.reduce(function (o, x) { return o + x.perc; }, 0);
    t.osszFt = t.sorok.reduce(function (o, x) { return o + (x.osszeg || 0); }, 0);
    t.nincsBer = t.sorok.filter(function (x) { return x.osszeg === null; }).length;
  };
  teruletek.forEach(function (t) {
    t.sorok = t.sorok.filter(function (x) {
      if (!vezKod[x.kod]) return true;
      const v = vezSorok[x.kod] || (vezSorok[x.kod] = { kod: x.kod, nev: x.nev, perc: 0, db: 0, jel: 0, fut: false, obj: [], ber: x.ber, kezi: 0, levon: 0, osszeg: 0, mashol: [] });
      v.perc += x.perc; v.db += x.db; v.jel += x.jel; v.fut = v.fut || x.fut; v.kezi += x.kezi; v.levon += x.levon;
      (x.obj || []).forEach(function (o) { if (v.obj.indexOf(o) < 0) v.obj.push(o); });
      v.mashol.push(t.terulet + ': ' + oraPerc_(x.perc) + ' óra');
      return false;
    });
    ujraOsszegez(t);
  });
  teruletek = teruletek.filter(function (t) { return !t.nincsTer || t.sorok.length; });
  const vl = Object.keys(vezSorok).map(function (k) {
    const v = vezSorok[k];
    v.osszeg = v.ber ? Math.round(v.perc / 60 * v.ber) : null;
    if (v.mashol.length < 2) v.mashol = [];
    return v;
  }).sort(function (a, b) { return a.nev.localeCompare(b.nev, 'hu'); });
  if (vl.length) {
    const vt = { terulet: 'Területi vezetők', szabaly: 'A területi vezetők órái az összes területükről összesítve.', alap: false,
      idoszak: teruletek.length ? teruletek[0].idoszak : '', kifizetes: egyedi ? '' : (teruletek.length ? teruletek[0].kifizetes : ''),
      sorok: vl, nincsTer: false, vezetok: true };
    ujraOsszegez(vt);
    teruletek.unshift(vt);
  }
  return { elozo: !!elozo, egyedi: !!egyedi, szorzo: szorzo, teruletek: teruletek };
}

/** Admin felület: Kifizetések oldal adatai (csak admin munkamenettel). */
function kifizetesAdat(munkamenet, elozo, tol, ig) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  berOszlop_();
  const egyedi = tolIg_(tol, ig);
  const ki = kifizetesSzamol_(!!elozo, egyedi);
  ki.tol = tol || ''; ki.ig = ig || '';
  const kor = jogKor_(admin);
  if (kor) ki.teruletek = ki.teruletek.filter(function (t) {
    if (t.vezetok) {
      // Területi vezető a vezetői részben csak a saját sorát látja.
      t.sorok = t.sorok.filter(function (x) { return x.kod === admin.kod; });
      t.osszPerc = t.sorok.reduce(function (o, x) { return o + x.perc; }, 0);
      t.osszFt = t.sorok.reduce(function (o, x) { return o + (x.osszeg || 0); }, 0);
      t.nincsBer = t.sorok.filter(function (x) { return x.osszeg === null; }).length;
      return t.sorok.length > 0;
    }
    return kor.ter[kis_(t.terulet)];
  });
  return ki;
}

/** Naptárban kijelölt tartomány ('ÉÉÉÉ-HH-NN'): kezdet és vége (kizárólag, az utolsó nap utáni nap). Legfeljebb 186 nap. */
function tolIg_(tol, ig) {
  const p = function (s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  let a = p(tol), b = p(ig);
  if (!a || !b) return null;
  if (b < a) { const c = a; a = b; b = c; }
  if ((b - a) / 86400000 > 186) b = napPlusz_(a, 186);
  return { kezd: a, veg: napPlusz_(b, 1) };
}

/** A Kifizetések lap újraírása (éjjel automatikusan, vagy kézzel futtatva). */
function kifizetesLap() {
  berOszlop_();
  const sorok = [];
  [true, false].forEach(function (elozo) {
    kifizetesSzamol_(elozo).teruletek.forEach(function (t) {
      t.sorok.forEach(function (s) {
        sorok.push([elozo ? 'Előző' : 'Aktuális', t.terulet, t.idoszak, t.kifizetes, s.nev, oraPerc_(s.perc),
          Math.round(s.perc / 60 * 100) / 100, s.ber || '', s.osszeg === null ? '' : s.osszeg,
          (s.mashol.length ? 'Máshol is dolgozott – ' + s.mashol.join('; ') : '') + (s.jel ? (s.mashol.length ? ' · ' : '') + s.jel + ' ellenőrizendő műszak' : '') + (s.kezi ? ' · ' + s.kezi + ' kézzel indított műszak' : '') + (s.levon ? ' · ' + s.levon + '× nem igazolt jelenlét (−' + (s.levon * JELEN_LEVONAS_PERC) + ' perc)' : '')]);
      });
    });
  });
  const l = ujLap_(LAP_KIF, ['Időszak', 'Terület', 'Dátumok', 'Kifizetés', 'Dolgozó', 'Óra (ó:p)', 'Óra', 'Órabér (Ft)', 'Fizetendő (Ft)', 'Megjegyzés']);
  if (sorok.length) l.getRange(2, 1, sorok.length, 10).setValues(sorok);
  l.getRange(sorok.length + 3, 1).setValue('Frissítve: ' + Utilities.formatDate(new Date(), TZ, 'yyyy.MM.dd HH:mm') +
    ' · Az órák a helyszín területéhez számítanak. Szabályok: Elszámolás lap; órabérek: Dolgozók lap H oszlop.');
  l.setColumnWidth(2, 180); l.setColumnWidth(3, 150); l.setColumnWidth(4, 140); l.setColumnWidth(5, 180); l.setColumnWidth(10, 420);
}

/* ---------- Takarítói oldal: ledolgozott órák naptár ---------- */

/** A telefonhoz kötött dolgozó saját ledolgozott órái napra bontva, a tol–ig napok között (legfeljebb kb. 3 hónap). */
function sajatOrak(eszkoz, tol, ig) {
  const dolg = ervenyesEszkoz_(eszkoz) ? eszkozDolgozo_(eszkoz) : null;
  if (!dolg || !dolg.aktiv) return { hiba: 'Ez a telefon nincs dolgozóhoz rendelve. Szólj a területi vezetőnek.' };
  return orakNaptar_(dolg, tol, ig);
}

/** Egy dolgozó ledolgozott órái napra bontva (takarítói és admin naptár közös része). */
function orakNaptar_(dolg, tol, ig) {
  const p = function (s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
  let k = p(tol), v = p(ig);
  if (!k || !v) return { hiba: 'Hibás dátum.' };
  if (v < k) { const x = k; k = v; v = x; }
  let csonkitva = false;
  if (Math.round((v - k) / 86400000) > 92) { v = napPlusz_(k, 92); csonkitva = true; }
  const napok = {};
  let ossz = 0;
  muszakokTartomany_(k, napPlusz_(v, 1)).forEach(function (m) {
    if (m.dKod !== dolg.kod) return;
    const nap = Utilities.formatDate(m.kezd, TZ, 'yyyy-MM-dd');
    const n = napok[nap] = napok[nap] || { perc: 0, db: 0, obj: [], jel: 0, fut: false };
    if (m.perc !== null) { n.perc += m.perc; n.db++; ossz += m.perc; }
    if (m.jelzes === 'Még dolgozik') { n.fut = true; n.futMs = m.erk ? new Date(m.erk).getTime() : null; } else if (m.jelzes) n.jel++;
    if (n.obj.indexOf(m.oNev) < 0) n.obj.push(m.oNev);
  });
  const f = function (d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
  return { nev: dolg.nev, tol: f(k), ig: f(v), napok: napok, ossz: ossz, csonkitva: csonkitva, szerverMs: Date.now() };
}

/** Admin felület: bármelyik dolgozó naptára (kód, vagy ha nincs, név alapján). */
function dolgozoOrak(munkamenet, kod, nev, tol, ig) {
  const admin = adminEllenoriz_(munkamenet);
  if (!admin) return { belepesKell: true };
  const mind = dolgozok_();
  const d = mind.filter(function (x) { return kod && x.kod === String(kod); })[0] ||
    mind.filter(function (x) { return kis_(x.nev) === kis_(nev); })[0];
  if (!d) return { hiba: 'Nem található a dolgozó: ' + nev };
  const kor = jogKor_(admin);
  if (kor && !kor.dolg[d.kod]) return { hiba: d.nev + ' nem a te területedhez tartozik.' };
  return orakNaptar_(d, tol, ig);
}


/* ---------- Jelenlét-ellenőrzés („Jelen vagyok” gomb a műszak második felében) ---------- */

/** Műszakonként rögzített, véletlenszerű szám 0 és 1 között (újratöltéskor nem változik). */
function jelenVeletlen_(kulcs) {
  let x = 2166136261;
  for (let i = 0; i < kulcs.length; i++) { x ^= kulcs.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return (x % 10000) / 10000;
}

/**
 * A jelenlét-ellenőrzés ablaka egy érkezéshez. Csak beosztásos helyszínen és telefonos érkezésnél van.
 * Lejárat: műszak vége − JELEN_LEJARAT_PERC. Megjelenés: véletlen időpont a műszak második felében,
 * úgy, hogy legalább JELEN_MIN_ABLAK_PERC perc maradjon a lejáratig.
 */
function jelenAblak_(objNev, objKod, erk, dKod, megj) {
  if (!(erk instanceof Date) || erk.getTime() < JELEN_KEZDET_MS) return null;
  if (/^(Kézi indítás|Admin oldalról)/.test(String(megj || ''))) return null;
  let msz = muszakKeres_(objNev, objKod, erk, dKod);
  // Műszak nélküli helyszín: az érkezéstől számított AUTO_LEALLITAS_ORA órás „műszak” (gomb 4 óra után, lejárat a 8. óra előtt 20 perccel).
  // A vége lefelé kerekítve egész órára (pl. 12:07-es érkezésnél 20:00), hogy a takarító kerek időpontot lásson.
  if (!msz) msz = { kezd: erk, veg: new Date(Math.floor((erk.getTime() + AUTO_LEALLITAS_ORA * 3600000) / 3600000) * 3600000) };
  const lejar = msz.veg.getTime() - JELEN_LEJARAT_PERC * 60000;
  const e = erk.getTime();
  if (e >= lejar) return null;
  const legkesobb = lejar - JELEN_MIN_ABLAK_PERC * 60000;
  const legkorabb = Math.max(e, msz.kezd.getTime() + (msz.veg.getTime() - msz.kezd.getTime()) / 2);
  // A gomb a műszak utolsó JELEN_MIN_ABLAK_PERC percében érhető el (nincs véletlen időpont).
  let nyit = legkesobb;
  nyit = Math.max(nyit, e);
  return { nyit: nyit, lejar: lejar };
}

let JELEN_CACHE = null;
/** Sikeres igazolások: "dolgozókód|érkezés ms" -> időpont. */
function jelenIgazolasok_() {
  if (JELEN_CACHE) return JELEN_CACHE;
  JELEN_CACHE = {};
  const lap = ss_().getSheetByName(LAP_JELEN);
  if (!lap) return JELEN_CACHE;
  lap.getDataRange().getValues().slice(1).forEach(function (r) {
    if (String(r[7]) === 'Igazolva' && r[0] instanceof Date) JELEN_CACHE[String(r[3]) + '|' + Number(r[10])] = r[0];
  });
  return JELEN_CACHE;
}

/** Igaz, ha a műszakból le kell vonni JELEN_LEVONAS_PERC percet (nem igazolta a jelenlétét a lejáratig). */
function jelenLevonas_(erk, tav) {
  if (!erk || !tav || !(erk.t instanceof Date) || !(tav.t instanceof Date)) return false;
  if (erk.t.getTime() < JELEN_LEVONAS_KEZDET_MS) return false;
  const ab = jelenAblak_(String(erk.oNev), String(erk.oKod), erk.t, String(erk.dKod), erk.m);
  if (!ab) return false;
  if (tav.t.getTime() < ab.lejar) return false; // a műszak vége előtt rendesen kijelentkezett (az automatikus leállítás pont a végén van)
  return !jelenIgazolasok_()[String(erk.dKod) + '|' + erk.t.getTime()];
}

/** A telefonnak: a futó műszak jelenlét-ellenőrzésének állapota. */
function jelenAllapot_(dKod, ny) {
  const ab = jelenAblak_(ny.obj, ny.oKod, new Date(ny.ms), dKod, ny.megj);
  if (!ab) return null;
  const kesz = jelenIgazolasok_()[dKod + '|' + ny.ms];
  return { nyit: ab.nyit, lejar: ab.lejar, lejarS: Utilities.formatDate(new Date(ab.lejar), TZ, 'HH:mm'),
    kesz: kesz ? Utilities.formatDate(kesz, TZ, 'HH:mm') : '', levonas: JELEN_LEVONAS_PERC };
}

/** A „Jelen vagyok” gomb: a helyszín ellenőrzése csak ebben a pillanatban. */
function jelenIgazol(eszkoz, lat, lng, pontossag) {
  const dolg = ervenyesEszkoz_(eszkoz) ? eszkozDolgozo_(eszkoz) : null;
  if (!dolg || !dolg.aktiv) return { hiba: 'Ez a telefon nincs dolgozóhoz rendelve. Szólj a területi vezetőnek.' };
  if (!belepesErvenyes_(eszkoz, dolg.kod)) return { cim: 'Lejárt a belépés', hiba: 'Olvasd be újra a QR-kódot, és add meg a PIN-kódodat.' };
  lat = Number(lat); lng = Number(lng); pontossag = Math.round(Number(pontossag) || 0);
  if (!isFinite(lat) || !isFinite(lng)) return { hiba: 'Nem sikerült a helymeghatározás.' };
  const ny = nyitott_(dolg.kod);
  if (!ny) return { hiba: 'Most nem fut a munkaidőd.' };
  const ab = jelenAblak_(ny.obj, ny.oKod, new Date(ny.ms), dolg.kod, ny.megj);
  if (!ab) return { hiba: 'Ennél a műszaknál nincs jelenlét-ellenőrzés.' };
  const most = Date.now();
  const lejarS = Utilities.formatDate(new Date(ab.lejar), TZ, 'HH:mm');
  if (most < ab.nyit) return { hiba: 'Még nem lehet megerősíteni, később nézz rá újra.' };
  if (most > ab.lejar) return { hiba: 'Lejárt: ' + lejarS + '-ig lehetett megerősíteni.' };
  const obj = objektum_(ny.oKod);
  if (!obj) return { hiba: 'Ismeretlen objektum.' };
  const tav = Math.round(tavolsag_(lat, lng, obj.lat, obj.lng));
  const ok = tav <= (obj.korzet || ALAP_KORZET);
  const d = new Date(most);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let lap = ss_().getSheetByName(LAP_JELEN);
    if (!lap) {
      lap = ss_().insertSheet(LAP_JELEN);
      lap.appendRow(['Időpont', 'Dátum', 'Idő', 'Dolgozó kódja', 'Dolgozó', 'Objektum', 'Érkezés', 'Eredmény', 'Távolság (m)', 'Pontosság (m)', 'Érkezés azonosító']);
      lap.getRange(1, 1, 1, 11).setFontWeight('bold').setBackground('#E6F3F1');
      lap.setFrozenRows(1);
      lap.getRange('K:K').setNumberFormat('0');
    }
    lap.appendRow([d, Utilities.formatDate(d, TZ, 'yyyy.MM.dd'), Utilities.formatDate(d, TZ, 'HH:mm'), dolg.kod, dolg.nev, obj.nev,
      Utilities.formatDate(new Date(ny.ms), TZ, 'yyyy.MM.dd HH:mm'), ok ? 'Igazolva' : 'Elutasítva – távol', tav, pontossag, ny.ms]);
  } finally {
    lock.releaseLock();
  }
  return { ok: ok, tav: tav, obj: obj.nev, ido: Utilities.formatDate(d, TZ, 'HH:mm'), lejarS: lejarS };
}
