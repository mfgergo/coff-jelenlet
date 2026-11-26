# Coff Jelenlét – munkautasítás Claude-nak

QR-kódos, GPS-ellenőrzött érkezés/távozás rögzítő a Coff Cleaning takarítóinak.
Google Apps Script webapp + Google Táblázat. A projekt korábban a claude.ai chatben készült,
innen folytatjuk Code módban.

## Hol él az éles rendszer
- **Apps Script projekt:** `1yGZ1yOugIqHPACGta8ivDhW4kKNX3YzpPsU_bNNIWeZEisuFq55aC_68` (tulajdonos: a coffapp Google-fiók)
- **Táblázat („Coff Jelenlét”):** `1y8QAXBd5XY41EP1u-Mydtef6_9u2UpUZBbb4Olx-9mE`. Olvasásra meg van osztva a csatolt Google-fiókkal, a Sheets connectorral elérhető.
- **Webapp:** `https://script.google.com/macros/s/AKfycbx0wl-Op-VhurINlK5Eb8qJJ9a0DXoZ2GRDntn1ylByaNLTE7YohqgMV4mtwD1mqho/exec` (`?o=OBJx` = objektum, `?admin=1` = vezetői felület)

## Fájlok
- `src/Kód.gs`: backend (a konstansok a fájl elején vannak: auto-leállítás, késés, jelenlét-igazolás stb.)
- `src/Index.html`: takarítói felület
- `src/Vezeto.html`: vezetői/admin felület
- `src/appsscript.json`: manifest (V8, Europe/Budapest, executeAs USER_DEPLOYING, ANYONE_ANONYMOUS)
- `docs/adatszerkezet.md`: a táblázat lapjai és oszlopai
- `design/`: képernyőtervek (`.dc.html`)
- `README.md`: az eredeti technikai dokumentáció (2026-11-18). Részben elavult, a kód az irányadó.

## Munkamenet eleje
1. **Frissítsd a kódot az élőről**, mert a felhasználó közben az Apps Script szerkesztőben is módosíthatott:
   Drive connector `download_file_content`, fileId = a projekt ID, `exportMimeType: application/vnd.google-apps.script+json`.
   Az eredmény JSON, a `content` mezőben `files[]` van (`name`, `type`, `source`). A fájlokat írd a `src/` mappába
   (server_js → `.gs`, html → `.html`, json → `.json`), és nézd meg a `git diff`-et. Ha változott, commitold „Élő verzió szinkron” üzenettel.
2. Olvasd el a `HANDOFF.md`-t: ott van, hol tartunk, és mi a következő lépés.

## Élesítés – AUTOMATIKUS
**Elég commitolni és pusholni a `main` ágra.** Ha a `src/` mappa változik, a GitHub Action
(`.github/workflows/elesites.yml` → `scripts/elesites.py`) 1–2 percen belül:
feltölti a kódot az Apps Scriptbe, visszaolvasva ellenőrzi, új verziót készít, és az éles telepítést
(`AKfycbx0wl-…`) átállítja rá. A verzió leírása a commit üzenet első sora (max. 100 karakter).
- A coffapp bejelentkezés a repó `CLASPRC_JSON` titkában van (2026-11-26 óta). Lejárt/visszavont
  bejelentkezésnél az Action hibával áll meg → új `clasp login` kell, és a titkot frissíteni.
- Biztonsági fék: ha az élő kódot közben az Apps Script szerkesztőben módosították, az Action megáll
  és nem ír felül. Ilyenkor előbb szinkronizáld az élő kódot a repóba (lásd „Munkamenet eleje”).
- Az eredmény ellenőrzése: a GitHub CLI token itt nem működik, ezért a felhasználótól kérdezd, vagy
  a Drive connectorral nézd meg, hogy az élő kód frissült-e.
- A felhasználónak MINDIG mondd meg, hogy élesbe került-e a módosítás. Kockázatos változtatásnál
  (pl. adatírás, levonás, triggerek) kérdezz rá push előtt, mert a push = élesítés.

**Kézi tartalék:** a felhasználó bemásolja a fájlokat az Apps Script szerkesztőbe, majd
**Telepítés → Bevezetések kezelése → ceruza → Verzió: Új verzió → Telepítés.**

## Szabályok
- A `beallitas` függvényt soha ne futtasd vagy futtattasd kézzel: újraépíti a triggereket.
- A táblázatban PIN-ek, órabérek és nevek vannak. Ezeket ne másold a repóba és ne publikáld.
- Magyarul kommunikálj, egyszerűen, nem programozó felhasználónak.
- Apps Script V8: nincs `import`/npm, csak a beépített szolgáltatások (SpreadsheetApp, PropertiesService, LockService stb.).
