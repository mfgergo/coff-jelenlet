#!/usr/bin/env python3
"""Coff Jelenlét – automatikus élesítés az Apps Scriptbe (GitHub Actionből fut).

Lépések:
  1. A CLASPRC_JSON titokból (clasp bejelentkezés) friss hozzáférési tokent kér.
  2. Ellenőrzi, hogy a token a coffapp fiókhoz tartozik (a webapp a telepítő nevében fut!).
  3. Biztonsági ellenőrzés: ha az élő kód közben a szerkesztőben módosult (nem egyezik sem az
     előző, sem az új git-változattal), MEGÁLL, hogy ne írja felül a kézi módosítást.
  4. Feltölti a src/ fájlokat, visszaolvasva ellenőrzi.
  5. Új verziót hoz létre, és az éles telepítést átállítja rá (a beállításait megtartva).

Környezeti változók: CLASPRC_JSON (kötelező), ELOZO_SRC (opcionális: mappa az előző src-vel).
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

SCRIPT_ID = '1yGZ1yOugIqHPACGta8ivDhW4kKNX3YzpPsU_bNNIWeZEisuFq55aC_68'
DEPLOYMENT_ID = 'AKfycbx0wl-Op-VhurINlK5Eb8qJJ9a0DXoZ2GRDntn1ylByaNLTE7YohqgMV4mtwD1mqho'
FIOK = 'mfg.coffapp@gmail.com'
API = f'https://script.googleapis.com/v1/projects/{SCRIPT_ID}'

# git fájl -> Apps Script fájlnév
FAJLOK = {'Kód.gs': 'Kód', 'Index.html': 'Index', 'Vezeto.html': 'Vezeto', 'appsscript.json': 'appsscript'}


def hiba(uz):
    print('::error::' + uz)
    sys.exit(1)


def keres(o, kulcs):
    if isinstance(o, dict):
        if kulcs in o:
            return o[kulcs]
        for v in o.values():
            r = keres(v, kulcs)
            if r:
                return r
    return None


def token_():
    nyers = os.environ.get('CLASPRC_JSON', '').strip()
    if not nyers:
        hiba('Hiányzik a CLASPRC_JSON titok a GitHub repó beállításaiból.')
    c = json.loads(nyers)
    adat = {
        'client_id': keres(c, 'client_id') or keres(c, 'clientId'),
        'client_secret': keres(c, 'client_secret') or keres(c, 'clientSecret'),
        'refresh_token': keres(c, 'refresh_token'),
        'grant_type': 'refresh_token',
    }
    if not all(adat.values()):
        hiba('A CLASPRC_JSON titok hiányos (client_id / client_secret / refresh_token).')
    try:
        v = urllib.request.urlopen('https://oauth2.googleapis.com/token', urllib.parse.urlencode(adat).encode())
    except urllib.error.HTTPError as e:
        hiba(f'A Google nem adott tokent ({e.code}). Valószínűleg vissza lett vonva: új bejelentkezés kell.')
    return json.load(v)['access_token']


def hivas(tok, modszer, url, test=None):
    r = urllib.request.Request(url, method=modszer,
                               data=json.dumps(test).encode() if test is not None else None,
                               headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json'})
    try:
        return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e:
        hiba(f'{modszer} {url} -> {e.code}: {e.read().decode()[:500]}')


def src_olvas(mappa):
    ki = {}
    for git_nev, as_nev in FAJLOK.items():
        p = os.path.join(mappa, git_nev)
        if os.path.exists(p):
            ki[as_nev] = open(p, encoding='utf-8').read()
    return ki


def main():
    tok = token_()

    email = hivas(tok, 'GET', 'https://www.googleapis.com/oauth2/v2/userinfo').get('email')
    if email != FIOK:
        hiba(f'A bejelentkezés a(z) {email} fiókhoz tartozik, nem a {FIOK} fiókhoz. Nem élesítek.')

    uj = src_olvas('src')
    if set(uj) != set(FAJLOK.values()):
        hiba('Nem található minden fájl a src/ mappában: ' + ', '.join(sorted(uj)))

    elo = hivas(tok, 'GET', f'{API}/content')
    elo_forras = {f['name']: f['source'] for f in elo['files']}

    if all(elo_forras.get(n) == s for n, s in uj.items()):
        print('Az élő kód már megegyezik a repóval, csak új verziót készítek, ha a telepítés le van maradva.')
    elozo_mappa = os.environ.get('ELOZO_SRC')
    if elozo_mappa and os.path.isdir(elozo_mappa):
        elozo = src_olvas(elozo_mappa)
        for n in uj:
            if elo_forras.get(n) not in (elozo.get(n), uj.get(n)):
                hiba(f'A(z) {n} fájlt közben valaki módosította az Apps Script szerkesztőben. '
                     'Nem írom felül: előbb szinkronizálni kell az élő kódot a repóba.')

    for f in elo['files']:
        if f['name'] in uj:
            f['source'] = uj[f['name']]
    hivas(tok, 'PUT', f'{API}/content', {'files': elo['files']})
    ell = {f['name']: f['source'] for f in hivas(tok, 'GET', f'{API}/content')['files']}
    if any(ell.get(n) != s for n, s in uj.items()):
        hiba('A feltöltött kód visszaolvasva nem egyezik.')
    print('Kód feltöltve és ellenőrizve.')

    regi = hivas(tok, 'GET', f'{API}/deployments/{DEPLOYMENT_ID}')
    leiras = ((os.environ.get('LEIRAS') or '').strip().splitlines() or ['Automatikus élesítés GitHubról'])[0][:100]
    v = hivas(tok, 'POST', f'{API}/versions', {'description': leiras})
    cfg = dict(regi['deploymentConfig'])
    cfg['versionNumber'] = v['versionNumber']
    cfg['description'] = leiras
    kesz = hivas(tok, 'PUT', f'{API}/deployments/{DEPLOYMENT_ID}', {'deploymentConfig': cfg})
    vt = {f['name']: f['source'] for f in hivas(tok, 'GET', f"{API}/content?versionNumber={v['versionNumber']}")['files']}
    if any(vt.get(n) != s for n, s in uj.items()):
        hiba('Az új verzió tartalma nem egyezik a repóval.')
    print(f"ÉLESÍTVE: {kesz['deploymentConfig']['versionNumber']}. verzió – {leiras}")


if __name__ == '__main__':
    main()
