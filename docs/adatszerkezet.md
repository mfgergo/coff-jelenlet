# Coff Jelenlét – a táblázat mostani szerkezete

Forrás: „Coff Jelenlét” Google Táblázat, beolvasva 2026-11-26.
(ID: `1y8QAXBd5XY41EP1u-Mydtef6_9u2UpUZBbb4Olx-9mE`)

Személyes adatokat (neveket, PIN-eket, órabéreket) szándékosan nem tartalmaz, csak az oszlopokat.

Webapp: `https://script.google.com/macros/s/AKfycbx0wl-Op-VhurINlK5Eb8qJJ9a0DXoZ2GRDntn1ylByaNLTE7YohqgMV4mtwD1mqho/exec`
Admin: ugyanez `?admin=1` (belépés névvel + admin PIN-nel)

## Lapok és oszlopok

| Lap | Oszlopok |
|---|---|
| **Napi jelenlét** | Dátum, Nap, Dolgozó, Objektum, Kezdés, Befejezés, Ledolgozott idő (ó:p), Ledolgozott idő (óra), Megjegyzés |
| **Kifizetések** | Időszak (Előző/…), Terület, Dátumok, Kifizetés, Dolgozó, Óra (ó:p), Óra, Órabér (Ft), Fizetendő (Ft), Megjegyzés |
| **Műszakrend** | Objektum (név eleje vagy kód), Napok (H-P, H-V, Szo-V, H,Sze,P), Kezdés, Vége, Dolgozó (vesszővel; üres = mindenki) |
| **Elszámolás** | Terület, Ciklus (heti / kétheti / havi), Időszak első napja, Kifizetés napja, Kétheti: egy időszak kezdő dátuma, Megjegyzés |
| **Területi nézet** | automatikusan generált |
| **Területek** | Terület, Területi vezető (név pontosan, mint a Dolgozók lapon) |
| **Dolgozók** | Kód, Név, Aktív (igen/nem), PIN (4 jegy), Admin PIN (6 jegy), Terület, Órabér (Ft), Jogosultság (teljes / területi), Jogviszony (B = bejelentett, E = EFO) |
| **Objektumok** | Kód, Objektum neve, Cím, Szélesség, Hosszúság, Körzet (m), QR-link, QR-kód, Terület |
| **Havi összesítő** | Hónap, Dolgozó kódja, Dolgozó, Műszakok száma, Összes idő (ó:p), Összes idő (óra), Ellenőrizendő tételek |
| **Műszakok** | Dolgozó kódja, Dolgozó, Objektum, Érkezés, Távozás, Időtartam (ó:p), Időtartam (óra), Jelzés |
| **Eszközök** | Eszköz-azonosító, Dolgozó kódja, Dolgozó neve, Regisztrálva, Állapot, Megjegyzés, Ujjlenyomat |
| **Bejelentkezések** (napló) | Időpont, Dátum, Idő, Dolgozó kódja, Dolgozó neve, Objektum kódja, Objektum, Típus, Eredmény, Távolság (m), GPS-pontosság (m), Szélesség, Hosszúság |
| **Beállítások** | lásd lent |

## Beállítások
- Webapp URL
- Összesítő hónapja (ÉÉÉÉ-HH, üresen: aktuális)
- Összesítő frissítése most (pipa)
- Hiányzó távozás: figyelmeztetés ennyi óra után → **9**
- Figyelmeztetés címzettje
- Admin felület linkje
- Bérköltség szorzó (pl. 1,13; üresen 1)

## Objektumok (16 db, OBJ1–OBJ16)
Bartók 41 · Gerinc utca 128. · Nagykovácsi, Rozmaring u. 40. · Temesvári út 9./B · Szent Flórián utca 18. ·
Westend (Sóház oldal, P1; körzet 200 m) · Csuka utca 6. · Nyíregyháza, Rózsa utca 44. · Bocskai út 47-49. ·
Teleki – Bikszádi utca 61-63. · Kelenvölgyi – Kecskeméti József utca 14. · Keveháza – Keveháza utca 2. ·
Hungexpo F1 épület · Hungexpo 2-es kapu · Hungexpo 33-as épület · Mitsubishi

## Ami a dokumentációhoz képest új (már megvalósult)
- **Napi jelenlét** lap, „Még dolgozik” és „Nem igazolta a jelenlétét (−30 perc)” megjegyzésekkel
- **Kifizetések** lap területenként, órabérrel és fizetendő összeggel
- **Műszakrend** (beosztás objektumonként, napokra, opcionálisan dolgozóra)
- **Elszámolás** területenként (pl. Westend: heti, szerdától keddig, kifizetés pénteken; a többi alapból havi, 1-jétől, kifizetés 10-én)
- **Dolgozók:** Órabér, Jogosultság (teljes/területi), Jogviszony (B/E)
- **Bérköltség szorzó** a Beállításokban

## Észrevételek
- Az Elszámolás lapon a Westenden kívül minden terület kitöltetlen („Töltsd ki!”).
- A Hungexpo 2-es kapu és a 33-as épület címe is „F1 épület”: valószínűleg másolási hiba.
- Az Objektumok lapon a QR-kód oszlop értéke üres. Lehet, hogy csak képletként/képként van ott, és az API nem adja vissza.
