# Coff Jelenlét – QR-os érkezés/távozás app

Forrás: a claude.ai chatben készült „Coff Jelenlét – technikai dokumentáció” (2026-11-18, élő verzió: 25.)
és a „Coff Cleaning – QR jelenléti app képernyők” design.

> A kód a Google Apps Scriptből lett letöltve (2026-11-26). Az élő verzió továbbra is ott fut:
> projekt ID `1yGZ1yOugIqHPACGta8ivDhW4kKNX3YzpPsU_bNNIWeZEisuFq55aC_68`.

> A lenti dokumentáció a 2026-11-18-i állapot. A táblázat azóta bővült, a mostani szerkezet: `docs/adatszerkezet.md`.

## Mappák
- `design/` – a képernyőtervek (név választás, főképernyő, siker, hiba, QR-plakát, vezetői táblázat)
- `src/` – az Apps Script kód: `Kód.gs` (backend), `Index.html` (takarítói felület), `Vezeto.html` (vezetői/admin felület), `appsscript.json`

## 1. Mi ez?
QR-kódos érkezés–távozás rögzítő webapp a Coff Cleaning takarítóinak. A takarító a saját telefonjával
beolvassa az objektumon kihelyezett QR-kódot, a rendszer GPS-szel ellenőrzi, hogy a helyszínen van-e,
és naplózza az érkezést vagy a távozást. A vezetők egy admin felületen élőben látják, ki hol dolgozik.

**Alapelv:** helyadatot csak érkezéskor és távozáskor kér le, munka közben nem követ. Fotót nem készít.

## 2. Architektúra
| Elem | Technológia | Szerep |
|---|---|---|
| Backend | Google Apps Script (`Code.gs`) | Logika, ellenőrzés, időzített feladatok |
| Adatbázis | Google Táblázat (Jelenlét) | Törzsadatok és napló |
| Takarítói felület | `Index.html` (webapp) | Érkezés, távozás, stopper |
| Admin felület | `Admin.html` (webapp `?admin=1`) | Élő áttekintés, jóváhagyások |
| QR-kód | quickchart.io képlet a táblázatban | Objektumonként egy link: `…/exec?o=OBJx` |
| Fiók | mfg.coffapp@gmail.com | A script és a táblázat tulajdonosa |

Nincs külön szerver és nincs telepítendő app: minden a Google-fiókban fut, ingyenes keretek között.

## 3. Adatszerkezet (táblázat lapjai)
- **Objektumok:** Kód, Objektum neve, Cím, Szélesség, Hosszúság, Körzet (m, alapból 150), QR-link, QR-kód, Terület.
- **Dolgozók:** Kód, Név, Aktív (igen/nem), PIN, Admin PIN, Terület.
- **Eszközök:** eszköz-azonosító, dolgozó kódja és neve, regisztráció ideje, telefon-ujjlenyomat (G oszlop), megjegyzés.
- **Napló:** időpont, dátum, idő, dolgozó, objektum, típus (Érkezés/Távozás), eredmény (Elfogadva/elutasítva), távolság (m), GPS-pontosság, koordináták.
- **Területek:** terület neve és területi vezetője.
- **Területi nézet:** automatikus csoportosítás (vezető, aktív takarítók ábécérendben, inaktívak).
- **Beállítások:** webapp URL, összesítő hónapja, hiányzó távozás küszöbe (óra), figyelmeztetés címzettje.
- **Havi összesítő:** dolgozónkénti és objektumonkénti óraszámok.

## 4. Működés
1. QR beolvasása → megnyílik a webapp az objektum kódjával.
2. Helymeghatározás; a backend kiszámolja a távolságot. Körzeten (150 m) kívül: elutasítva a naplóba.
3. Azonosítás böngészőben tárolt azonosítóval + ujjlenyomattal (képernyőméret, rendszer, magok, időzóna). Első alkalommal PIN.
4. **Egy telefon – egy dolgozó:** új telefont csak admin hagyhat jóvá; más név esetén admin figyelmeztetés.
5. Érkezés után stopper fut; dupla érkezést a kliens és a szerver is tilt.
6. Távozáskor újra GPS-ellenőrzés, kiírja a ledolgozott időt.

## 5. Admin felület
- Belépés admin PIN-nel (a böngésző megjegyzi).
- Számkártyák felül, koppintásra görget.
- Élő stopperek területenként/helyszínenként, lenyitható panelekben.
- Mai lezárt műszakok, elutasított próbálkozások, hiányzó távozás, „Ma még nem jelentkezett be”.
- Függő telefonok jóváhagyása.
- Frissítés 20 másodpercenként.

## 6. Időzített feladatok
- **Hiányzó távozás figyelő** – 30 percenként; ha a küszöbön (alap 9 óra) belül nincs távozás, vagy új érkezés jött, e-mail. Esetenként egyszer.
- **Éjszakai frissítés** – 3:00-kor, összesítő.
- **Szerkesztésfigyelő** – táblázat módosításakor (Területi nézet, összesítő).

## 7. Üzemeltetés
- **Új objektum:** új sor az Objektumok lapon; QR-link és kép automatikus.
- **Új dolgozó:** új sor a Dolgozók lapon (kód, név, PIN, terület).
- **Élesítés:** Apps Script → Telepítés → Bevezetések kezelése → szerkesztés → Új verzió (link és QR nem változik).
- **Óvatosan:** a `beallitas` függvényt ne futtasd kézzel (újraépíti a triggereket).

## 8. Biztonság és korlátok
- A táblázatban PIN-ek (később órabérek) vannak: szűk hozzáférés.
- Mobilinternet és helymeghatározás kell.
- Két azonos típusú telefonnál egyszer újra PIN-t kérhet.
- Webapp nem tud háttérben helyet követni („2 km-es eltávolodás” → natív app kellene).

## 9. Nyitott fejlesztések
- 6 órás automatikus munkaidő-leállítás.
- Területenkénti elszámolási időszakok (pl. Westend: szerda–kedd, kifizetés pénteken) – döntés: helyszín vagy dolgozó területe szerint.
- Kifizetések lap területenkénti óraszámokkal.
- Napi bérköltség objektumonként (órabér oszlop a Dolgozók lapra).
- Területek és Terület oszlopok kitöltése.
- Éles csalási próba a takarítókkal.
