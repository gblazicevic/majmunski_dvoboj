# 🐒 Majmunski dvoboj 🍌

2D igra na poteze za dva igrača na istom računalu. Dva majmuna stoje na krajevima džungle, između njih je planina. Gađate se preko planine ili je razbijete pa gađate kroz nju.

## Pokretanje (VS Code)

1. Instaliraj [Node.js](https://nodejs.org) (bilo koja novija verzija, npm paketi **nisu** potrebni).
2. Otvori mapu `majmunski-dvoboj` u VS Codeu.
3. Otvori terminal (`Ctrl + ö` ili *Terminal → New Terminal*) i upiši:
   ```
   npm start
   ```
4. Otvori **http://localhost:3000** u pregledniku.
5. Za gašenje servera: `Ctrl + C` u terminalu.

> Možeš i samo dvaput kliknuti `public/index.html`. Igra će raditi, ali stanje se tada sprema u preglednik (localStorage) umjesto u `score.json`.

## Prilagodba majmuna

U glavnom izborniku lijevo je prozor za Igrača 1, a desno za Igrača 2. Tamo biraš:
- boje: **krzno** (`fur`), **tamno krzno** (`furDark`: rep, noge, stražnja ruka), **lice i trbuh** (`face`), **bandana** (`band`)
- kapu: **bandana**, **kapa Djeda Mraza** ili **vilenjačka kapa**

Boja bandane vrijedi samo uz bandanu, jer kape imaju svoje boje. Odabir se pamti u pregledniku i sprema u `score.json` (`players[i].look`).

## Zvuk i postavke

- Pozadinska glazba je u `public/audio/background_music_monkeys.wav` i vrti se u krug. Kreće nakon prvog klika ili tipke, jer preglednici ne puštaju zvuk prije toga.
- Gumb **⚙️ Postavke** (dolje, i u izborniku i u igri) ima slidere za **glazbu** i **zvučne efekte** te opciju "Isključi sav zvuk". Gumb 🔊 brzo isključi ili uključi sav zvuk.
- Postavke se pamte u pregledniku i ne brišu se novom rundom.

### Zvukovi oružja

Svako oružje ima tri zvuka: kad se **baci/ispali**, kad **udari u tlo** i kad **pogodi majmuna**. Promašaj izvan mape nema zvuka.

Za bananu su zvukovi već tu. Za ostala oružja samo ubaci datoteke s ovim imenima (u svakoj mapi je i `STAVI_ZVUKOVE_OVDJE.txt` s uputom):

| Oružje | Mapa | Ispaljeno / bačeno | Udari tlo | Pogodi majmuna |
|---|---|---|---|---|
| Banana | `public/audio/banana/` | `banana_thrown.mp3` | `banana_hit_ground.mp3` | `banana_hit_monkey.mp3` |
| Kamen | `public/audio/rock/` | `rock_thrown.mp3` | `rock_hit_ground.mp3` | `rock_hit_monkey.mp3` |
| Praćka | `public/audio/sling/` | `sling_fired.mp3` | `sling_hit_ground.mp3` | `sling_hit_monkey.mp3` |
| Luk i strijela | `public/audio/bow/` | `bow_fired.mp3` | `bow_hit_ground.mp3` | `bow_hit_monkey.mp3` |
| Kremenjača | `public/audio/flint/` | `flint_fired.mp3` | `flint_hit_ground.mp3` | `flint_hit_monkey.mp3` |
| AK-47 | `public/audio/ak/` | `ak_fired.mp3` (svira za svaki metak) | `ak_hit_ground.mp3` | `ak_hit_monkey.mp3` |
| Bazooka | `public/audio/bazooka/` | `bazooka_fired.mp3` | `bazooka_hit_ground.mp3` | `bazooka_hit_monkey.mp3` |

- Ako neke datoteke nema, taj se zvuk jednostavno ne čuje i nema greške.
- Imena, formate (`.mp3`, `.wav`, `.ogg`) i glasnoću pojedinog zvuka mijenjaš u `WEAPON_SOUNDS` na vrhu `public/game.js`, npr. `ground: { file: 'audio/banana/banana_hit_ground.mp3', volume: 1.5 }`.
- Nakon dodavanja datoteka samo osvježi stranicu (`Ctrl + F5`). Server ne treba ponovno pokretati.
- Zvukovi sučelja (kupnja, novi potez, osvojen bod) i dalje su sintetizirani. Možeš ih zamijeniti datotekama u `UI_SOUNDS`.

## Kontrole

| Radnja | Kontrola |
|---|---|
| Ciljanje | Pritisni lijevu tipku miša bilo gdje i **povuci prema meti**. Dulje povlačenje = jači i dalji hitac, smjer = kut (više/niže) |
| Hitac | Pusti tipku miša |
| Poništi ciljanje | Desni klik ili `Esc` |
| Odabir oružja | Tipke `1`–`7` ili klik na traci dolje |
| Trgovina | `B` ili gumb 🛒 |

## Pravila

- Svaki majmun ima **200 HP**. Igrači igraju naizmjence: prvo Igrač 1, zatim Igrač 2.
- **Šteta i novac ovise o mjestu pogotka**: glava najviše, trup manje, noge najmanje.
  - Novac po pogotku: glava +60$, trup +35$, noge +20$, eksplozija u blizini +20$.
- Svaki potez mijenja se **vjetar** (vidi se gore u sredini, a ljuljaju ga i lijane). Lagane stvari (banana) nosi jače, metke gotovo nimalo.
- Svaki pogodak u teren ostavlja krater, pa se planina s vremenom može probiti.
- Kupnja u trgovini ne troši potez.
- **Bodovi:** kad srušiš protivnika, dobivaš bod (npr. 1:0) i igra se nastavlja. Oba majmuna ožive s punim zdravljem, a **mapa ostaje razrušena**, a novac, kupljena oružja i streljivo ostaju. Sljedeći bod počinje onaj tko je izgubio prethodni.
- Gumb **📊 Rezultat** prikazuje rezultat i statistiku.

## Oružja (otključavaju se redom)

| Oružje | Cijena | Streljivo | Glava / trup / noge |
|---|---|---|---|
| Banana | besplatno | ∞ | 12 / 8 / 5 |
| Kamen | 60$ | 6 (+6 za 25$) | 18 / 12 / 7 |
| Praćka | 160$ | 6 (+6 za 50$) | 25 / 16 / 10 |
| Luk i strijela | 300$ | 5 (+5 za 80$) | 34 / 22 / 13 |
| Kremenjača | 480$ | 3 (+3 za 120$) | 45 / 30 / 17 |
| AK-47 | 720$ | 3 rafala po 5 metaka (+3 za 180$) | 14 / 9 / 5 po metku |
| Bazooka | 1100$ | 1 (+1 za 280$) | 70 / 50 / 35 + eksplozija do 35 (ozljeđuje i tebe ako si blizu!) |

Sve brojke nalaze se na vrhu `public/game.js` u nizu `WEAPONS`, pa balans lako mijenjaš.

## Spremanje (`score.json`)

- Dok radi `npm start`, cijelo stanje runde (rezultat `score`, HP, novac, oružja, streljivo, statistika, krateri u terenu, zapis poteza) sprema se u `score.json` nakon svakog poteza i kupnje.
- Ako osvježiš stranicu usred runde, u izborniku se pojavi **"Nastavi spremljenu rundu"**.
- **Nova runda** (u izborniku ili pod 📊 Rezultat) prepisuje `score.json`: rezultat, mapa, novac, oružja i statistika se brišu i sve kreće ispočetka.

## Struktura

```
majmunski-dvoboj/
├── server.js        # mali Node server (statika + /api/state → score.json)
├── package.json
├── score.json       # nastaje sam kod prve runde
└── public/
    ├── audio/       # glazba i zvučni efekti
    ├── index.html
    ├── style.css
    └── game.js      # cijela igra (canvas)
```
