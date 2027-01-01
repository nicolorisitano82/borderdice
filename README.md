# Borderdice

**World conquest with dice, on a new map every game.** 2 to 6 players, people and computers together, on one screen or online. No account, no game server.

🇮🇹 [Versione italiana più sotto](#italiano)

**▶ Play:** https://nicolorisitano82.github.io/borderdice/play/
**Website:** https://nicolorisitano82.github.io/borderdice/

![A game in progress](website/board.jpg)

## Features

- **A map for every game**, generated in your browser: from 18 to 90 territories, in continents joined by borders and sea routes.
- **Real maps**: Europe, Asia, Africa, North America, South America and Oceania, drawn from [Natural Earth](https://www.naturalearthdata.com/) (public domain) and simplified for play (`?seed=@europe`).
- **Map seeds**: any text up to 12 characters, such as `20270101`. The same seed and the same size always give the same map. Share it as a link (`?seed=20270101&size=42`).
- **Classic rules**: reinforcements, continent bonuses, up to three dice each, territory cards and sets, secret missions or total conquest. With two players a neutral army joins in. Nobody can be eliminated before the end of the fourth round.
- **Games of a set length** (8 to 20 rounds, or 15 to 120 minutes): at the end, points decide. Either the round is completed, or the game goes on until a low roll of two dice closes it, as in tournaments.
- **Optional rules**, in any mix: capture the capitals instead of secret missions, fog of war, impassable lands, production centres. The [complete rules](https://nicolorisitano82.github.io/borderdice/rules/) are online.
- **Animated map**: reinforcements drop in, soldiers charge across the border, losses fly off, armies march. It can be turned off in the menu, and respects the system's reduced motion setting.
- **Computer players**: 5 levels and 3 styles.
- **Online, peer to peer**: [Trystero](https://github.com/dmotz/trystero) finds the players through public Nostr relays, then the game goes directly between the browsers over encrypted WebRTC. Public rooms with search and filters, or private ones with a code.
- **Chat and reactions, spectators, turn clock, rematch, turn-by-turn replay.** A player who drops out is played by the computer until they are back.
- **Nicknames** of 2 to 24 characters, kept only on your device.
- **Installable** (PWA) and playable offline against the computer. English, with an Italian translation; keyboard play, high contrast.

The player who opens a room is the host: their page rolls the dice and sends each player only what they may see. The host could therefore cheat by changing the code: play with people you trust.

## Development

```
npm install
npm start      # http://localhost:4173
npm test
npm run preview # the whole site, presentation page included
npm run build  # static site in docs/, for GitHub Pages
```

| Path | |
|---|---|
| `scripts/atlas.mjs`, `scripts/build-worlds.mjs` | the real maps: their territories, and the script that draws them into `public/worlds.js` |
| `public/map.js` | map generator (same seed and size, same map on every device) |
| `public/engine.js` | rules |
| `public/ai.js` | computer player |
| `public/table.js` | runs a game: computer moves, turn clock |
| `public/net.js`, `public/lobby.js`, `public/chat.js` | rooms, list of public rooms, chat |
| `website/` | presentation page |
| `public/board.js` | 3D map, with Three.js |
| `public/main.js`, `public/text.js`, `public/i18n.js`, `public/nick.js` | page, texts and rules, translations, nicknames |

`docs/` is generated: edit `public/` or `website/` and run `npm run build`.

Borderdice is an independent project, not affiliated with the publishers of any board game.

## License

[MIT](LICENSE). The libraries in `docs/play/vendor/` (three.js, Trystero, noble-secp256k1) are MIT too and keep their own licence files.

---

<a id="italiano"></a>

# Borderdice (italiano)

**Conquista del mondo coi dadi, su una mappa nuova a ogni partita.** Da 2 a 6 giocatori, persone e computer insieme, sullo stesso schermo o in rete. Senza account e senza server di gioco.

**▶ Gioca:** https://nicolorisitano82.github.io/borderdice/play/?lang=it

- **Mappa generata a ogni partita**, da 18 a 90 territori.
- **Seme della mappa**: un testo qualsiasi fino a 12 caratteri, per esempio `20270101`. Stesso seme e stessa vastità, stessa mappa. Si condivide con un link.
- **Regole classiche**: rinforzi, continenti, fino a tre dadi a testa, carte e tris, obiettivi segreti o conquista totale. Nessuno può essere eliminato prima della fine del quarto giro.
- **Partite a tempo** (da 15 a 120 minuti): allo scadere contano i punti. Si finisce il giro, oppure si continua finché due dadi bassi chiudono la partita, come nei tornei.
- **Regole facoltative**, anche insieme: conquista delle capitali al posto degli obiettivi, nebbia di guerra, zone impraticabili, centri di produzione.
- **In rete** tra browser, con stanze pubbliche o private, chat, spettatori, tempo per turno, rivincita e replay.
- **Nickname** da 2 a 24 caratteri, salvato solo sul dispositivo.
- **Installabile** e giocabile anche offline contro il computer. In inglese, con traduzione italiana.

Chi apre la stanza ospita la partita: la sua pagina lancia i dadi. Modificando il codice potrebbe barare, quindi gioca con persone di cui ti fidi.

Licenza [MIT](LICENSE). Progetto indipendente, non affiliato agli editori di alcun gioco da tavolo.
