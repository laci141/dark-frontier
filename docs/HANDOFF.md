# Dark Frontier: átadás (2026-12-24, Europe/Bucharest)

**Hol tartunk:** mind az öt küldetés kész, két befejezéssel. A mai javítások fent vannak a GitHubon és mindkét címen. Félbehagyott munka nincs.

| Mi | Hol |
| --- | --- |
| Repó (nyilvános) | https://github.com/laci141/dark-frontier, ág: `main` |
| Utolsó játékot érintő commit | `0736136` |
| Saját cím | https://dark-frontier.laszlokasa6.workers.dev (minden `main` push után magától frissül) |
| claude.ai oldal | https://claude.ai/artifact/QChmEUN41xJzWyBMzsfWdH (nyilvános, külön kell frissíteni) |

## Így folytasd egy új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/dark-frontier` repót.
2. Írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Dark Frontier játékot. Előbb nézd meg a git státuszt, és mondd el röviden, mi a következő lépés.
```

---

## 1. Kész munkák (2026-12-24)

| Commit | Mi készült el |
| --- | --- |
| `f111df8` | A képek forrása mindenhol: Google Gemini, OpenAI és Muse |
| `f251931` | Mentési pont mind az öt főellenség után. A 4. küldetésben a legyőzött gépek halál után nem jönnek vissza a rudaknál |
| `c7bbe14` | A beszéd felirata a képernyő aljára került, rövid részekben jön, és kikapcsolható (szünet menü és Settings) |
| `af5f8c0` | 11 képpontos felirat játék közben, gépen és telefonon |
| `d6c83e2` | Kisebb Armour/Energy panel (gépen 35, telefonon 25%), nagyobb hely a Scanner, Shield és Camouflage között |
| `5994cf0` | A panel szövege nagyobb, vastagabb, sötétebb háttéren |
| `ff248f3` | 1. küldetés: piros gomb, amire lőni kell, lesüllyedő lézerfal, kerítés a házakig |
| `cacdcf7`, `0736136` | Neon SHOOT/OPEN felirat az oszlopon belül, 53 cm-es gomb |

**Mért adat a rudaknál (24-24 bot-futás):** a halálok átlaga 1,8-ról 1,0-ra csökkent, az átlagos idő 275-ről 198 mp-re.

A 2026-12-23-i munka (az öt küldetés, grafika, képek, Cloudflare) a `CHANGELOG.md`-ben van.

## 2. Ami még hátravan

**Csak te tudod ellenőrizni:**
- [ ] Igazi telefon: eléred-e a Scanner gombot, olvasható-e a 11-es felirat, látszik-e a páncél csíkja, könnyű-e eltalálni a piros gombot.
- [ ] FPS Low, High és Ultra grafikán a 2–5. küldetésben (Settings → Show FPS). A mért 120 FPS még a játék elejéről való.
- [ ] Hangok: a felhőben nem lehet hangot hallani.
- [ ] Nehézség: könnyebb lett-e a 4. küldetésben a rudak keresése, és milyen az 5. végső harca.
- [ ] A claude.ai oldalon indítsd el egyszer a játékot. Ott csak a feltöltött fájlok méretét ellenőriztük.
- [ ] A megosztási előnézet képe (például Facebookon vagy Messengerben).

**Telefon (2026-12-24):** Laci mérése a javítás előtt: Ultra 14-16, High 20, Medium 25-29, Low 31-38 FPS, a szöveg olvashatatlan, a célzás ugrál. A javítás után korlát nélkül 55-60 FPS (Laci mérése). FPS-korláttal 30-35 volt, mert a korlátozó hibás volt, és a játékot is gyorsította: javítva, újra kell mérni.

**Amit Claude megcsinálhat:**
- [x] A munkaág Cloudflare buildje javítva (2026-12-24): a `wrangler.jsonc` fájlból hiányzott a `previews` blokk. Ne töröld ki.
- [x] Az `input.cjs` két téves hibája javítva (2026-12-24): mostantól minden FAIL igazi hibát jelent.
- [ ] Az átvezető filmekben a felirat még a nagyobb betűs. Csak akkor kell hozzányúlni, ha zavar.
- [ ] Saját domain a workers.dev cím helyett. Nem kötelező.

**Új tartalom nincs eldöntve.** A történet az 5. küldetéssel lezárult.

## 3. Fontos tanulságok

**Mai:**
- **Kinézetnél előbb kép, aztán feltöltés.** Eredeti és javított egymás mellett, gépen és telefonon, több méretben. Így gyorsan lehet választani.
- **A méretnél kérdezni kell, ha kétértelmű.** A „80%” egyszer kisebbet jelentett Claude-nak, pedig nagyobb hely kellett.
- **A képernyő közepe legyen üres.** Oda célzol. A feliratot minden ablakméretben mérni kell, mert 1240 képpont alatt máshogy állt, mint nagy ablakban.
- **Ha valami átjárhatónak látszik, az is hiba.** A kerítés szélén láthatatlan fal állt, de a szem lyukat látott.
- **Az erős fény kifehéríti a színt.** A piros gomb 2,6-os fénnyel barack színű volt, 0,9-essel piros.
- **Ami egy helyen hiányzik, azt nézd meg mindenhol.** A mentési pont nem csak Horizonnál hiányzott, hanem mind az öt küldetésben.
- **Egyszerre sok teszt hamis hibát ad.** A „recharge” egyszer elbukott a túlterhelt gépen, egyedül futtatva kétszer is jó volt.

**Régebbi, de még érvényes:**
- **A Low grafikát külön meg kell nézni.** Más anyagokat használ, és telefonon ez megy.
- **Mérni kell, nem tippelni.** Egy bot-futás nem bizonyíték, a halálok száma nagyon szór.
- **Nézd is meg, ne csak teszteld.** Sok hibát csak a kép mutat meg.
- **Próbáld ki az újratöltést mentésből is**, ne csak az új játékot.
- **Két beszélgetés ne dolgozzon egyszerre egy repóban.** Kezdés és feltöltés előtt `git fetch`.
- **A High ne egyen sok áramot.** Mért adat: High 70 °C, 140–160 W; Low 45 °C, 50–60 W. Ezért a tükröződés csak Ultrán van.
- **A jó képprompt:** tiszta magenta háttér (#FF00FF), a négy nézet távol egymástól, nincs perspektíva, árnyék és felirat. Ha a nézetek nem egyeznek, az elöl- és oldalnézetből kell építeni.

## 4. Hibák, amiket már megoldottunk

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| A főellenség után kilépve újra kellett harcolni | Nem volt mentés a harc és a küldetés vége között | Új mentési pont mind az öt küldetésben |
| A rudaknál minden halál után újraéledt mindenki | A gépek listája mindig elölről indult | Minden gépnek száma van, a legyőzötteket a mentés is tárolja |
| A felirat eltakarta a célkeresztet | 1240 képpontnál keskenyebb ablakban és telefonon középre csúszott | Alulra került, és `core/pages.ts` rövid részekre vágja |
| A panel szövege nem látszott világos padlón | Vékony, kicsi betű halvány háttéren | Nagyobb, vastagabb betű, árnyék, sötétebb gombok |
| A kerítés mellett átjárhatónak tűnt az út | A rács a ház előtt véget ért | Rács és korlát a házak faláig |
| A piros gomb baracknak látszott | Túl erős saját fény | Gyengébb fény, tiszta piros |
| A SHOOT felirat kilógott az oszlopról | 170 cm széles volt a 90 cm-es oszlopon | 84 cm széles neon |
| A próbaszerver nem indult el | A Vite projektenként egyet enged | A régi leállítása; a régi buildet sima fájlszerver adja |
| 5. küldetésbeli mentéssel nem indult a játék | A betöltő 4-nél megállt | `MISSION_COUNT` mindenhol |
| Low-on alig világított a lámpa | Az árnyék nélküli mód a lámpát is tompította | A föld alatt nincs tompítás (`look.ts`) |
| A claude.ai oldal nem töltött be képet | Ott nem lehet `?v=` a címben | `PLAIN_URLS=1` build |

## 5. A claude.ai oldal frissítése (Claude-nak)

- Csak akkor, ha Laci kéri. Slug: `bbe47dd3-9ccd-4245-b9aa-2f72062ff0fc`, cím: `Project: Dark Frontier`, élő verzió 2026-12-24-én: `1798124676-54ac`.
- Build: `PLAIN_URLS=1 npx vite build --outDir <mappa>`.
- `get_artifact` adja a `base_version` értékét. Ha nem a fenti verzió él, előbb nézd meg, mi változott.
- `publish_files`: `mode: "patch"`, `shared_live: "public"`, `artifact_title: "Project: Dark Frontier"`. Csak a megváltozott fájlok kellenek, általában az `assets/game.js` és az `assets/index.css`.
- Utána írd be ide az új verziót.

## 6. A nap végi állapot

- 46 egységteszt jó. A bot ma mind az öt küldetést végigvitte.
- Mai új tesztek: `saves.cjs` (mentések), `lines.cjs` (a felirat helye), `gate.cjs` (az 1. küldetés kapuja).
- Az eredeti képek a `tools/source/` mappában vannak. A képpromptok nincsenek a repóban.
