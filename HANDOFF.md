# Hol tartunk (handoff)

_Utoljára frissítve: 2026-11-26_

## Állapot
- Az app élesben fut, 16 objektum (OBJ1–OBJ16), Westend területtel és területi vezetőkkel.
- A chatben készült kód (élő verzió) le van töltve a `src/` mappába, git: `b5f833a`.

## Ami a chatben készült, és már megvan a kódban
- GPS-es érkezés/távozás, egy telefon – egy dolgozó, eszköz-jóváhagyás
- Vezetői felület (`Vezeto.html`) területi jogosultsággal, vezetői link és token
- Műszakrend lap, késés jelölése (5 perc)
- Automatikus leállítás: a műszak végén, vagy műszakrend nélkül 8 óra után (`AUTO_LEALLITAS_ORA = 8`).
  **Döntés (2026-11-26): marad a 8 óra.** (A régi dokumentációban szereplő 6 óra elvetve.)
- „Jelen vagyok” igazolás, ennek hiányában −30 perc (`Jelenlét-ellenőrzés` lap)
- Elszámolás területenként (heti / kétheti / havi), Kifizetések lap órabérrel, bérköltség-szorzó
- Dolgozók saját órái (`sajatOrak`)
- Hiányzó távozás e-mail figyelő, Havi összesítő, Napi jelenlét lap

## Automatikus élesítés
- 2026-11-26 óta: push a main-re (src/ változás) = élesítés. Első sikeres futás: 107-es verzió.

## Nyitott teendők
- [ ] **Elszámolás lap kitöltése** minden területre. Most csak a Westend van kitöltve, a többi alapból havi, 10-i kifizetéssel.
- [ ] **Hungexpo 2-es kapu és 33-as épület címe** javítandó: mindkettőnél „F1 épület” áll.
- [ ] **Területek lap:** csak a Westendnek van vezetője.
- [x] **A már levont 7 × 30 perc visszaadva** (2026-11-26): `JELEN_LEVONAS_KEZDET_MS` – levonás csak az ezutáni érkezésekre. A lapok a 3:00-s frissítéskor (vagy a Beállításokban az „Összesítő frissítése most” pipára) frissülnek.
- [ ] Napi bérköltség objektumonként (eredeti ötlet; az órabér oszlop már megvan)
- [ ] Éles csalási próba a takarítókkal
- [ ] A dokumentáció (`README.md`) frissítése a valós kód alapján

## Amin a chatben utoljára dolgoztunk (a kódból kikövetkeztetve)
**„Jelen vagyok” jelenlét-ellenőrzés** – bevezetve 2026-11-21 11:20-kor (`JELEN_KEZDET_MS`).
- Érkezés után a műszak **utolsó 20 percében** megjelenik a JELEN VAGYOK gomb (GPS-ellenőrzéssel).
  Ha nem nyomja meg, és a műszak a végéig fut (automatikus leállítás), **−30 perc** levonás.
- Az utolsó módosítás: a gomb korábban **véletlen időpontban** nyílt a műszak második felében,
  ezt átírtuk fix „utolsó 20 perc”-re. Maradványok a kódban: a `jelenVeletlen_` függvény és a
  `legkorabb` változó már nincs használva, a `jelenAblak_` doc-kommentje és az `Index.html` 667. sori
  kommentje még a régi működést írja.

### ⚠️ Probléma a jelenlét-ellenőrzéssel (2026-11-26-i adatok)
- 11.21 óta **egyetlen igazolás sem történt** (a `Jelenlét-ellenőrzés` lap még létre sem jött),
  viszont **7 műszakból vontunk le 30 percet** (Napi jelenlét lap).
- Ok valószínűleg: a webapp nem tud értesítést küldeni, a gomb csak akkor látszik, ha a takarító
  pont az utolsó 20 percben megnyitja az appot. Ezt senki nem tudja / nem teszi meg.
- **Döntés (2026-11-26): a vezetői felületen jelenjen meg** (nem e-mail). Megcsinálva: „Jelenlét-igazolás”
  kártya a Vezeto.html-ben (állapotok: most / később / igazolta / lejárt), a `vezetoAdat` `jelen` mezője.
  **Élesítve 2026-11-26: 106-os verzió** (a 105-ös véletlenül a régi kóddal készült, tartalma = 104).
- Nyitott: a már levont 7 × 30 perc visszaírása?
