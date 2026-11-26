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
  A dokumentációban 6 óra szerepelt nyitott pontként, a kódban 8.
- „Jelen vagyok” igazolás, ennek hiányában −30 perc (`Jelenlét-ellenőrzés` lap)
- Elszámolás területenként (heti / kétheti / havi), Kifizetések lap órabérrel, bérköltség-szorzó
- Dolgozók saját órái (`sajatOrak`)
- Hiányzó távozás e-mail figyelő, Havi összesítő, Napi jelenlét lap

## Nyitott teendők
- [ ] **Elszámolás lap kitöltése** minden területre. Most csak a Westend van kitöltve, a többi alapból havi, 10-i kifizetéssel.
- [ ] **Hungexpo 2-es kapu és 33-as épület címe** javítandó: mindkettőnél „F1 épület” áll.
- [ ] **Területek lap:** csak a Westendnek van vezetője.
- [ ] Napi bérköltség objektumonként (eredeti ötlet; az órabér oszlop már megvan)
- [ ] Éles csalási próba a takarítókkal
- [ ] Döntés: 8 vagy 6 óra legyen az automatikus leállítás műszakrend nélkül?
- [ ] A dokumentáció (`README.md`) frissítése a valós kód alapján

## Amin a chatben utoljára dolgoztunk
_(Ide írd be, ha emlékszel, vagy másold be a chat utolsó üzeneteit, és Claude kiegészíti.)_
