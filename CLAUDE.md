# entailorment

A co-op ARPG looter for 1-4 players, and an experiment in agentic development. Not a product.

## Commands

- `npm run dev`: run the client
- `npm run verify`: every check. Must pass before work counts as done.
- `npm run format`: fix formatting

## Structure

- `src/sim`: game rules. Deterministic, no packages, DOM, Node, clock or `Math.random`.
- `src/client`: rendering, input and audio. Never decides game outcomes.

## Working rules

- Test behaviour with fixed test data, never live balance values.
- Once the user accepts a feature, don't change its tests without asking.
- If a rule can be a type, lint rule or test, make it one instead of writing it here.
- Keep this file under a page. Read `docs/decisions.md` before changing architecture, and
  replace outdated entries there rather than adding new ones. No progress logs.
