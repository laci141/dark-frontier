# Dark Frontier: átadás (2026-12-23, Europe/Bucharest)

**Hol tartunk:** mind az öt küldetés kész, két befejezéssel. Fent van a GitHubon és mindkét címen. Félbehagyott munka nincs.

| Mi | Hol |
| --- | --- |
| Repó (nyilvános) | https://github.com/laci141/dark-frontier, ág: `main` |
| Utolsó játékot érintő változás | 2026-12-24, lásd `CHANGELOG.md` |
| Saját cím | https://dark-frontier.laszlokasa6.workers.dev (minden push után magától frissül) |
| claude.ai oldal | https://claude.ai/artifact/QChmEUN41xJzWyBMzsfWdH (nyilvános, külön kell frissíteni) |

## Így folytasd egy új chatben

1. Nyiss új Claude Code chatet, és válaszd ki a `laci141/dark-frontier` repót.
2. Írd be ezt:

```text
Olvasd el a CLAUDE.md és a docs/HANDOFF.md fájlt, aztán folytassuk a Dark Frontier játékot. Előbb nézd meg a git státuszt, és mondd el röviden, mi a következő lépés.
```

---

## 1. Kész munkák (2026-12-23)

| Commit | Mi készült el |
| --- | --- |
| `c16cb7e` | A játék alapja és három küldetés: First Contact, Lost Signal, Green Shadow. Ultra grafika |
| `d8c3289` | Licenc: a kód MIT, a képek és modellek jogai fenntartva |
| `143dae8`, `271e4dc` | Cloudflare Workers, nyilvános cím, link a README-ben |
| `0878f11` | Gyorsabb betöltés (csak az aktuális küldetés képei), menü nyilakkal |
| `373ace5` | 4. küldetés, Dark Facility: metró, lámpa, teherlift, reaktor, Custodian |
| `f7a65fc` | Saját képek és gépek a 4. küldetésbe, a lámpa Low-on is világít |
| `76a8a35` | 5. küldetés, Last Horizon: turbinacsarnok, áramkör, tetők a felhők fölött, Horizon, két befejezés |
| `9f0203a` | Saját képek az 5. küldetésbe; teherautó, targonca és konténer az Ashfallból |
| `a9cae2b` | Címkép betöltéskor és megosztáskor, roncsok, ládák, korlátok, üvegtornyok, hazatérők |

## 2. Ami még hátravan

**Csak te tudod ellenőrizni:**
- [ ] FPS Low, High és Ultra grafikán a 2–5. küldetésben (Settings → Show FPS). A mért 120 FPS még a játék elejéről való.
- [ ] Igazi telefon: irányítás, méretek, sebesség. Eddig csak telefonméretű ablakban néztem.
- [ ] Hangok: itt nem lehet hangot hallani.
- [ ] Nehézség: mi volt túl nehéz vagy túl könnyű, főleg a 4. küldetés és az 5. végső harca.
- [ ] A megosztási előnézet képe (például Facebookon vagy Messengerben).

**Amit Claude megcsinálhat:**
- [x] A 4. küldetésben könnyebb a vezérlőrudak keresése (2026-12-24): a legyőzött gépek halál után nem jönnek vissza, és a Nest rúdjánál 5 helyett 3 Mite ébred. 24-24 bot-futás alapján itt átlagosan 1,8 helyett 1,0 a halálok száma.
- [x] A Credits menü, a `README.md` és az `ASSETS-LICENSE.md` már mindhárom képkészítőt írja: Google Gemini, OpenAI és Muse (2026-12-24).
- [x] Mind az öt küldetésben van mentési pont a főellenség után (2026-12-24). A Missions menüben is választható.
- [x] A feliratok lejjebb vannak, kisebbek és kikapcsolhatók (2026-12-24).
- [x] A claude.ai oldalon is fent van a felirat javítása (2026-12-24).
- [x] A 11 képpontos felirat mindkét címen fent van (2026-12-24).
- [x] A panel gépen 35, telefonon 25%-kal kisebb (`--suit` a `style.css`-ben). A Scanner, Shield és Camouflage közt gépen kb. 6 mm, telefonon 15 képpont a hely (`touch.ts`).
- [x] A panel nagyobb, vastagabb feliratai mindkét címen fent vannak (2026-12-24).
- [x] 1. küldetés: piros gomb, amire lőni kell, és kerítés háztól házig (2026-12-24).
- [ ] Ez az 1. küldetéses javítás a claude.ai oldalon még nincs fent.
- [ ] Az `input.cjs` két téves hibát jelez („mouse turns”, „fire stops, stick stays”). A tesztet kellene javítani, nem a játékot.
- [ ] Saját domain a workers.dev cím helyett. Nem kötelező.

**Új tartalom nincs eldöntve.** A történet az 5. küldetéssel lezárult.

## 3. Fontos tanulságok

- **A Low grafikát külön meg kell nézni.** Más anyagokat használ, és telefonon ez megy. A lámpa hibája csak ott látszott.
- **Mérni kell, nem tippelni.** A lámpánál a mérés mutatta meg a bajt: High-on 31-ről 165-re világosított, Low-on csak 33-ról 44-re.
- **Egy bot-futás nem bizonyíték.** Ugyanaz a változat 1 és 11 halál között szórt. Előbb össze kell mérni a régi változattal, többször.
- **Nézd is meg, ne csak teszteld.** A föld alá csúszott tornyokat, a csorba kristályt és a kiégett embereket csak a kép mutatta meg.
- **A darabszám egy helyen legyen.** Az 5. küldetésnél több helyen is be volt írva a 4-es szám.
- **Minden új küldetésnél próbáld ki az újratöltést mentésből is**, ne csak az új játékot.
- **A képprompt akkor jó, ha** a háttér tiszta magenta (#FF00FF), a négy nézet távol van egymástól, nincs perspektíva, árnyék és felirat.
- **A Gemini és az OpenAI nézetei nem mindig egyeznek.** Ilyenkor az elöl- és oldalnézetből kell építeni, a rossz nézetet ki kell hagyni.
- **Két beszélgetés ne dolgozzon egyszerre egy repóban.** Kezdés előtt `git fetch`, feltöltés előtt még egyszer.
- **A High ne egyen sok áramot.** Mért adat a gépedről: High 70 °C, 140–160 W; Low 45 °C, 50–60 W. Ezért a tükröződés csak Ultrán van.

## 4. Hibák, amiket már megoldottunk

| Hiba | Ok | Megoldás |
| --- | --- | --- |
| 5. küldetésbeli mentéssel nem indult a játék | A betöltő 4-nél megállt | `MISSION_COUNT` mindenhol |
| Low-on alig világított a lámpa | Az árnyék nélküli mód a lámpát is tompította | A föld alatt nincs tompítás (`look.ts`) |
| A tornyok a felhők alatt lógtak | A `row` felülről számol, nem alulról | Jó sorszám a `look.ts`-ben |
| A páncélajtó hátulról fordítva állt | Hátul ugyanaz a képfél látszott | Hátul a másik fél jön (`level.ts`) |
| Csorba kristályoszlop | A kép lyukai átvágták a sarkokat | A `flat` mód betömi a lyukakat (`build_models.py`) |
| Nem jelent meg a címkép | A CSS a képet rossz mappából kérte | Rendes `<img>` a betöltőképernyőn |
| Üres felirattábla maradt a képen | Egy CSS-szabály felülírta az elrejtést | `#subtitle:empty` kap elsőbbséget |
| A Cloudflare nem a várt oldalt mutatta | Workers lett Pages helyett | `wrangler.jsonc`, `workers_dev: true` |
| A claude.ai oldal nem töltött be képet | Ott nem lehet `?v=` a címben | `PLAIN_URLS=1` build |
| A végső ellenfél 33 másodperc alatt elesett | Kevés élete volt | 1500 helyett 3400; a botnak így 1–2,5 perc |

## 5. A claude.ai oldal frissítése (Claude-nak)

- Slug: `bbe47dd3-9ccd-4245-b9aa-2f72062ff0fc`, cím: `Project: Dark Frontier`, élő verzió 2026-12-24-én: `1798113790-df55`.
- Build: `PLAIN_URLS=1 npx vite build --outDir <mappa>`.
- Előbb `get_artifact`, mert a `base_version` mindig az élő verzió legyen. Utána `publish_files`, `shared_live: "public"`, `artifact_title: "Project: Dark Frontier"`. Az `index.html`, `assets/game.js`, `assets/index.css` és a megváltozott képek kellenek.

## 6. A nap végi állapot

- 41 egységteszt jó. A bot mind az öt küldetést végigvitte. A GitHub és a Cloudflare build sikeres.
- Első betöltés 20 Mbit/s mellett: High 11,4 MB és kb. 6 mp, Low 7,7 MB és kb. 5 mp.
- Az eredeti képek a `tools/source/` mappában vannak. A képpromptok nincsenek a repóban, csak a chatben.
