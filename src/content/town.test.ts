import { expect, it } from 'vitest';
import { MAX_PLAYERS } from '../net/protocol.ts';
import type { Content } from '../sim/content.ts';
import { createGround } from '../sim/ground.ts';
import { HOME } from '../sim/rift.ts';
import { content } from './gameContent.ts';

const { room, rift, actors }: Content = content;
const props: Content['props'] = content.props;
const placed = [...(room.entities ?? []), ...(room.actors ?? [])];
const plainEntities = [...(room.entities ?? [])].map((entity, id) => ({ id, ...entity }));
const ground = createGround(content, { rift: null, plainEntities });
const classes = Object.values(actors).filter(({ team }) => team === 'players');

it('has room for everyone where they start and where they come back from a rift', () => {
    const starts = Array.from({ length: MAX_PLAYERS }, (_, index) => ({ x: index * 1.5, y: 0 }));
    for (const spot of [HOME, rift?.arrival ?? HOME, ...starts])
        for (const { radius } of classes) expect(ground.findSpot(spot, radius)).toEqual(spot);
});

it('can be walked from one end to the other, to everything that can be used', () => {
    const portal = rift ? [rift.portal] : [];
    const decks = (room.decks ?? []).map(({ position }) => ({ kind: 'deck', position }));
    for (const { kind, position } of [...placed, ...portal, ...decks]) {
        expect(ground.isOpen(position), kind).toBe(true);
        expect(ground.route(HOME, position, 0.5), kind).toBeDefined();
    }
});

it('lies within its bounds, with every solid thing on a deck', () => {
    for (const { position, width, depth, turn = 0 } of room.decks ?? []) {
        const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
        const reachX = (width * cos + depth * sin) / 2;
        const reachY = (width * sin + depth * cos) / 2;
        expect(Math.abs(position.x) + reachX).toBeLessThan(room.width / 2);
        expect(Math.abs(position.y) + reachY).toBeLessThan(room.height / 2);
    }
    for (const { kind, position } of room.props ?? [])
        if (props[kind]?.solid !== undefined) expect(ground.isOpen(position), kind).toBe(true);
});

it('opens the portal inside its gate', () => {
    const gate = room.props?.find(({ kind }) => kind === 'riftGate');
    const portal = rift?.portal;
    expect(portal?.position.x).toBeCloseTo(gate?.position.x ?? NaN);
    expect(portal?.position.y).toBeCloseTo(gate?.position.y ?? NaN);
    expect(portal?.turn ?? 0).toBeCloseTo(gate?.turn ?? NaN);
    expect(content.entities.portal.model?.scale).toBe(gate?.scale);
});
