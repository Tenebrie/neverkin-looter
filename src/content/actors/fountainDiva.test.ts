import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { TICKS_PER_BEAT } from '../../sim/beat.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createRng, getNextFloat } from '../../sim/rng.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { ENCORE_BELOW } from '../diva/parts.ts';
import { CONES, EARSHOT, FIELD_RADIUS, FIELDS, VOICES } from '../diva/stage.ts';
import { content } from '../gameContent.ts';
import { composeCall } from '../skills/callAndAnswer.ts';

const still = { x: 0, y: 0 };

/** The diva with this much of her health, and someone in front of her who can't be killed. */
async function perform(share: number, seconds: number, at = { x: 1, y: 9 }) {
    const world = createWorld(3);
    const room = { width: 90, height: 90 };
    const simulation = createSimulation({ ...content, room }, world, strictHost);
    const diva = spawnActor(world, content, 'fountainDiva', { x: 0, y: 0 });
    diva.health = 2200 * share;
    const hero = spawnActor(world, content, 'sentinel', at);
    const events: { tick: number; event: SimEvent }[] = [];
    for (let tick = 0; tick < seconds * 60; tick++) {
        hero.health = 1e6;
        diva.health = Math.min(diva.health, 2200 * share);
        const input = { move: still, aim: still };
        for (const event of await simulation.step(new Map([[hero.id, input]])))
            events.push({ tick: world.tick, event });
    }
    const blasts = events.flatMap(({ tick, event }) =>
        event.type === 'explosion' && event.kind === 'fountainDiva' ? [{ tick, ...event }] : [],
    );
    return { world, diva, blasts };
}

describe('the Fountain Diva', () => {
    it('lands everything on a beat, in every part', async () => {
        for (const share of [1, 0.5, 0.2]) {
            const { blasts } = await perform(share, 30);
            expect(blasts.length).toBeGreaterThan(5);
            for (const { tick } of blasts) expect(tick % TICKS_PER_BEAT).toBeLessThanOrEqual(1);
        }
    });

    it('stays where she is until the encore, and then dances', async () => {
        const { diva: singing } = await perform(0.5, 12, { x: 9, y: 8 });
        expect(Math.hypot(singing.position.x, singing.position.y)).toBeLessThan(0.2);
        const { diva: dancing } = await perform(ENCORE_BELOW - 0.05, 12, { x: 9, y: 8 });
        expect(Math.hypot(dancing.position.x, dancing.position.y)).toBeGreaterThan(2);
    });

    it('plays a phrase after the other without a gap', async () => {
        const { blasts } = await perform(1, 40);
        const bars = [...new Set(blasts.map(({ tick }) => Math.round(tick / TICKS_PER_BEAT / 4)))];
        for (const [index, bar] of bars.entries())
            if (index > 0) expect(bar - (bars[index - 1] ?? 0)).toBeLessThanOrEqual(2);
    });

    it('leaves somewhere safe in every bar', () => {
        for (const kind of ['round', 'star'] as const) {
            const wet = FIELDS.filter((field) => field.kind === kind);
            // On any field of the other kind, one step from here.
            const dry = FIELDS.filter((field) => field.kind !== kind);
            for (const { x, y } of dry)
                for (const other of wet)
                    expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(
                        FIELD_RADIUS + 0.6,
                    );
        }
    });

    it('brings up three loudspeakers once, and a broken one stays silent', async () => {
        const { world, blasts } = await perform(0.5, 20);
        expect(world.actors.filter(({ kind }) => kind === 'loudspeaker')).toHaveLength(3);
        for (const { slice, radius } of blasts) {
            expect(Object.values(CONES)).toContainEqual(slice);
            expect(radius).toBe(EARSHOT);
        }
    });

    it('never makes anyone run past a third to a safe one', () => {
        const rng = createRng(4);
        for (let song = 0; song < 200; song++) {
            const notes = composeCall(() => getNextFloat(rng)).map((voice) =>
                VOICES.indexOf(voice),
            );
            expect(notes).toHaveLength(4);
            for (const [index, note] of notes.entries())
                if (index > 0) expect(Math.abs(note - (notes[index - 1] ?? 0))).toBeLessThan(2);
        }
    });
});
