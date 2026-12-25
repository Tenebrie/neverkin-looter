# entailorment

A co-op ARPG looter for 1-4 players that runs in the browser. You go through rifts around the year 2090, on
two legs or four hooves, and come home with better clothes.

**This is a side project for learning agentic development.** The code is written by an AI agent, Claude
Code, while a human directs: what the game should be, how it should feel, and what isn't good enough yet. It
is not a product and never will be. There are no releases, no support and no promises, and anything may
change or break at any time.

## Running it

It needs [Node.js](https://nodejs.org) 24 or newer, and a browser with WebGPU.

```sh
npm install
npm run dev
```

Then open the address that it prints. The key left of 1 opens a terminal in the game, whose `help` lists
its commands.

Two things are not in this repository, and the game runs without them:

- **Most sounds.** They are bought, and their licence doesn't allow passing them on.
- **The card game at the bar.** It is a project of its own.

## Looking around

- [`CLAUDE.md`](CLAUDE.md): what the agent is told, with every command, the structure of the code and the
  rules it works by.
- [`.claude/agents`](.claude/agents): the helpers it can call, such as one that tries to break new features.
- [`docs/decisions.md`](docs/decisions.md): why things are built the way they are.
- [`docs`](docs): the design of the world, the classes, the items and the interface.
- [`backlog`](backlog): the board of open and finished work.

The simulation in `src/sim` is deterministic and knows nothing about specific content, which lives in
`src/content`. The server has the final say, and clients predict.

## Licence

- **The code and the assets**, such as models and pictures, are under the [WTFPL](LICENSE): do what the fuck
  you want to. They come without any warranty. The pictures of items are generated with image models.
- **The world and its lore** are not. The setting, its places, peoples and history, and its characters
  and their stories are © Tenebrie, all rights reserved, wherever they appear in this repository. Read them, enjoy
  them, and make up your own.
- **The fonts** belong to others: [Grenze](public/fonts/grenzeLicence.txt) and
  [Source Sans 3](public/fonts/sourceSans3Licence.txt) are under the SIL Open Font License.
