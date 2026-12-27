# Dark Frontier: memória és átadás (2026-12-27, Europe/Bucharest)

**Hol tartunk:** mind az öt küldetés kész, két befejezéssel. Minden kész munka kint van a `main` ágon és a rendes címen. Félbehagyott munka nincs.

**Holnap itt kezdd:** próbáld ki telefonon a 2. pont listáját. Ha valami rossz, írd meg az új chatben, mit láttál és melyik küldetésben.

| Mi | Hol |
| --- | --- |
| Repó (nyilvános) | https://github.com/laci141/dark-frontier, ág: `main` |
| Utolsó játékot érintő commit | `4291dcb` |
| Rendes cím | https://dark-frontier.laszlokasa6.workers.dev (minden `main` push után magától frissül) |
| Próbacím | A munkaágak saját címet kapnak a Cloudflare-en: `https://<ág neve kötőjellel>-dark-frontier.laszlokasa6.workers.dev` |
| claude.ai játékoldal | https://claude.ai/artifact/QChmEUN41xJzWyBMzsfWdH (nyilvános, **régi változat**, a 2026-12-24-i telefonos javítások előtti) |
| Képes útmutató a 2. kapuhoz | https://claude.ai/artifact/NSedkZ2AYPFWwyroQosXgH (nyilvános) |

## Így folytasd egy új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/dark-frontier` repót.
2. Írd be ezt, vagy csatold ezt a fájlt:

```text
Olvasd el a CLAUDE.md és a docs/DARK_FRONTIER.md fájlt, aztán folytassuk a Dark Frontier játékot. Előbb nézd meg a git státuszt, és mondd el röviden, mi a következő lépés.
```

---

## 1. Kész munkák

### 2026-12-27 (ma)

Egy másik AI tesztjelentését ellenőriztük pontról pontra, saját próbával.

| Állítás | Eredmény |
| --- | --- |
| Folytatás után 34, majd kattintásra 40 lőszer | Igaz volt, javítva: a panelek és a kép azonnal az új állapotot mutatják |
| A sugárúton mozdulatlanul is észrevesznek | Igaz volt (4 mp után támadtak), javítva: az első lépésig vagy lövésig 9 méteren túlról senki nem vesz észre |
| Rózsaszín vonal a konténeren | Igaz volt, javítva a képben |
| A szünetmenü nem a Resume gombon nyílik | Igaz volt, javítva |
| Nincs megerősítés újraindításnál és kilépésnél | Igaz volt, javítva: kérdez, és megnevezi az ellenőrzőpontot |
| A cél jele üzenetre és gombsúgóra lóg | Igaz volt, javítva. Középen szándékosan halvány, hogy ne takarja a célzást |
| Húzásra lő | Nem hiba: lenyomott bal gomb = lövés. Ha a böngésző nem fogja el az egeret, a játék most kiírja ezt |
| A kamera belemegy a ruhakapszulába | Nem igaz: 72 irányból mérve 1,4 méternél közelebb nem lehet menni. Belül két kesztyű lóg, azt nézte csizmának |
| Lebegő ládák | 2 cm rés és hiányzó árnyék. A javítás a `crate-shade` ágon van, Laci jóváhagyására vár |
| Csak az 1. küldetés játszható | Nem igaz, mind az öt megvan |

Ellenőrzés: új teszt `tests/e2e/restart.cjs` (a régi változaton elbukik), 47 egységteszt, az automata játékos mind az öt küldetést végigvitte.

### 2026-12-26

A 2-5. küldetés rejtvényeit néztük át, elakadhat-e valaki.

| Commit | Mi készült el |
| --- | --- |
| `4291dcb` | 2. küldetés: ha a dekódolás alatt kimentél az átriumból, a főellenség érkezésekor kizáródtál. Most a játék visszatesz |
| `4291dcb` | 3. küldetés: a célpanel kiírja, mit kell a tükrökkel csinálni. A mondat nem ismétlődik minden fordításnál |
| `4291dcb` | 3. küldetés: a későn felvett íj nem viszi el a céljelet a relékről |
| `4291dcb` | Új böngészős teszt: `tests/e2e/puzzles.cjs` |
| `7f793e0` | Átadás frissítve, minden a `main`-en |

Ellenőrzés: a 47 egységteszt és a mentés-teszt jó, az automata játékos a 2. és 3. küldetést végigvitte. Telefonon még nem próbáltuk. A rendes címen az új változat fent van.

### 2026-12-25

| Commit | Mi készült el |
| --- | --- |
| `4b21bae`…`bed52c1` | Két vékony, párhuzamos csík a robotok törzsén: zöld = nem vett észre, kék = észrevett valamit, piros = támad. A robotok eredeti szürkék maradtak |
| `1797349` | Az 1. küldetésben a ruha és a puska megmarad újrakezdéskor. A cél jele nyíl, és nem lóg a panelekre. Szünet után az első kattintás nem lő, ha a böngésző nem engedi elfogni az egeret |
| `cd7fe28` | Ha a betöltés elakad, üzenet és **Try again** gomb jön. A legkisebb telefonon is elfér minden |
| `2d052fd` | Ilya lépésenként elmondja a teendőt a 2. kapunál |
| `d140926` | A 2. kapu három piros karral nyílik, bármilyen sorrendben, E betűvel vagy a kéz gombbal. Tábla a kapun, magyarázó üzenet a tér elején |

### 2026-12-24 este (telefon)

| Commit | Mi készült el |
| --- | --- |
| `29e03ea`, `78a0e8e` | Az `input.cjs` teszt téves hibái javítva. A munkaágak Cloudflare buildje működik |
| `06f9ec5` | Olvasható szöveg, nyugodt célzássegítő, 350 helyett 161 rajzolási parancs, lassabb robotok, kisebb panelek, javított FPS-korlát |
| `99e1459`, `0d6e5a9` | Scanner, pajzs, álcázás és szünet egy sorban jobbra fent, 50%-ban átlátszó. A fegyver csak gombnyomásra lő |
| `96d98e1` | A felolvasó mindig angol nyelvet kér a telefontól |
| `8427542` | Új irány-kar és nyugodtabb fordulás |

**Laci mérése telefonon, Low grafikán:** a javítás előtt 31-38 FPS, utána korlát nélkül **55-60 FPS**.

A korábbi munkák a `CHANGELOG.md`-ben vannak.

## 2. Ami még hátravan

**Csak Laci tudja kipróbálni (igazi telefonon):**
- [ ] A 2. kapu: megvan-e mind a három kar, kinyílik-e.
- [ ] Mozgás és fordulás: jó-e, vagy sokat, keveset fordul (Settings → Touch sensitivity).
- [ ] Hang: angolul beszél-e Ilya.
- [ ] A robotok csíkja: látszik-e messziről, nem túl vékony-e.
- [ ] FPS 60-as korláttal. A korlátozó javítva van, de utána még nem mértük.
- [ ] 10 perc játék után hány FPS marad, melegszik-e a telefon.
- [ ] Nehézség: most kézzel kell lőni, a robotok viszont lassabbak. Jó-e így?
- [ ] A 2-5. küldetés telefonon. Eddig főleg az 1. küldetést néztük.
- [ ] 2. küldetés: a dekódolás alatt menj ki egy oldalszobába. A főellenségnél az átriumban kell lenned.
- [ ] 3. küldetés: a tükröknél kiírja-e a panel, mit kell tenni.
- [ ] Gépen: FPS High és Ultra szinten a 2-5. küldetésben, és a 4. és 5. küldetés nehézsége.
- [ ] A megosztási előnézet képe (például Facebookon vagy Messengerben).

**Laci döntésére vár:**
- [ ] A ládák árnyéka (`crate-shade` ág): mehet-e a `main`-re.
- [ ] A puska mérete: a tesztelő szerint nagy. Nem nyúltunk hozzá.

**Kisebb hibák, még nincsenek javítva** (a kódból látszanak, nem próbáltuk ki; nem akasztják el a játékot):
- [ ] 4. küldetés: ha a liftben meghalsz, a háromkörös jelzőzárat elölről kell megcsinálni (nincs mentés a zár után).
- [ ] 4. küldetés: ha elfelejted a jelzőzár sorrendjét, csak rossz gombbal lehet újra megnézni, és ezt a játék nem mondja el.
- [ ] 3. küldetés: ha a tükrök után, de a relé bekapcsolása előtt meghalsz, a tükröket újra kell forgatni.

**Amit Claude megcsinálhat:**
- [ ] A claude.ai játékoldal frissítése az új változatra. **Csak ha Laci kéri** (lásd 5. pont).
- [x] A 2-5. küldetés rejtvényeinek átnézése (2026-12-26): a 2. küldetésben ki lehetett záródni a főellenség elől, a 3.-ban hiányos volt a tükrök magyarázata. Mindkettő javítva és a `main`-en van. A 4. és 5. küldetésben nem volt elakadás.
- [ ] Firefox, Safari és iPhone: még senki nem próbálta. A felhőben csak Chromium van.
- [ ] Saját domain a workers.dev cím helyett. Nem kötelező.

**Új tartalom nincs eldöntve.** A történet az 5. küldetéssel lezárult.

## 3. Fontos tanulságok

**Hogyan dolgozzunk**
- **Laci panasza szinte mindig valódi hiba volt.** „Túl gyorsak a robotok” = hibás FPS-korlát. „Nem nyílik a kapu” = elakadt küldetés. „Magától lő” = bekapcsolt automata tüzelés. Előbb meg kell keresni az okot, nem csak a tünetet állítani.
- **Kinézetnél előbb nagy kép,** eredeti és új egymás mellett, gépen és telefonon, és csak a jóváhagyás után mehet a `main`-re. A színes festést így, feltöltés előtt vetettük el.
- **Ami nem egyértelmű, azt a játék írja ki.** Ha a játékosnak kérdeznie kell, hogyan nyílik egy kapu, akkor a játék nem magyarázza el jól.
- **Más AI tesztjelentését ellenőrizni kell.** Az egyik olyan fegyvereket írt le, amik nincsenek a játékban, a másik el sem tudta indítani. A valódi hibákat saját próbával kellett kiválogatni.
- **Feltöltés előtt `git fetch`.** Laci közben maga is beolvaszthat a GitHubon, ilyenkor a munkaág törlődik.

**A játékról**
- **Ha a játék ajtót zár, nézd meg, hol lehet a játékos.** A 2. küldetésben ki lehetett rekedni a harcból.
- **Ismétlődhet-e egy mondat?** Ami gombnyomásra szólal meg, az `once` mögé kell.
- **Telefonon a rajzolási parancsok száma lassít,** nem a felbontás.
- **A segítség sose húzzon a játékos ellen.** A célzássegítő magától forgatta a nézetet, ezért ugrált minden.
- **A küldetés ne függjön a sorrendtől.** Azt nézze, mi van a játékosnál, ne azt, hol tart a történet.
- **Az érintés közepe legyen az ujj alatt.** Ha a kar közepe odébb csúszik, a játékos magától elindul.
- **A Low grafikát külön meg kell nézni.** Más anyagokat használ, és telefonon ez megy.

**A mérésről**
- **Böngészős tesztben `jumpTo` előtt `game.prepare(n)` kell,** különben a pálya nem töltődik be, és hamis hibát ad.
- **A 3. küldetésben a botnak sok idő kell** (570-1340 játékmásodperc). A 600 nem mindig elég, 1500-zal futtasd.
- **A mérőt is ellenőrizni kell.** Kétszer is a teszt volt rossz, nem a játék.
- **Az új teszt a régi, hibás változaton bukjon el.** Csak így bizonyít.
- **Egyszerre legfeljebb három böngészős teszt fusson.** Több hamis hibát ad. A nagy képeket kockánként kell rajzoltatni.
- **Egy bot-futás nem bizonyíték,** a halálok száma nagyon szór.
- **Az FPS-t csak igazi eszközön lehet mérni.** A felhőben nincs videokártya és hang.

## 4. Hibák, amiket megoldottunk

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| FPS-korláttal 30-40 FPS, és 1,5-2-szer gyorsabb játék | Egy lassú kocka után az óra végleg lemaradt | `core/pace.ts`: mindig a valódi eltelt idő számít |
| Az 1. kapu nem nyílt | A puskát a Scanner előtt felvéve a játék örökre a puskára várt | A gomb akkor él, ha megvan a ruha és a puska |
| A 2. kapunál el lehetett akadni | Kötött sorrend, gyenge magyarázat | Három kar, bármilyen sorrendben, három helyen leírva |
| Célzás ugrál telefonon | A segítség ujj nélkül is forgatta a nézetet, és váltogatott a gépek között | Csak fordulás vagy lövés közben segít, és egy gépnél marad |
| Magától lőtt | Az automata tüzelés alapból be volt kapcsolva | Alapból ki, új néven mentve (`selfFire`) |
| Elveszett a gyors koppintás | A tűz gombot kockánként egyszer nézte | `input.fire()` 0,2 mp-ig megjegyzi |
| Mozdulatlan ujjal elindult | A kar közepe a kijelző szélén odébb csúszott | A közép mindig az ujj alatt van |
| Lassú telefon | Sok kis térképdarab, elmosott panelek | Nagyobb darabok, telefonon játék közben nincs elmosás |
| Az őrt alig lehetett lelőni | A segítség a pajzsra húzott | A fejére segít |
| A telefon nem angolul olvasott | Nem volt megadva a nyelv | `core/voice.ts` nyelvet is kér |
| Újrakezdéskor elveszett a ruha | Nem volt elmentve | Mentés a ruha és a puska után is |
| A cél jele a paneleken volt | Nem volt tiltott terület | Nyíl a szabad részen |
| Örökre „Loading” | A megszakadt letöltést senki nem jelezte | Üzenet és Try again gomb |
| A munkaág Cloudflare buildje elbukott | Hiányzott a `previews` blokk a `wrangler.jsonc`-ből | Benne van, ne töröld ki |

## 5. A claude.ai játékoldal frissítése (Claude-nak)

- Csak akkor, ha Laci kéri. Slug: `bbe47dd3-9ccd-4245-b9aa-2f72062ff0fc`, cím: `Project: Dark Frontier`, élő verzió 2026-12-25-én: `1798124676-54ac`.
- Build: `PLAIN_URLS=1 npx vite build --outDir <mappa>`.
- `get_artifact` adja a `base_version` értékét. Ha nem a fenti verzió él, előbb nézd meg, mi változott.
- `publish_files`: `mode: "patch"`, `shared_live: "public"`, `artifact_title: "Project: Dark Frontier"`. Most az `index.html` is változott, tehát az is kell az `assets/game.js` és az `assets/index.css` mellé.
- Utána írd be ide az új verziót.
- A képes útmutató slugja: `ada4b2db-8509-465c-ba56-00a7535c132e`. Ha a 2. kapu változik, azt is frissíteni kell.

## 6. A nap végi állapot (2026-12-27)

- 47 egységteszt jó, az automata játékos mind az öt küldetést végigvitte.
- A claude.ai játékoldal nem frissült, a 2026-12-24 utáni javítások nincsenek benne.
- Az üvegpanelek megvannak.
