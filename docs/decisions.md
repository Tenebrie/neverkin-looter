# Decisions

Current decisions only. Replace an entry when it changes; git keeps the history.

- **TypeScript, Rsbuild, Three.js (WebGPU renderer).** Text-based and easy for agents to run and
  check. Rsbuild bundles in development, so several client tabs don't flood the browser's
  connection limit; Vite is only present as a Vitest dependency. TypeScript stays on 6.0 until
  `typescript-eslint` supports 7.
- **3D rendering, 2D gameplay.** Fixed angled camera, stylised shapes, emphasis on lighting.
- **Co-op for 1-4, with one player hosting.** The host runs the authoritative server as its own
  process; solo play is the same server with one client.
- **Clients predict their own player.** The server advances a player once per input received, not
  per tick, so no lag, gap or overload ever loses a skill. Whatever decides whether a skill can be
  used must therefore be something the client can predict, never an answer it waits for.
- **A player never gets more ticks than have passed on the server.** Late ones are made up for, up to
  5 seconds. Inputs there is no time for, after a longer outage or from a client that runs too fast,
  are dropped. If they waited, everything after them would be late for good.
- **A client that hears nothing for 2 seconds stands still** until the server answers, because most of
  what it did would be lost.
- **An overloaded server catches up tick by tick,** each with the player's next input. Beyond a
  second it skips ticks, because it would never catch up.
- **Each thing that our skills do is shown once.** `foresight.ts` remembers what the client has shown, and
  crosses it off as the server confirms it. What it missed is shown late, rather than never.
- **Everything else is shown slightly in the past,** by a delay that adapts to the connection. `Session.frame` gives
  the whole world of one moment, and drawing and sound go by nothing else. `Session.world` is the latest that is
  known, for acting. Something drawn from there happens before its cause: loot once fell out of living monsters.
- **Players decide what they hit.** Each input says which tick was on screen, and the server checks
  the hit against where monsters were then.
- **Players judge whether attacks touched them.** When a client shows an attack landing, it reports
  where its player was, and that position decides. No answer within half a second lets the server
  decide. The server still owns health and death.
- **A trust budget settles disagreements.** Claiming another position than the server has, or
  suddenly seeing the world over a second late, uses up trust, which comes back over time. Without
  enough of it, the server goes by its own view. High ping alone costs nothing. Position
  disagreements are also logged, because honest clients shouldn't have any.
- **A player's pace goes by the buffs that their client had heard of.** Each input says the latest snapshot that its
  client had. Until one has heard of a change that only the server made, how fast they walk, use skills and get
  cooldowns back goes by what they had before, on both sides, so that both have them at the same place. For that, the server
  keeps all buffs as they were before each such change, for half a second at most, whatever the client says and also if it
  says nothing. `heardBuffs.ts` is the one place for it. Whoever asks for a pace has to say whether it means what the client
  had `heard` of or what is so `now`, by which damage goes. Everyone with a client is known by `Simulation.addClient`, from
  before their first snapshot. All else that a buff does counts at once. Nobody predicts monsters, who feel everything at once.
- **What clients replay happens to each of those by itself,** through `changeForBoth`: time passing, what skills do to their
  user, and what comes off with an item. So code there may ask for stacks, and finds what the client found.
- **A skill begins once its user has what it needs and their client has heard of it.** That goes for `canUse`, `followUp`,
  returning and `channel`, see `isSoForBoth`. Costs are paid once, or not at all if either can't. If the server takes away
  what a skill needs just as it begins, the client begins alone and is corrected, as nobody may use what is gone. So any
  buff can matter, and changes of all of them are kept.
- **Two things still put them apart a little,** as nothing in the game does the one and the other is too small: an own skill
  whose stacks end alone, and gaining a level, which makes points of haste worth less at once.
- **Losing control doesn't wait for that.** Stuns, pushes and pulls work on the server at once, all of each, so that nobody
  finishes there what was broken off. Until their client hears of it, it has them elsewhere, which still costs trust.
- **Clients play out their own skills in full,** on a copy of what they see, so warnings and effects
  line up at any lag. Health only changes when the server says so.
- **The game pauses only while every player is in a fullscreen menu,** such as options or the skills but
  not the inventory. A hidden tab opens the menu.
- **WebSockets first, behind a `Connection` interface.** Automated tests run with simulated lag;
  `?lag=100` adds it when playing. WebRTC and Electron come later.
- **Snapshots are binary and contain only what changed.** The receiving player is exact, because
  prediction depends on it: `ACTOR_FIELDS` says of every field whether its player hears about it, or why not, and
  both ends go by one table, `ownFields.ts`. Everyone else is rounded to 1/256 of a unit. This relies on messages
  arriving in order, so an unreliable connection would need snapshots against a confirmed one.
- **WASD movement, mouse aim.** Keys go by physical position. Input carries the aimed ground
  point, not just an angle, so skills can target the ground. Pressing a mouse button of the skill bar
  on an opponent locks the aim on to them until it is released or they die. Clicking the name of an
  item out of reach walks there and picks it up; the client decides it, as plain walking input.
  During a fight, see `createFight`, such clicks attack instead, unless Alt is held.
- **Engine and content are separate.** The simulation never imports content; it is passed in.
  Definitions may contain code. Everything clients can see is plain data in `World`.
- **Skills are async functions.** `execute(ctx)` may await what `ctx` returns, and nothing
  else. The engine owns those promises, so it controls order and can stop a skill when its user
  dies. The price: a fight in progress can't be saved or handed to another host.
- **An entity is anything in the world that can appear or disappear.** It has an id, a kind and a
  position, and players hear about it through snapshots. Any of them can be used or walked into, which
  its definition decides. Actors are entities that move, fight or have health, and have a list of
  their own, because most rules are only about them.
- **A prop is static scenery.** It is part of the map like a wall, so it has no id and no code, never
  changes, and is sent with the map. The simulation only knows which ones are solid, as a circle or a
  rectangle.
- **Everything that is placed turns the same way:** counterclockwise as seen from above, in radians, on
  top of its model's own turn, see `Prop.turn`. Models, solid rectangles, decks and lights follow it.
  `Actor.facing` goes the other way round, so whoever is placed with a turn gets their facing from it.
- **The town is decks in the sea,** `RoomDef.decks`: rectangles, and gangplanks are rectangles too. One
  can walk wherever the middle of a body is on any of them, a little in from the edge whatever its size,
  so nobody snags where two overlap and wide monsters fit on gangplanks. The water stops everything
  that moves, leaps included, as a wall does. Ways between decks lead through the places where they
  overlap, and don't look at what stands on them. Whatever appears rather than walks, such as a saved
  item or a returning player, goes through `Ground.findSpot`, so the map can change without a
  migration.
- **A leap knows where it lands before it sets off.** `carries: { by: 'leap' }` asks `landing.ts` for the closest
  spot with room, passes over what is solid on the way there, and keeps the spot free, as monsters step out
  of it. Whatever is low can be leapt over, however wide: whoever would come down on it lands before or behind it. Only `isTall` stops a
  leap, and walls and water. It is for what is taller than a person, 2 m, and `lowThings.test.ts` measures the models of all props to
  check that. As it stops attacks as well, something tall needs its `solid`, also where a room's plan keeps people out already.
- **What stands on cells of a room is in the way as its `solid` says,** and with whole cells without one. `propFootprints.test.ts`
  compares that with the outlines of all models, as they are turned in every room.
- **Nobody is safe behind something.** Whoever looks for a way goes by the shapes of things rather than by their cells, around them where that
  is needed, see `solids.ts`, and attacks reach over what is low as they do over water. `nowhereToHide.test.ts` tries random places.
- **Speeding up and braking are two numbers,** as turning should stay crisp while setting off is soft. Bodies
  have their own, and `game acceleration` and `game braking` try others. They belong to the world rather than to
  `tune`, because the server and the prediction of every client have to move players the same way.
- **`town.ts` lists each deck once, with what stands on it,** measured from the deck's middle and turned
  with it, see `deckLayout.ts`.
- **Projectiles aren't entities.** A throw is a warning and a picture, until something can block or
  deflect it.
- **`Thing` is one of them, and `ThingDef` describes the kind:** `Actor` and `ActorDef`, `Prop` and
  `PropDef`. Instances are plain data, and find their definition by `kind`.
- **An item is plain data, always in exactly one place:** on the ground, in a bag, worn, or held while
  it is being moved. Its id goes with it. `ItemDef` describes the kind. On the ground it is an
  `ItemDrop`, in `World.drops`, since everything about it comes from its item.
- **Picking up goes on an empty slot, or else to the bag, but a name clicked with the inventory open
  goes to the hand,** to be put somewhere chosen. A weapon only goes in empty hands. With the bag full,
  it goes to the hand and the inventory opens. What is held when a player
  leaves goes in the bag, or falls at their feet if there is no room.
- **The inventory lays out the slots as a paper doll, without a model.** The body places them, in
  bag cells, and each is as large as the largest item it takes, so what is worn shows at its bag
  size, turned if it only fits so. The panel is as tall for every body, from the tallest.
- **A body decides what can be worn.** Its slots say what they take, and an item only says what it
  is worn on, one kind or several, and how many slots of that kind it fills. So a cervitaur has two
  slots for hoof pieces and a back, a human has legs and feet, boots that aren't part of an outfit
  fit both feet and hooves, and a two-handed weapon fills both hands.
- **Base items come from outfits.** `defineOutfit` in one file per outfit in `content/outfits` gives
  the name, the look for the pictures and the stats of the whole outfit, which it shares out by slot,
  see `outfits.md`. Its pieces are ordinary items, and `allOutfits.ts` lists the outfits. An
  outfit from level 8 on `follows` a first one: it takes that one's stats, grown to its level, so that
  only the first is balanced by hand.
- **Bags are grids, and items have any shape,** holes included, turned in quarter turns. One item in
  the way of putting something down swaps with it.
- **Item actions travel with the input,** and the client predicts them like movement, so the
  inventory answers at once at any lag. Picking up with F is decided by the client for the same
  reason. Only the owner hears about their bag and what they hold; others see what they wear.
- **Drops are seen by everyone, but may be reserved** for one player for a while, as in Path of
  Exile. What a player drops themselves is free for anyone, which is how things are handed over.
- **What monsters drop takes turns, not instancing.** Each item is reserved for 20 s for the next
  player in a rotation that the world keeps, `World.lootTurns`, whoever landed the kill, so that a
  player who supports rather than kills gets as much. Only players in the rift get a turn; those who
  have left the game drop out of it, and newcomers join at the end. Nothing stops trading or giving
  afterwards. The boss and side room chests give every player in the rift their own instead
  (`LootRank.each`).
- **A loot queue holds recipes, and content fills it.** `lootQueue.ts` knows nothing of classes or sets: `addToQueue` is the one way in, at any time, and
  `takeFromQueue` the one way out. One function decides whether a recipe can drop at a level, for the game and for the test of all sets. One that can't, or that
  this version doesn't know, waits there and keeps nobody else back. What comes from it replaces something that was already rolled, so it can't add
  loot, and an empty queue uses up no random numbers.
- **Discovery of uniques belongs to the world,** not to each player, since everyone in it is one
  party: `World.discovered` lists the kinds of unique that anyone has picked up, and is saved with
  the world. A unique of an undiscovered kind that monsters drop is marked `ItemDrop.unidentified`,
  and clients hear only its id and shape, its kind being `UNKNOWN_KIND` to them, so that nothing can
  be peeked at. Picking up any unique discovers its kind: what else of the kind
  lies on the ground is identified, and a `discovery` event lets every client show it. A client
  can't put away an item it doesn't know, so it predicts such a pickup only as far as whether there
  is room, and the item shows in its bag with the next snapshot.
- **A class wears what it starts with once.** Switching, which only the terminal and servers with
  a `playerKind` allow, gives it only what the player doesn't already carry.
- **Events only report what happened.** They never create anything. The simulation does that, and then
  reports it.
- **What something looks like has three names.** Its `model` is the 3D thing in the world, its `icon` the
  flat picture in the interface, and its `vfx` what it causes on screen. Definitions only name them, so
  the server may load them. Renderers know how to build them, with one file per effect.
- **Colours are a `theme`, apart from the vfx.** Effects, warnings and icons use whatever theme they are
  given. So a skill can be recoloured, such as by the Hexdealer's next card, or later by its damage
  type, without knowing about it.
- **A skill is one definition in one file:** rules, numbers, texts, icon, theme, vfx, and any helper only
  it needs.
- **What belongs to one thing lies with it.** With parts of its own, it has a folder: a skill with its effect and
  test, a unique with its affixes, form and shape. What needs one file stays one file, and what several share stays
  with the shared things.
- **An effect knows its skill, and never the other way round,** as the server loads skills too, but not three.js. A
  skill says `custom` as its `cast` or `trail`, and `skillEffects.ts` lists the effects by the names of skills. The client refuses to
  start if the two don't match. In content, only files that end in `Effect` or `Shape` may use the renderer, and lint
  keeps all others and the server from loading those.
- **A skill's numbers live in `values`.** Both its code and its tooltip read them, so they can't
  differ, and `getSkillValues` is the one place where stats change them. A value that it `scales` reads
  as what it comes to now, then its share of a power with that power's icon, such as `12 (110% ⚔)`.
- **Keywords explain themselves where they are defined.** Named buffs by their `description`, damage
  types by theirs and what they leave, and what no one file owns, such as stats and critical hits, in
  the `glossary` of content. Tooltips find them by name, so texts need no markup, except `[[word]]` for
  those with an everyday meaning, which say `onlyWhereMarked`. Clicking one opens its explanation
  beside, and so on deeper, as in Paradox games. See `keywordStack.ts`. Tooltips let the pointer
  through, and only take clicks once pinned with a key or the middle button, never by themselves, so
  that they don't get in the way. See `tooltipPin.ts`. A keyword can also be an icon alone, as in the
  monster's frame, see `createKeywordTile`: that one explains itself as soon as the pointer is on it,
  with a line about what it is on, such as how much this monster resists. So do the base stats in an
  item's tooltip, with `explainOnHover`.
- **A base item can only have stats with an icon.** `BaseStat` in `glossary.ts` is worked out from the
  entries that have one, so an item with any other stat doesn't compile. Resistances have the icon of
  their damage type.
- **A rift rolls a small cast.** At most three kinds live in one, with someone who comes at you and
  someone who keeps away. Each rift level brings one new kind and one variant, which stay in the pool,
  except that the runts of level 1 grow up into swarms.
  The file of a place lists who comes when, and packs only draw from the cast.
- **A place is one file,** in `src/content/places`: its look, rooms, monsters, boss and victory line. Nothing else
  names a place. `Rift.tileset` keeps which one it is.
- **Each rift is in a mood,** which the world rolls as it opens, so that everyone sees the same: `Rift.mood`, one of `TilesetDef.moods`. It grades
  the whole picture in `postProcessing.ts`, apart from what shines in a strong colour of its own, such as warnings and elements. Every place has
  three or more, by its type and a test, and the user likes them loud. Its name goes before that of the place. The gym is in the first.
  The town has one too, whose `sky` lights the deepest shade: the tone mapping turns dark paint black however much light falls on it.
- **Which place a rift is, is one roll,** in `placeChoice.ts`: one that nobody has seen yet, or any but the last. `World.riftPlaces` has those
  that were seen. It isn't saved, so after a restart the first rifts show every place again. Only
  places that open `byChance` take part. Others come up when someone asks for them, with `rift --in <place>`.
- **A rift has a boss or a way home,** as one union, `RiftEnd`. Without a boss the way home is open from the start, and the rift never counts
  as completed.
- **Rooms may have rules, which are data of their place:** `'once'` on the way, `{ at: 3 }` as the fourth, `'beside'` only as a side room, or
  `'alwaysBeside'` once in every rift. The walk still never tries anything again: it keeps what it has promised in
  mind, and takes no other room once only those fit. `listMissingRooms` says if a place has promised too much for its length.
- **Every place is worth as much,** in experience and chests. One with fewer rooms says for how many it has fights and chests (`fights` and `sides`
  of its `layout`), and they share them. `wetfieldResidents.test.ts` compares it with the harbour.
- **What rolls ends at whatever stops a body,** see `findRollEnd` in `movement.ts`, while what flies ends at walls only. The warning of a dash
  along a lane goes by it too, so it never promises more than what comes.
- **Water is a kind of cell,** `~`, or `,` where something stands in it. Nobody walks or leaps over it, and everything flies and sees
  over it. So whoever thinks has two questions, a way and a line: monsters shoot across, and walk around for anything closer.
- **Props of a room can look to the end of the rift,** `turn: 'end'`, or come once more for every player, `perPlayer`. Rooms know nothing
  about bosses.
- **Rooms are drawn as text,** one file each in `src/content/rooms`. `RoomPlan` in `src/sim/roomPlan.ts` says what each
  character means. `parseRoom` there is the only way from a drawing to a room, and says what is wrong with one. What
  can be derived is never written: the side of a door, or what a room is for. Rolled rooms are written as drawings too,
  and turning one turns its text, so there is one kind of room. About a quarter are rolled, and they have doors on all sides.
- **Doors decide how rooms are joined.** A rift is laid out on a coarse grid of places, and a room takes as many of them as
  it has doors on its fullest sides, see `roomPlaces.ts`. So each door faces a place of its own and can lead to a neighbour
  of its own. Doors on one side start a multiple of 4 cells apart, so that two doors of one room can meet two of another:
  then both open, as two passages side by side. A door may be marked for the main path or for side paths only.
- **The walk always knows a way to finish.** `roomWalk.ts` chooses rooms and places together, and only takes a room if the
  rest is sure to fit: on to the right, where nothing is yet, through a room that also has space for a side room. So it
  never gets stuck. It needs one room like that in every place, which `listMissingRooms` checks, and all others can have any doors.
  Side rooms go to free doors, more likely to those of rooms that have many, and enough places for them are kept free on the way.
- **Rooms never overlap, nor do passages.** In `roomSpacing.ts` columns and rows are as wide as their rooms need, and rooms move
  only within theirs, towards their neighbours. Passages bend in the gaps between, which grow where several bend beside
  each other.
- **Then rooms are pulled together,** in `roomPulling.ts`, as those lanes leave long ways beside a room of several places. All
  that is behind a long passage slides towards the rest as one, until the passage is of a usual length or something is in the way.
  Shorter passages stay as they are, for their bends keep one from seeing through a row of rooms.
- **No passage is long,** see `LONGEST_PASSAGE` in `dungeon.ts`. Where one still is after that, all rooms are chosen anew, up to 12
  times, which about every fifth layout needs and takes a millisecond. Which rooms come up stays about the same.
- **Loops skip fights, but never the boss.** Up to two passages without lamps join rooms that are 2 to 4 apart, where
  there is a short way. They count as main path, so doors for side paths never become one.
- **Layout, monsters and decoration have random numbers of their own.** Who lives in a rift is rolled before where, so
  drawing a room anew changes nobody.
- **Packs stand around the group spots of a room,** in reach of the middle in a straight line, so no corner splits one.
  Whoever would live in a room without spots joins another, so quiet rooms take nothing away.
- **Conditions belong to no skill.** Those such as Airborne and Slowed are buffs in `conditions.ts`, with
  words and a duration of their own, and are keywords by that alone. What a skill needs to know about
  one is declared on the buff, such as `holds`, so Hind Kick kicks enemies loose from whatever holds
  them. Being knocked back happens at once, so it is a push, explained in the glossary.
- **Buffs are passed on with `ctx.copyBuff`,** never by giving as many stacks, as harm, healing and who gave it
  live in the buff itself. Whoever gets it has it as bad as the other, and no worse.
- **Skills combine through conditions, not through each other.** A buff with `condition` counts for
  whatever goes by them, such as The Devil. What a buff sets off when it ends
  is `burstsInto` on the buff, so anything can give Judged. The giver's client can't foresee such a
  skill, so its events are marked `unforeseen`, and that client shows them when the server says so.
- **What lies over what is one list,** the `--layer-` variables at the top of `index.html`. A test
  refuses any other `z-index`.
- **The open terminal keeps the pointer to itself,** with a shade over everything behind it. Only
  `input` still hears where the pointer is, because commands go by it. Edit mode lifts the shade.
- **Critical hits are rolled the same on client and server.** The roll depends only on the actor's
  `luck`, which changes with every skill use, the target, and how often this use has hit it. So what
  we show for our own hits is right at once, in whatever order they land.
- **An actor who isn't a player is also one definition in one file,** with its model. What makes it
  special lives in what it reacts to, see `Reactions`, which keeps what it remembers in `memory`. It is plain data on the actor. The target dummy is an example.
- **Buffs are plain data on any actor,** with one definition each. Resources are buffs too, such as the
  Hexdealer's hand of cards. What a buff or skill does to its own user goes through `SelfContext`,
  which clients replay. What it does to others runs only on the server.
- **Pushes are measured in distance.** Someone heavy only moves half as far and isn't interrupted, but
  loses the full distance as stamina, and breaks when it runs out, see `ActorDef.stamina`. So every skill
  that pushes or drags wears a boss down without knowing about it.
- **Only what hurts a lot is warned of:** basic attacks of monsters have neither an area on the ground nor a
  warning sound, and wind up for a quarter of a second at most (`defineBasicAttack`). So some damage is
  always taken, and fights are brawls that healing and thorns answer. Bosses, elite modifiers and heavy hits
  such as a Brute's keep their warnings. Players walk at half speed while using most skills (`CAST_PACE`).
- **A hit sets back what a monster winds up,** in `sim/setBacks.ts`: `Action.elapsed` goes back, by how much of its health the hit took, so its body, its
  warning and when it lands all follow from one number, with any lag. Never in the last 0.2 s, and never by more than the wind-up in all. It isn't a loss of
  control: composure has no part in it, and Dazed ends the attack altogether. In code it is `setBack`, as `stagger` belongs to kinetic damage.
- **A hard hit breaks off an attack or a dash, and leaves a monster reeling,** by the same rule in the same file, so that each hit comes to one of the three.
  It may break an attack off in its last moment too, as one that never comes fools nobody. Then only a harder hit does it again until a pause is over, which
  waits while they attack, so they always get to. The `hit` event says how long, and `client/view/recoils.ts` has the body hang there until the picture gets to its end.
- **A hit of a weapon knocks a monster a little away,** in `sim/knocks.ts`, on top of whatever it does meanwhile. A push of a skill (`Combat.push`) goes
  before it. Whoever dashes through someone sends them aside. In the last moment of a warned attack nothing knocks it, so an announced area stays where it is. The `hit` event says how far, and
  `client/view/knockLeads.ts` draws the difference between when we show it and when the server's picture gets there, so it is one push with any lag.
- **A hit is shown as the blade gets to whom it hits,** though the rules hit everyone at once. `client/view/hitMoments.ts` alone decides when, from the
  timing that `sweeps.ts` draws the blade by. Every frame goes through it before anyone sees or hears of it: it keeps back the events of a hit, and until
  then has whoever was hit look as before, also where they stood. So whatever reacts to a hit just takes the frame, and needs no delay of its own.
- **A blow holds both sides for a moment, only in the picture** (the user, 2026-12-29: "definitely better"). From the frame in which the hit is seen, `client/view/holds.ts` keeps
  whoever is hit on the blade, trembling and folding around the blow, while `bladeDrag.ts` slows the weapon for as long. Then the push lets go and catches up with where the
  simulation has them. The rules and one's own control never wait, as others play too. Bosses only tremble, a crowd is held for less than its first, and quick hits tire a body of it.
  The values are in `client/hitFeel.ts`, and F2 or `hits swap` shows how it was without, for comparing while weapons are still being worked on.
- **Losing control is built up, and composure resists it,** in `sim/composure.ts`. Being Airborne, Stunned,
  Dazed or Frozen takes 100 of its buildup, see `BuffDef.builtUpBy`. Composure takes a share of that and
  wears down by it, as resistances do with damage, and Fortitude makes both last. Losing control
  restores it and adds more, also above 100%, so each time is harder until they are left alone for a while.
  Someone heavy starts with 100%. So nobody can be kept helpless, everyone can be made so, and no boss needs
  an exception. Players are the only ones who never freeze. Cold fills by the health that a hit takes or by how hard it
  is, whichever is more, so that both weak and tough enemies freeze (`CHILLS`).
- **What harms builds up too, and everyone fills the same buildup,** see `fillBuildUp`. Heat, Cuts, Toxin and
  Static fill by how much damage of their type a hit deals next to the power of whoever dealt it
  (`AilmentContext.strength`), so by the skill and the alignment and not by better gear, except that Static
  also fills by attack damage. Every hit gathers what would come of it if that hit filled all of it alone,
  with all stats of whoever dealt it, times the part that it filled (`Buff.gathered`). A full one breaks out
  (`BuffDef.breaksOutOf`) as the sum of that, so how strong it is never depends on who comes last. Lightning's
  damage to its target and to others nearby, and how long control is lost, are gathered the same way. Harm
  always stacks: each burn or bleed is a part of its buff with its own health to take, time and source
  (`BuffPart.harm`), while poison is one pool. `harm` given directly, as by a skill, skips the buildup. Composure resists only what
  takes control away, whose buildup waits until it is over. Life's Regeneration is given at once, as it helps.
- **The Hexdealer's next card is chosen before she draws it,** and kept until a hit earns it. It is a
  buff like her hand, so she sees it, and it can't be changed by swinging at nothing. Only the
  server knows what she hit, so it also picks the one after.
- **What connects two places or actors is a tie,** in `sim/ties.ts`. A kind of tie says what it does,
  such as sharing hits or dragging along, so classes, monsters and items can all have them. What is
  shared sets off nothing. Clients draw ties but don't foresee what depends on them: such hits are
  marked `unforeseen`, and wait for the server.
- **A hit that others share goes through `sim/sharedHits.ts`,** whether by a tie or by a buff that everyone in reach has,
  see `BuffDef.sharesHits`, which is Starstruck. It sets off nothing: no further sharing, buildup, knock or item. By a buff,
  one attack, which is one `Swing`, hurts everyone at most once: whoever it hits itself shares in nothing, and all others take its
  hardest hit. So hits are shared at the end of a tick, when it is known whom an attack has hit, and what an attack
  took from someone that way is taken off if it hits them itself later. Damage over time isn't shared: it belongs to no attack, so
  twenty who burn would each take twenty times as much.
- **A combo is a skill with a follow-up,** which takes its place in the slot while a buff has enough
  stacks, see `SkillDef.followUp`. Both are ordinary skills.
- **A skill names the weapon it needs, and never an item.** `SkillDef.needs` is a tag, see `getItemTags`:
  `melee`, `ranged`, a `WeaponDef.kind` or one of `ItemDef.tags`. Without a weapon that has it, the skill
  stays in its slot, and `hasNeeds` refuses it for server, prediction and skill bar alike. Bare hands
  count as melee.
- **A skill for several weapons has variations,** which are ordinary skills listed on the first one, see
  `SkillDef.variations`. `getSkillIn` picks one by what the user holds, the main hand first. With a weapon for
  each, such as a sword and a pistol, `getNextSkill` has them take turns by `Actor.swings`. A slot's
  variations share the level at which it opens and its cooldown, so changing weapons is no way around it.
- **Each value of a skill says what it grows with, and the skill as a whole doesn't.** `scales` names
  `attack`, `spell` or `weapon`, which leaves it to the weapon in hand, see `getScales`. Whether a skill
  goes by weapon speed and takes turns follows from it, see `usesWeapons`. Only the weapons that fit the
  skill count. Two that fit take turns by `Actor.swings`, which counts the skills that go by weapons, is
  predicted, and isn't saved.
- **A skill that uses two weapons at once is one use of several attacks,** see `SkillDef.twoWeapons`. `listHandAttacks` says
  which, and everything asks it: the simulation, the prediction, bodies and sounds. Each attack is the variation for its hand, with its
  own weapon, types and rolls, and they share what counts once, see `Use` in `abilities.ts`. Events say which `hand` they came from.
- **A channel is kept up by asking for the same skill again every tick,** so holding a key needs no
  message of its own. What it costs goes through `SelfContext`, like any other resource.
- **A cooldown counts until all charges are back.** One number is then enough for skills with charges.
- **Lasting damage isn't a hit.** Nothing flashes, and nothing that reacts to hits does.
- **A player's definition is their class and their body in one.** `getActorDef` takes the actor and puts
  the two together, so whatever reads it sees one definition, as monsters have. A class says what
  someone can do, and a body in `src/content/bodies` what they can wear, their size, speed and health,
  and which model each class has in it, by gender. A class lists the bodies that it can have.
  `getActorDefOfKind` is for where there is no actor yet, and takes the usual body.
- **A skill moves its user with `carries`:** a dash, whose speed is a pure function of the time since it
  took effect, or a return to where they got a buff. Clients replay it with their unconfirmed inputs,
  which they couldn't do with the code in `execute`.
- **Dodges go one way while their user looks another.** `Action.heading` is the way, and the user goes on
  facing their aim, for every skill that `goesSideways`. Everyone hears the heading, as a body held up by a
  wall doesn't show it.
- **Content refers to other content by name, and the types in `names.ts` say what each is a name of.** So a
  skill can't be given where a buff belongs, and `contentNames.test.ts` finds every name written in
  content by its type, also in code, such as `stacksOf('chilled')`, where a wrong one would only ever
  be 0. Give a new field or method that takes a name one of these types, and it is checked too.
- **Whether someone dodges an attack follows from the skill they are using.** The server knows that
  for every input, so players never have to claim it.
- **Cooldowns start when a skill takes effect,** so an interrupted one costs nothing. They are plain
  data on the actor, predicted like movement. Dying clears them.
- **Skill slots are positions in the player's list of skills,** or a name for those with a place of
  their own, such as the dodge. Which key belongs to which slot is known only to the client, in
  `bindings.ts`.
- **Content uses seconds, never ticks.** Skills keep the fraction of a tick they are late by, so
  there are no attack speed breakpoints.
- **Prefer data, then reusable effects, then custom code** when defining content. Data can be
  compared, simulated in bulk and turned into tooltips.
- **The renderer is swappable.** A second, flat renderer runs the same game tests to keep the
  interface honest.
- **The view says what happens, the renderer how it looks.** `viewBuilder.ts` makes one for every frame.
  Effects are plain data with a style, colours and progress. In three.js, particles follow paths worked
  out in the shader from how they started, so thousands cost no CPU time.
- **Effects must work on WebGL 2 as well.** Friends who join `npm run dev` over the network get it, as
  that has no https.
- **Lasting marks on the ground mean gameplay.** If the floor burns, standing on it must matter, so
  purely visual effects leave nothing behind there.
- **Red warnings can hurt us.** Our own skills never use red for theirs.
- **60 ticks per second, with drawing interpolated between ticks.** Smooth on fast displays, at
  the cost of up to one tick (17 ms) of delay.
- **Mobs and players share one skill system.** A skill is a wind-up, an effect and a recovery.
  Those of players follow their mouse until they take effect, see `SkillDef.followsAim`. Keep it small until more
  skills exist. Monsters turn at a speed of their own, `ActorDef.turnSpeed`, and start a skill only
  once they face where it goes. Players turn at once.
- **Whoever is heavy turns with their weight,** in `sim/heavyTurns.ts`: `turnSpeed` is then a `HeavyTurn`, which gathers way and has to be slowed, so
  `Actor.turnRate` goes on from tick to tick. Only the server has it, as clients see where everyone faces. A heavy one swings at whoever is roughly ahead, without being turned to them,
  and what is still in its turn goes on into the wind-up. `brawl` in `ai.ts` keeps it dangerous: it waits for whoever comes round to its front, and has a blow all around for whoever stays
  at its back.
- **Monsters go on turning after their target while they attack,** slowly, see `aiming.ts` and `SkillDef.tracks`, so a single
  step doesn't beat everything, and moving on does. The user turns, and its area, its warning and its shots go by where it faces, so
  there is nothing else to keep in step. Clients are told nothing new: they see the facing of the same moment as everything else. What is warned of holds
  still for the last 0.2 s, and what isn't turns until it lets go. An attack of a monster says what it `aims` with: a `strike`, a `shot`, or a `spot`, which
  stays where it was chosen. `TURNING` in `defineSkill.ts` says how fast. What is all around its user has nothing to turn.
- **An attack keeps to the one it was begun for,** `Action.target`, whoever is closer by now. Once that one is gone, it turns no further. Only
  `keepTarget` knows, which every monster's wish goes through after the auction.
- **Health grows with level by one function,** `LevelTable.health`, which multiplies what the body has. It is worked out from experience whenever it is
  asked for, so saves know nothing of it.
- **Everything moves in steps shorter than its radius,** and walls are checked after each, so no
  push or carry, however fast, takes anyone through a wall.
- **Players and monsters pass through each other.** Precise body-blocking feels bad with lag.
  Monsters only push each other apart.
- **The simulation reports events** such as hits and deaths. Visuals and sound react to them.
- **Attrition combat.** Players take steady damage rather than one-shots. Every build has some
  sustain; groups can specialise into active tank and support roles.
- **Base abilities start modest.** Extra triggers and spectacle come with upgrades.
- **The town and the rift are far-apart places in one world.** Teleporting only changes a position,
  so combat, prediction and skills need no notion of zones. Players hear only about actors near
  them. The rift itself is plain data that is replaced, never changed. Its map is sent once, and after
  that only how far along it is.
- **One rift at a time, closed at the riftstone.** If someone is inside, everyone gets a countdown of
  10 seconds, and using the stone again cancels it. An empty rift closes at once. Killing the boss
  closes nothing; it only opens a way home.
- **A rift keeps the level it was opened at,** which decides who lives there, how strong they are and
  what drops. `World.completedRiftLevel` is the highest whose boss was beaten, for everyone. What is open, what
  shops sell and what someone is offered all follow from it, in `rift.ts`. Saves hold one more than that as `openRiftLevel`, which is what it was
  when only the next one was open, so that they stay readable by earlier versions.
- **An entity can have `controls`,** which the client shows before it is used. What was picked goes along with
  the interaction, and the entity's own `interact` reads it, so neither the interface nor the protocol knows
  about rifts. The server checks it again. Everything that can be picked has a value of its own, also closing a
  rift and keeping it open, so nobody does something else than they meant because a friend was faster. The menu
  closes once it would ask something else.
- **A thing and the person who works at it are one to use:** the thing says who with `mindedBy`. `findUsable` then
  finds the thing from near either, on the server too, and a click on either opens one menu with the controls on
  the left and the talk on the right. What people say there is in the panel, as they may stand behind it.
- **Returning to town is a skill** with its own key. Its wind-up is interrupted by moving or being
  hit. It heals fully, and the portal leads back to the same spot.
- **Monsters in the rift sleep** until a player is near by walking distance, or hurts them. They wake
  their pack, whatever kinds are in it.
- **A place for trying fights out is a rift with `training`,** which the terminal's `gym` opens. That is one field, and what follows from it is
  in few places: `createPens` in `pens.ts` lets packs rest until they are hit, brings them back and starts them over,
  `rift.ts` gets the dead up at once, and `simulation.ts` gives nothing for whoever dies there. Every member knows its pen by `Actor.pen`, also those that a
  skill brings, and neither leaves it nor minds players outside. The town asks `getOpenRift`, which knows nothing of such
  a place. Who lives where is content, in `trainingContent.ts`, from `PlaceDef.monsters`, so a new monster has a pen without anyone adding it.
- **An area is a slice of a circle or a lane,** see `area.ts`. A skill asks for a lane by giving its area a `width` rather than an
  `arc`, and gets the warning, the hits and the verdicts of one. The warning ends at walls and tall things, but not at low ones, which
  only stop whoever rolls.
- **A dash can take someone along,** see `carrying.ts`. Who carries whom is only in `Actor.carriedBy`. It ends once the carrier no longer dashes,
  which is worked out every tick, so nobody has to let go. Whoever is carried uses skills as ever, and any that moves its user gets
  them out. Clients foresee both, and draw them where their carrier is shown. As they lag behind that carrier, a different place in
  their verdicts is no disagreement.
- **`ctx.runOver` asks each player once at a time whether a dash has hit them,** about all of the lane since they last answered. So a
  fast one skips nobody, however late their answers are, and hits nobody twice.
- **Treats lie there for whoever gets to them first,** see `treats.ts`. An entity with a `treat` draws the closest of those who want
  it, before their own `think`. At the end of a tick one of those who touch it gets it, players before monsters.
- **What stands in the way is a buff,** see `obstacles.ts`. Whoever is in the way and whoever runs into them know only that, not each other.
- **A buff can put a body into another state,** `BuffVfx.body`, such as emptied or toppled. What that looks like is up to each model.
- **Enemies take turns to attack, through an auction,** see `auction.ts`. Each player has an
  allowance of damage that enemies may offer per second. It grows with the crowd up to a limit, and starts empty. Those who could
  attack within a second bid with how long they have waited and how well they stand, and one is drawn at random. An attack may
  begin whenever something is left, and may take more than that, so expensive ones are never starved and are followed by a pause.
- **An attack costs what it would deal,** as a share of a typical player's health, worked out from what the skill declares, see
  `getAttackPrice`. A skill that deals more than its `damage` once says so in `dealsInAll`. A test uses every attack of every
  monster and compares. A charge costs what its user's first skill does, and that bite is then paid for.
- **What players are warned of costs only a part of that,** `AuctionDef.warnedCost`, as they get out of most of it. A larger allowance instead
  would let a crowd bite more often as well.
- **How hard an attack hits follows from how long it warns,** in `warnedAttacks.ts` alone. A `defineWarnedAttack` asks `getWarnedDamage` for its
  numbers, and a `defineBasicAttack` warns of nothing and hardly hurts. `warnedAttacks.test.ts` plays every attack of every monster, measures its
  warning and compares. In the first three rifts the buff `goingEasy` weakens only what is warned of, by `BuffDef.warnedDealt`. The auction doesn't
  count it, so that nobody attacks more often there.
- **All that monsters do by themselves goes through `auction.decide`,** so no `think` can get around it. It tells a `think` whether its owner
  is called, waits or is free, and a `think` says whom it is `against` before it is in reach. Skills that buffs cast, such as
  lightning around an elite, aren't a monster's own wish, so they neither wait nor pay.
- **Bosses never wait, and pay.** Whoever is still on their way when one begins has to wait again. After the longest pause someone
  gets a turn whatever the boss has used up. A boss is whoever has a `title` of their own kind.
- **Those who wait move by whims,** see `waiting.ts`: each a clear move of a second or two and then a moment of standing, worked out
  from their id and the tick, so nothing has to be remembered. They only start once someone has waited for a third of a second, so
  a few enemies fight as they would without the auction. The terminal's `game auction off` shows the difference.
- **Stats add up in one place, and are never kept as a running total.** `getStats` in `stats.ts` adds the
  class, every worn item once, their affixes and buffs, from what they are now. Conditional affixes are
  pure functions of facts about the wearer, asked every time, and what they come to is cached only by
  which of them hold. A bug in the maths can't stick. Increases add up, and `moreDamage` multiplies,
  after them. Attacks grow with the weapon and attack damage, spells with spell power, or the weapon
  decides, and a skill's `scales` says which of its values do. Clients work out the same numbers for
  their own prediction.
- **Precision, ferocity, haste and Healing Power are points,** and `statPoints.ts` alone turns them into the shares that
  rules use, by the level of whoever has them. In `Stats` they have a type of their own that is no number, so
  that a rule that takes points for a share doesn't compile. What a class has by nature are other
  stats, `criticalChance` and `criticalDamage`, which are shares. Monsters have no level and count as level 1.
- **Healing says who does it:** `combat.heal` takes a `Healing`, which only `healing.ts` makes, with the Healing
  Power of whoever brings it about, or as it is for what nobody does, such as Natural Health
  Recovery. What a buff restores
  over time is counted when it is given.
- **An alignment can heal instead of hurt,** as Life does. `HEALING_TYPES` in `stats.ts` lists such types, and
  `heals` in their definition says how much of the damage it would have been. `combat.apply` takes them out of
  every hit, so enemies get only the rest, and nobody has a resistance to them.
- **Skills never see allies, the engine heals them:** a skill says what it is about to hit with, `HitsWith`, when
  it asks for `ctx.targets` or `ctx.opponents`, and still gets only opponents. The engine finds the allies in
  the same place and sends them through `combat.mend`, which can only restore health and leave a status. So
  nothing harmful can reach an ally, in the next skill either. `ctx.explode` does the same, for its user too.
- **What one aims at decides what a projectile meets:** the client sends the ally under the pointer
  (`ActorInput.ally`), whom it goes to past all enemies. The rule is in `abilities.ts`, which the server and the
  prediction share, and goes by where the player saw them.
- **On the side of the players isn't being one:** `isPlayer` in `content.ts` leaves out `unplayed` actors, such as
  the practice friend. Whatever counts players, or rewards them, asks it.
- **What hits on its way looks at all of it:** `ctx.opponents` takes where it last looked, so that nobody is
  skipped, however fast it is. A channel pays for all the time that passed.
- **Walls stop attacks, and skills needn't think of it.** Everything that finds or hits someone in a place asks
  `isWithin` or `sees` in `combat.ts`, on the server and on clients: they have to be touched, and seen from the
  middle of the area, or from where a shot touches them. Any part of their body is enough. What a skill places
  behind a wall ends up before it (`placeAt` in `abilities.ts`), so what is thrown bursts there. Dungeon walls and
  props with `isTall` stop attacks, in the town as well, and what is low stops none. What needs no way there
  isn't stopped: damage with `direct`, lasting damage, thorns, ties and buffs for friends.
- **Clients work out for themselves where a shot ends,** from the walls that they know (`EFFECT_FLIGHTS` in
  `renderer.ts` says what flies), so events needn't say it. An effect that flies has to be listed there.
- **A buff whose stacks are its strength doesn't add up** (`BuffDef.strongestStays`), such as the damage
  that Bracing adds. `giveBuff` keeps the strongest. With `stacksEndAlone`, stacks add up, but each ends in its
  own time.
- **A swing is one use of a skill,** which all its hits share (`Attack.swing`), so that items can react to it once
  (`Reactions.swing`) however many it hits.
- **An affix's value is asked for in one place,** `listWornAffixes`, which adds the Affix Power of what is worn
  with it. It goes only by what someone wears, which snapshots carry for everyone, so the server, the player's
  own prediction and what others see agree. `AffixDef.needs` goes by the same, so it can't depend on stats,
  which would depend on it in turn.
- **Facts that conditions go by are plain state on the actor,** kept by the simulation, such as
  `pace` (turns stood still, and moved before that) and `sinceDodge`. They are counted in the
  player's own turns, so clients predict them, and the snapshot carries them exactly. Whether someone is in a
  group (`inGroup`) depends on others, so only the server finds out.
- **What only some hits get is decided as they land,** not when their skill starts, and so is whether
  they are critical. Combat asks the hit's `boost` as it lands, before defences, so its buildup counts
  it too, and the critical roll comes after it, so precision and ferocity from it count. The roll
  itself is made when the skill attacks, from what client and server agree on. Three things add to
  a hit there: `AffixDef.afterDodge`, for every hit that skills used after a dodge land within
  its seconds; `AffixDef.against`, for a target as it is then, such as one with a status; and
  `BuffDef.nextHitDamage`, flat damage, which the first hit uses up. The dodge's time is the user's turns until the
  skill started, then the skill's own time, so the client's prediction of its own skills agrees with
  the server. Skills set off by buffs, items and strikes neither get these nor use them up.
- **A status is what a damage type leaves:** its `ailment`, and the buffs in its `statuses`, such as
  a freeze. A type counts once, whichever of them someone has.
- **Affixes reach mechanics through small engine pieces that name none of them:** alignment
  (`AffixDef.types`, added up in `getDamageMix` with items' `types`; the weapon's `weakType`, or what the class deals by nature,
  fills the rest and gives way only to other types, see `getWeakShares`), a buildup stat for each type
  (`AilmentContext.buildUp`), which a single hit can add to (`Attack.buildUp`), and reactions to the
  barrier taking a part of a hit (`shielded`) and to a hit (`hitTaken`). What a hit came
  from isn't known, so "in melee" is a hit from a monster within reach.
- **Items keep what they rolled,** level, affixes with their values and the name of a rare or
  better, so balance changes never rewrite them. Rarity is counted from the affixes, never stored. A
  unique is an item with an effect of its own, see `isUnique`, whatever its rarity. Affixes are content, one file
  per family, and `rollItem` rolls them in the simulation, so the server decides.
- **An affix can alter its item, as plain data:** `AffixDef.alters` gives it tags or, for a weapon, another
  weak type, which is a tag of weapons too. `getAlteredDef` is the only place that works out what an item
  is by now, for damage, the tooltip and the character sheet. `rollItem` first rolls as it would without
  altering. If an altering affix is among what comes out, that one stays and everything else rolls again
  from what the altered item can have, so altering affixes are as likely as any other. The tags are only
  for rolling: what skills need goes by the kind of item.
- **What an affix remembers lives on its item,** as `item.state`, the one part of an item that
  changes in place, with a version that grows with every change. The affix declares it with
  defaults, and its reactions read and write it as they like, the same object also for reactions
  that a reaction sets off: the engine keeps it, saves it with the world, and stats that read it are
  worked out again when the version changes. Only the server knows it, as clients show none of it. State
  marked `transient` is forgotten when the item comes off, when what the affix needs is gone, on death, and
  when a world is loaded, see `lostAffixes.ts`. Others hear
  what someone wears has rolled.
- **Words such as low health, stationary and recently have one meaning,** `Content.words`, which stats of the
  wearer may stretch (`lowHealthMargin`, `recentlyLonger` and so on). Affixes ask for `isOnLowHealth`
  or `isStationary` and never compare numbers themselves, so whatever stretches a word works for all of them.
- **A buildup beyond what it takes can wait:** the attacker's `buildUpKept` leaves a share of it for the next. If it
  takes control away, it is locked while that lasts, see `isLocked`, and neither grows nor runs out.
- **An affix that content lacks is left out,** such as one renamed since a world was saved, with
  a warning once for each id: stats, names, tooltips and reactions skip it, and the item keeps it.
- **A killing blow belongs to all who hurt the enemy in its last 10 s,** see `killCredit.ts`, so affixes that go by
  one reward helping. The reaction `killOrAssist` goes by it, and `kill` is still only for who hurt them last, which the curios go by.
- **Attack speed without a limit is safe:** a skill starts, lands and ends within one tick at most, so there are up
  to 60 uses a second, however fast someone is. Walls are checked in steps, so fast dashes don't pass them.
  Many hits in one tick are remembered as one entry.
- **A hit goes through layers in `defences.ts`:** evasion charges, armor against physical and kinetic, then a
  resistance for each type, then the barrier. A hit that evasion takes completely never landed: it is an `evade` event instead of a
  `hit`, and `Hit.evaded` tells skills that go on not to hit the same one again. Clients put a hit on their own player through the same
  layers when they foresee it, with the charges that the server may not know to be used yet, and show the server's version as well if that
  differs. In code, dodging is what skills do and evading what charges do. Resistances wear down by what they take, and refill by
  themselves, faster with Natural Resistance Recovery only. What is left of them and of the barrier is part of the actor, so the
  snapshot carries it.
- **Whether a hit misses is decided before its target is asked,** in `combat.ts`, by `BuffDef.misses` of whoever attacks. The `incoming` event tells the
  player's client, which so shows the miss at once and never a hit that wasn't. It is an `evade` event with `missed`, as it did nothing either. Only
  hits of skills miss, and nothing is rolled for those who can't.
- **What something worn shows is worked out by each client,** from `AffixEffects.vfx` of what `listWornAffixes` says works: a light, a mark and the like. Nothing is
  sent for it, it ends in the same moment as the item comes off, and others see it too. Someone has one light, their own or the one they carry, see `carriedLight.ts`.
- **A damage type leaves its effect through its own `onHit`,** defined in content next to its name and
  theme, and called with what got past armor, resistances and barrier, the share of the hit that
  was its type and reached the body, and what the hitter's powers come to. So an effect can have two
  halves, an attack one and a spell one, as static's buildup and Shock do. The effects are buffs in
  `ailments.ts`. Buffs can act four times a second through `pulse`, and `shedByDodging` lets a dodge
  shake one off. What an effect sets off, such as a strike, counts as the attacker's but is decided
  on the server alone, so clients show it from there.
- **All content reacts to the same moments,** by the names in `Reactions` in `moments.ts`, with one set of tools:
  items, affixes, implicits, buffs and actors each write `react`. Nobody subscribes. `tell` goes through what someone
  is, has on them and wears, always in that order, so there is nothing to save or to forget, and systems never ask for
  a specific item. What only one kind has, such as an affix's `value` and `state`, its own context adds. What clients
  have to foresee is in `replay` instead, and gets only `SelfContext`.
- **Where two moments are close, the plain name is the safe one:** `hit` leaves out what reactions deal, and `anyHit`
  has it. `kill` is for one, and `killOrAssist` for all who helped. `hitTaken` is a hit, and `damaged` also burning.
- **Chains of reactions end.** What a reaction deals is no `hit`. Its static can still fill an enemy's buildup, and the
  lightning that follows is a hit again, but leaves no effects of its own. Kills do count, because everyone dies only
  once. For every other moment, a listener that is still answering isn't told of what follows from that by the same
  name, so two that hit each other back do it once.
- **Reactions to a hit see the target as the hit found it:** after its death, or before the hit's types leave their
  effects. Hits and explosions that reactions or effects cause are only known to the server, and the events say so.
- **What makes a monster special is a buff.** Rank, modifiers and extra health for more players all
  are, so any monster can have any of them and clients already know. Buffs change numbers such as
  health and size, and can set off skills regularly or on death. `actorStats.ts` adds it all up.
- **Monsters come in units, and a unit is worth the same whatever its size.** `Actor.unit` says which
  one and how many there were, on the server only. Loot chances are split by share, and the last to
  die drops what is sure, or all of a budget (`LootRank.budget`), as what is left of one can't be split. A flat amount that a buff adds, such as health, is a second buff with a
  stack for each point (`BuffDef.shared`), which members share: stacks are known to clients, so health
  bars are right without them hearing of units. What members do as they die is split too, and what a
  buff casts regularly comes from the leader only, who also carries the name.
- **Power doubles every 10 levels,** along one curve, `getPowerFactor`. Monsters follow it by rift
  level, through `riftborn`, a buff whose stacks compound to exactly that, on their health and on
  the damage they deal. So a skill's damage counts it once, with the statuses it leaves, and nothing
  else may scale by rift level as well. What outlives a monster asks `getLostPower`, because the dead
  have no buffs. Players don't scale: a level gives a skill, and power comes from gear.
- **A difficulty is buffs too,** one for each in `difficulties.ts`, with a stack for each level up to 10, next to `riftborn`. The simulation
  only knows `RiftDef.difficulties`: keys, of which the first is the usual one, names, and the odds for affix tiers there. `Rift.difficulty` is
  missing for the first, as in older worlds. An input carries it next to the chosen level, and an unknown one opens nothing. The
  auction of attacks leaves out all that a rift adds to damage, or else those who hit harder would attack less often.
- **Level follows from experience and is never stored,** see `levels.ts`. The thresholds and what
  monsters are worth are content, in `levelTable.ts`, and so is how much more or less a rift gives by its distance from someone's level, by the same ranks that loot goes by. A test
  measures real rifts against them and says what they should be. Experience is part of the actor, so
  it survives death, travel and leaving, and worlds saved without it start like new players.
- **Players choose which skill is in which slot,** as one whole arrangement, `SkillChoice`, in which no skill can
  be twice. Until they change anything, it is what their class lists, so new defaults reach them. It travels with
  the input, so the client predicts it, and `getListedSkill` is the one place that reads it.
- **A tap keeps its target:** the client remembers what the pointer was on while a key was down, and sends that
  as the aim until the skill has gone off, see `pressAim.ts`. The server only ever knows of an aim.
- **A locked skill is refused in one place,** `getNextSkill`, which server, prediction and skill bar
  all go through. A class says in `ActorDef.opensAt` at which level its skills open.
- **Every modifier asks for a different answer** and shows on the monster. New ones go into
  `eliteModifiers.ts`, and packs into `monsterPacks.ts`.
- **Nothing takes more than 40% of a full health bar at once,** which a test checks. Standing still in
  a pack is what kills. Longer fights come from health, not from larger hits.
- **The debug terminal sends lines of text, and the server runs them between two ticks.** Every command
  is a file that defines its name, typed arguments, help and effect, and a type of argument brings its
  own completions, from the content that is passed in. Client and server share `src/terminal`, so the
  client completes what the server will accept. Commands change the world only through
  `Simulation.interventions`, which know nothing of the terminal, and what follows obeys the rules.
  Only `--terminal` turns them on, which `npm run dev` and `npm run play` pass; otherwise the server
  refuses. They make no exception for prediction: clients see the outcome in the next snapshot.
- **A number about the picture becomes tunable where it is defined,** with `tunable` from
  `src/client/tuning.ts`, and is read every frame. Tuned values stay in the browser, and reports list
  them. Numbers of the simulation aren't tunable, because server and prediction would have to agree.
- **Edit mode works on the page as it is, and panels don't know of it.** A text is found again by its
  words, with its numbers left out, so one edit counts wherever that text shows and whatever its
  numbers are. An observer puts the new words in after a panel has written the old ones, before the
  browser draws them, and only runs while there are edits. What the panel wrote stays beside them, out
  of sight, so its values can be moved or left out and still update. A panel marks only what the page can't
  tell: `markAsAbout` for which skill or item it is about, `markAsValue` for words that come from the
  rules, and `markAsTool` for what is not part of the game. Edits stay in the browser and in reports.
- **The item workshop only writes reports.** What it is for and where they go is in `CLAUDE.md`. Edits are
  a draft in the browser, which its previews apply to the game's content. Its preview is the game's own
  tooltip, and `canRollOn` and `listAffixesFor` tell it which affixes an item can have. F8 there uses the
  game's box and picture.
- **The workshop sends an affix's lines as a template,** see `lineTemplate.ts`: `{value}` is what was
  rolled, `{50 of 110}` reads 50 when 110 was rolled and goes along with it, and any other number is fixed.
  Nobody types these: whoever writes sees the numbers for the level shown, and chooses below the text which
  of them roll. New affixes and rewordings are the same in this.
- **The workshop finds a family by how it reads,** whatever its capitals and spaces, in `affixFamilies.ts`,
  which the whole draft goes through. A new affix without a family is one of its own.
- **The page asks over plain http whether the server is there, and only then opens its WebSocket.** Firefox holds back
  each WebSocket after a failed one for longer than the last, so a tab that waited for two minutes came back
  half a minute late.
- **Every workshop is made of the same kit,** `src/workshopKit`, which knows none of them. `workshopKit.css` has all colours
  and sizes as custom properties, plain elements and the shared parts, and a workshop's own styles only what no other has. A
  mockup of a workshop settles what is where, and never how it looks. Something moves into the kit once a second workshop needs
  it. The list of workshops is `src/client/workshopPages.ts`, outside the kit, as the terminal needs it too and the game uses
  nothing of the workshops.
- **The rift workshop keeps floor cell by cell,** and things apart from it, in `drawing.ts`. Shapes and the brush only say
  which cells to paint, so they need not be told apart later. Only `drawingPlan.ts` knows the characters of a
  `RoomPlan`. Turning goes through the game's `turnRoom`, and what is wrong comes from `parseRoom`, so the page and the
  game never disagree about a room.
- **The rift workshop shows the game itself,** in a frame with a session storage of its own. The server gives each page a
  private world, see `roomGame.ts`, with the content of the game but no town. It lasts as long as the page's connection
  to `/rifts/control`, and is never saved. The room lies in a square as large as the whole drawing area, so nothing
  in the world moves as the drawing grows, and whoever walks there stays where they are.
- **Doors snap in the rift workshop,** and the walls show where to: in step with the other doors of that wall, or else to a grid of
  the drawing area. Where nothing fits on that grid, any place will do, as only the distance between doors matters to a rift.
  A door for the main path has the colour of its lamps and the sign of the boss, and one for side paths those of the chest.
- **One function says where the drawing lies,** `placePlan` in `planView.ts`, for the picture and the pointer alike, so moving the
  view can't make them disagree.
- **Keys go to the window that they are for,** whichever of the page and the game in its frame has the focus, see `gameKeys.ts`.
  Each only hears of its own, so one passes them on to the other.
- **The server tells the rift workshop where the character is,** up to 20 times a second, over the connection that controls the
  room. The page moves its marker with a CSS transition, so that nothing is painted while someone walks.
- **Clutter in a drawn room is always there,** as someone put it there, while rolled rooms leave some of their corners empty.
- **Rooms go back into the code by a script,** `npm run rooms:apply`, which only touches what is about them, so comments in
  those files stay. It refuses all of what was sent if any of it has a problem, or the code has changed since.
  `allRooms.ts` gives each room its name, whether or not a place has it.
- **The server takes the workshop's connections only with `--terminal`,** as for debug commands, because
  they write files and are for whoever works on the game. It also refuses pages from another host than
  its own, because any website that is open in the browser could connect to a server on this computer.
- **What the number workshop shows is measured ahead of time,** by `npm run numbers`, and kept in the repository. It takes most of a
  minute on all but two cores, and in git a change of balance shows as changed lines. The goals are code, in `expectedCurve.ts` and `src/content/levelPace.ts`, and `docs/balance.md` explains them: change both together.
- **"Stats worth" in the workshop is a yardstick, not a rule of the game.** It adds up a base's stats by
  the weights in `itemMeasures.ts`, so that a whole outfit comes to about 100. The weights are a first
  guess, fitted by hand to the outfits, and so are the 1.4 times from the middle that count as far.
- **Only lights that are on cost anything.** `lighting.ts` has each pixel loop over the point lights
  that shine, so that a pooled one that is out must be invisible rather than at intensity 0. The one
  light with a shadow is a spotlight: a point light draws the whole scene six times for its shadow.
  Together they took over half of each frame in the town.
- **`npm run play` has one port, for http and https.** Browsers offer WebGPU only on localhost and over
  https. With `--host`, `scripts/playGate.ts` tells the two apart by the first byte, sends other
  computers on to https with who they are, and hands WebSockets on to the game's server, which only
  listens on this computer. The certificate is self-signed and kept, so browsers warn once.
- **`npm run play` switches builds from outside the server.** The server asks its parent over Node's
  process channel. The parent builds into a new folder and tries the new server at a free port before
  it replaces anything, so a commit that doesn't build or start never ends the game that is running.
  The parent itself stays as it was started. Once its own code has changed, it asks for a restart
  instead of switching, as the builds may count on the newer one.
- **Characters and the world's progress are saved, and a fight is not.** While the server runs, the
  world waits when nobody is connected, and whoever comes back goes on where they were. After a
  restart they stand in the town, with their class, body, experience and items.
- **Players choose a character before they are in the world.** The browser has a key, and the server
  sends whoever connects the characters of that key. Only once they play or create one do they have an
  actor. Each character has an id among those of its key, and one window at a time plays it. A tab
  remembers its character and asks for it again, so a reload goes straight back in. Leaving for the list
  is a new connection, which needs no message of its own.
- **A locker, scrap and shelves belong to a player, and are in the world once.** Two characters of one
  player can be in the game at the same time, so neither has a copy: `World.accounts` holds what each player
  has, and `Actor.account` says which one is theirs. Every action between the bag and an account gives both
  back at once, see `changeLocker` and `trade`, so that nothing is lost or there twice. It only works near
  someone who offers that screen, on the server too. A client only hears about its own. In the save, each
  part of an account is optional, so older versions keep it without knowing it.
- **A collection is a part of an account,** see `collection.ts` and `docs/collection.md`: the kinds that were handed in,
  and the goals that were rewarded. Rewards go by what is in that second list rather than by what is new, so each is given
  once, also when outfits change. Handing in, and the terminal's `collection`, both go through `unlock`. Tiers, outfits and
  rewards are content, in `collectionTable.ts`. A missing unique isn't on the page at all, only its hint, see
  `collectionPages.ts`. Its texts are still in the client's code, as those of all items are.
- **The riftstone always asks,** also when only one level is open, as the bars of the collection are there, and
  also about a rift that is open. Pressing the key twice opens the highest level, or does what there is to do about
  the rift. One level is chosen in all tiers together, and only the button below them opens it.
- **A place for items is a `Storage`,** with a size in `STORAGES` and an `ItemGrid` on screen: the bag, the
  locker and the shelf of a shop. Nothing can be put on a shelf by hand, only sold. What is carried off a
  shelf stays the shop's until it is put down: only the player's own client knows of it, and `buy` pays and
  puts it in its place in one step. So nothing unpaid is ever carried away or lost.
- **What shops have is rolled on the server and never saved.** `shopStock.ts` rolls it when a player's
  account is made, and again for everyone when a boss dies, but not when a rift opens, which would be a
  way to reroll. Prices are on the shelf with the item, so what was sold costs what was paid for it. What
  a player paid is in `Account.paid`, which isn't saved either. `endRefunds` clears it when they leave
  town, and for whatever anyone carries out for them.
- **A shelf has pages, which are worked out and never kept,** in `shelfPages.ts`: the shop's own goods are on
  one, and what the player sold on as many others as it takes, in the order it was sold. So nothing sold
  makes way before the shops restock, and shelves from before there were pages show right too.
- **One function says what an item is worth,** `getItemWorth`. Prices and loot budgets both go by it, and nothing else looks at
  rarities or affixes for that. Its numbers are content, in `tradeTable.ts`.
- **Clients predict trades with the server's rules,** in `trading.ts`. What things are worth and which shops
  there are is content, in `tradeTable.ts`.
- **Shopkeepers may take what is dropped in front of them,** which `stickyFingers.ts` decides as it is dropped, for
  those whose `Talk.drops` has an opinion. What they scorn they may only complain about. It goes on that player's shelf as if it was sold, for almost nothing,
  so whatever holds for sold things holds for it. Clients hear only that they stare at someone, and draw that.
- **What shopkeepers wear is worked out, never set.** `getGarments` in `merchantClothes.ts` picks the best of
  what they kept (`Account.clothes`, which is saved) and what the player can still buy back, so buying it back
  needs no other step. What they love always comes first, as only that helps the shop. Clothes
  become theirs when the shops restock. The client only draws the result, which is where another look for the same clothes would go.
- **A deleted character is only in the copy** that the server keeps of the save right before, as for
  `reset` and `load`. Without that copy, nothing is deleted. Entries that this version can't use are
  never deleted, as nobody sees them in the list.
- **A server with a `playerKind` lets everyone in at once,** without a choice. That is for tests,
  scripts and reported worlds. There, each window of a browser is a player of its own, numbered by the
  server.
- **A lost connection doesn't take a character away.** Each page has an id, which a refresh keeps and
  a duplicated tab doesn't, and a new connection of the same page takes the place of the last one. The
  server asks every connection for a sign of life and drops it within ten seconds without one. Browsers
  answer by themselves, so a page in the background stays. Where windows have numbers, one only
  remembers its own once those with an earlier choice have given a sign, because one of them may be
  such a lost connection.
  Two tabs can still share an id, when one is duplicated while it shows another site. So the one that
  is replaced hears why, and only takes the character back when the player asks for it.
- **Saves are also tested with random games,** `tests/net/randomGames.test.ts` and
  `randomBranches.test.ts`, which check after every step that nothing is lost or doubled. The normal
  tests play a few with fixed seeds. `RANDOM_RUNS=400 npx vitest run tests/net/random` plays that many
  with new seeds, and `RANDOM_SEED=<seed>` instead repeats the one that a failure names.
- **A save holds facts in a format of its own,** `src/sim/savedGame.ts`, never the types of the running
  game. Loading makes a new world and new characters the usual way and applies the facts. Everything
  read is checked, and what the game doesn't know or can't understand stays in the file: unknown items
  and classes come back with a version that has them, and unknown fields stay where they are. The file
  isn't touched if it is from another version's format, if an upgrade fails, if neither it nor its
  older copies can be read, or if something else has changed it, and the players are told.
- **`load` leads out of a save that this version can't use,** which happens when going back to a branch
  with an older format. The file is first kept as a copy, then the game goes on from the one that was
  loaded. Nothing brings the two together again: what was played on the other branch stays in its copy.
- **Saves have regular copies,** the last five at least ten minutes apart, and one from before the first
  change of each of the last 14 days played. Only copies that this version can read are cleared away.
- **Whoever changes items or characters** has to look at saves in three cases. A new field of `Item`,
  `RolledAffix` or `Inventory` doesn't compile until `savedGame.ts` handles it. A change of what is
  saved, or a kind of item, class or affix that gets another id, needs a migration in
  `src/server/migrations` and a new sample in `tests/saves`; tests fail until then and say what to do.
  Anything else that should last, such as a new field of `Actor`, has to be added to
  `SavedCharacter`, which nothing reminds of.
- **Saves are upgraded by migrations,** each from one format to the next and in a file of its own. A
  save lists the names of those it went through, and goes through the rest, so other code only sees the
  current format. Names rather than a number, because two branches can each have a format 2 of their
  own: a save whose list isn't the start of the known one is from another version.
  Migrations work on plain data and use nothing of the game, which moves on. What one drops or can't
  place goes into the save's `leftOver`.
- **A migration on `dev` or `main` is never changed, unless it loses something.** Another mistake is corrected
  by a new migration, so that saves of a format stay alike. But nothing later can bring back what is
  lost, so that is fixed in place. Saves that already went through it are repaired by loading the
  copy from before the upgrade, which is never cleared away.
- **Light from things that stand still is worked out once,** and stored in a small texture per place.
  So there can be any number of them, they reach across the whole screen, and walls block them. The
  texture also says how close the next wall is, which darkens corners. A second one says where the
  light comes from, so that actors and objects have a lit and a dark side.
- **The number of real lights never changes,** because three.js would rebuild every lit material.
  Actors that shine share a small pool.
- **Everything is drawn once while loading,** hidden, because preparing a shader in the middle of the
  game is a noticeable pause. Materials and their shader code are shared for the same reason.
  Shader nodes made anew for each monster make three.js work the shader out again, so whatever shines
  uses `addSharedShine`.
- **What everyone has many of is drawn at once,** such as health bars and items on the ground: each thing
  drawn on its own costs CPU time, which is what limits crowded fights.
- **What nobody can see isn't drawn, nor does it move.** `sight.ts` tells whether the camera sees something that
  stands still, or its shadow. The shadow map takes in the whole town, so without this everyone in it would be
  drawn into it every frame. Whoever is out of sight stops moving, so nothing may depend on their pose.
- **The beat is the world's clock.** At 120 BPM a beat is 30 ticks, counted from tick 0, see `beat.ts`. Skills wait for a beat with
  `waitForBeat`, so fights and music agree without telling each other anything.
- **Music follows the fight, never the other way round.** An actor says what they sing, `ActorDef.sings`: a song, its part and which
  instruments are silent. Each client works that out from what it sees, and plays it on the beat of the world that it shows.
- **A skill lasts for as long as anything that it started still waits,** also if its own code is done, so that whoever dies or is
  stopped leaves nothing behind. `outlivesUser` is the exception, and a decision of each skill.
- **Whoever is summoned is as strong as the rift,** as buffs with `passesOn` go along by themselves.
- **What can't hurt anyone is up to each client,** such as mannequins that fall over: the simulation doesn't know of them.
- **Lamps show the way, for now,** in colours that each place chooses: one for where the way to the boss goes on, and one for side rooms.
  They differ in brightness or shape too. Other lights of that place must look like neither, and none like danger or the Bloom.
- **How a rift looks is a tileset, which is data:** its walls and how likely each is, its ground, and which props
  stand around. It is in the file of its place. Every client chooses the walls itself, from the dungeon alone, and
  merges them area by area over several frames.
- **Still water shows a second copy of what is around it, upside down,** see `stillWater.ts`, rather than drawing everything again for a
  reflection. It is merged with the walls and only made close to water, so it costs one mesh for each area.
  Black rock right below the floor keeps it out of sight wherever there is no water.
- **Glass is merged by area too,** in `glass.ts`: panes only add light, so they need no order among themselves. A kit marks them with `glass`.
- **What kits are made of is a small library of surfaces,** such as worn wood, see `surfaces.ts`: a tint, a roughness and a relief for each, as
  pictures of our own that `npm run models:surfaces` paints from numbers. Baked rather than worked out by the shader, as mipmaps then
  blur what is smaller than a pixel, and grain with knots would take far more than two reads. All are layers of one texture, so any number of them
  shares a material and is merged by area, apart from what is plain. Kits name them in Blender, and the name goes through the file as its material.
- **Humans share one body and rig, and wear garments by slot.** An item names a garment and its two
  colours, so several items can share one cut. Where nothing is worn, someone's own clothes show.
  Garments are in `render/three/garments`, one file per slot. Hats and bags hang on anchors instead.
- **A move is data, and no body knows it.** `render/three/moves` has them by kind: with a melee weapon, with
  a ranged one, or without. A move says where hands and weapon are at a few moments, by grip, and what the
  whole body does, in a few channels such as `sink` and `step`. Each body translates those: a cervitaur
  kneels with her front legs where a person bends their knees. The names are in `MOVES` in `src/sim/vfx.ts`,
  and one without data doesn't compile.
- **One place brings moves together,** `mover.ts`. Whenever what is shown and what should be shown differ, the
  difference keeps its speed and fades out before the hit. So moves needn't know what comes before or after
  them, and anything can interrupt anything. A move may name what follows it when it is used again soon,
  which every client works out by itself.
- **Legs stand on the ground by themselves.** Feet stay where they are in the world and step after the body,
  and running takes over from a move's legs unless the move keeps them.
- **A gait only says where feet would be.** `striding.ts` starts each stride from where the foot really stood, so
  that nobody's feet jump or slide as they set off, turn or stop.
- **Garments are cut for humans, and fitted to other bodies.** `dryadClothes.ts` moves each one to
  where that part of a cervitaur is, and lays its cloth over the deer. Hooves and backs have garments
  of their own.
- **Loose cloth is faked.** Each corner of a skirt or coat tail springs back to where it hangs, and
  legs push it out. Corners know only the one above them, which is enough from the game's camera.
- **The bar is one WebGL 2 canvas under the page,** in `src/client/bar`, whichever renderer draws the
  world. The page keeps what can be read or pointed at. Its parts take turns, so each is drawn 60 times
  a second at any refresh rate. Without WebGL 2 the page shows plain icons.
- **The interface is painted under ordinary HTML,** in `src/client/paint`. An element says with an
  attribute that it is a surface, or a stroke painted into one, and `--hue` says its colour. One canvas
  paints all of them, so text, focus and screen readers work as on any page. Without WebGL 2 the
  surfaces are plain. New screens are built in it, and older ones move to it.
- **Whoever is being chosen is drawn by the game's own renderer,** from a world of the client's own that
  holds the town and them, see `characterStage.ts`.
- **What a class spends is its `vessel`:** a style and the buffs in it. Each style has one file with its
  shader, mist and movement, listed in `allLooks.ts`. A skill says how close it is to being
  affordable with `getReadiness`, and when it is a good moment for it with `shines`.
- **The town is called Slackwater Row.** Its Hug Statue recalls the hug zone, a typo for "hub zone".
- **An entity either does something or talks.** `interact` is a function, which changes the world, or a
  `Talk`: a name, a greeting and offers, each of which opens a screen or gets an answer. Only the client of
  that player acts on it, so the world never hears of it and nobody else is held up. The interface adds
  the goodbye. A shop, a storage or a workshop is another `Screen` and one offer.
- **People are clicked, things are used with the key.** Whoever talks gets an outline and their name under
  the pointer, and a click walks there. An opponent under the pointer goes first. The key uses a thing in
  reach before it talks to anyone, so nobody who works beside the conduit is in its way.
- **Clicks find their own way through town.** `Ground.route` only knows the decks. `townWays.ts` knows what
  stands on them, for the client alone. The terminal's `debug collision` shows it.
- **The bartender's card game is another game, beside this one.** It is the user's own `imbalance-game`, in
  a folder next to the main checkout, on its branch `revival`, with a server of its own that `dev` and
  `play` start. Its cards and pictures belong to others, so nothing of it is ever part of this
  repository, and without the folder everything else works. The page shows it in a frame at `/cards/`, which
  our gate passes on: that keeps https, cookies and the one address. Its admin and dev addresses are refused
  there. Its decks belong to a save, as characters do, and only one server at a time can have them open.
  The two only speak through `postMessage`: how a match went, and that the player leaves.
- **Other computers in the house lend their power, and take it back at any time.** `npm run remote` asks each over
  SSH, with nothing in between: no service, and no list of who is there. A lock on a file there gives each one
  big job at a time, so it ends with the job, however that ends. A computer that goes away is not a failed
  test, so the job starts once more on another. Without any, whoever called runs it here.
- **A lent computer is safe from what runs on it.** `lendComputer.sh` opens a server of its own for a user without
  rights, only while it runs, and the system's own Remote Login never hears of the key. Jobs can only write
  in our folder: in `bwrap` on Linux and `sandbox-exec` on macOS. They run with a low priority, and use
  fewer cores when memory is short, as the owner may be working beside them.
- **Each checkout brings its own `remoteBox.sh` along,** under its own name. Worktrees have different versions of
  it, and would replace each other's in the middle of a job.
