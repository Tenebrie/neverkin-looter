import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../../tests/support/host.ts';
import { TICKS_PER_BEAT } from '../../../sim/beat.ts';
import type { SimEvent } from '../../../sim/events.ts';
import { createRng, getNextFloat } from '../../../sim/rng.ts';
import { createSimulation } from '../../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../../sim/world.ts';
import { ENCORE_BELOW } from './divaParts.ts';
import type { Voice } from './divaStage.ts';
import {
    CONES,
    EARSHOT,
    FIELD_RADIUS,
    FIELDS,
    getSpeakerSpot,
    LATECOMERS,
    VOICES,
} from './divaStage.ts';
import { content } from '../../gameContent.ts';
import { fountainCourt } from '../../rooms/fountainCourt.ts';
import { composeCall } from '../../skills/callAndAnswer.ts';

const still = { x: 0, y: 0 };

/** The diva with this much of her health, and someone in front of her who can't be killed. */
async function perform(share: number, seconds: number, at = { x: 1, y: 9 }, ...broken: Voice[]) {
    const world = createWorld(3);
    const room = { width: 90, height: 90 };
    const simulation = createSimulation({ ...content, room }, world, strictHost);
    const diva = spawnActor(world, content, 'fountainDiva', { x: 0, y: 0 });
    diva.health = 2200 * share;
    const hero = spawnActor(world, content, 'warden', at);
    const events: { tick: number; event: SimEvent }[] = [];
    for (let tick = 0; tick < seconds * 60; tick++) {
        hero.health = 1e6;
        diva.health = Math.min(diva.health, 2200 * share);
        const spots = broken.map((voice) => getSpeakerSpot({ x: 0, y: 0 }, voice));
        world.actors = world.actors.filter(
            ({ kind, position }) =>
                kind !== 'loudspeaker' ||
                spots.every(({ x, y }) => Math.hypot(position.x - x, position.y - y) > 0.5),
        );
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
            const { blasts } = await perform(share, 36);
            expect(blasts.length).toBeGreaterThan(5);
            for (const { tick } of blasts) expect(tick % TICKS_PER_BEAT).toBeLessThanOrEqual(1);
        }
    });

    it('hurts nobody while the lights come on', async () => {
        const { blasts } = await perform(1, 24);
        expect(blasts[0]?.tick).toBeGreaterThan(8 * 60);
        expect(blasts[0]?.tick).toBeLessThan(14 * 60);
    });

    it('sings the part that she plays, without the loudspeakers that are broken', async () => {
        const { world, diva } = await perform(0.5, 24, undefined, 'left');
        const sing = () => content.actors.fountainDiva.sings?.(diva, world.actors);
        expect(sing()).toEqual({ song: 'lastSale', part: 'chorus', without: ['left'] });
        world.actors = world.actors.filter(({ kind }) => kind !== 'loudspeaker');
        expect(sing()?.without).toEqual(VOICES);
        diva.buffs = {};
        expect(sing()).toBeUndefined();
    });

    it('stays where she is until the encore, and then dances', async () => {
        const { diva: singing } = await perform(0.5, 20, { x: 9, y: 8 });
        expect(Math.hypot(singing.position.x, singing.position.y)).toBeLessThan(0.2);
        const { diva: dancing } = await perform(ENCORE_BELOW - 0.05, 20, { x: 9, y: 8 });
        expect(Math.hypot(dancing.position.x, dancing.position.y)).toBeGreaterThan(2);
    });

    it('plays a phrase after the other without a gap', async () => {
        const { blasts } = await perform(1, 40);
        const bars = [...new Set(blasts.map(({ tick }) => Math.round(tick / TICKS_PER_BEAT / 4)))];
        for (const [index, bar] of bars.entries())
            if (index > 0) expect(bar - (bars[index - 1] ?? 0)).toBeLessThanOrEqual(2);
    });

    it('has a grate in the floor wherever water comes up, and nowhere else', () => {
        const { plan } = fountainCourt;
        const row = plan.findIndex((line) => line.includes('*'));
        const column = plan[row]?.indexOf('*') ?? 0;
        // Cells are 2 m wide.
        const grates = plan.flatMap((line, y) =>
            [...line].flatMap((letter, x) =>
                letter === 'R' || letter === 'S'
                    ? [`${letter === 'R' ? 'round' : 'star'} ${(x - column) * 2} ${(y - row) * 2}`]
                    : [],
            ),
        );
        expect(grates.sort()).toEqual(FIELDS.map(({ kind, x, y }) => `${kind} ${x} ${y}`).sort());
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

    it('brings up three loudspeakers once, which each fill their third', async () => {
        const { world, blasts } = await perform(0.5, 20);
        expect(world.actors.filter(({ kind }) => kind === 'loudspeaker')).toHaveLength(3);
        for (const { slice, radius } of blasts) {
            expect(Object.values(CONES)).toContainEqual(slice);
            expect(radius).toBe(EARSHOT);
        }
    });

    it('hears nothing from a broken loudspeaker, while the other two go on', async () => {
        const facings = async (broken?: Voice) => {
            const { blasts } = await perform(0.5, 60, undefined, ...(broken ? [broken] : []));
            return new Set(blasts.map(({ slice }) => slice?.facing));
        };
        expect(await facings()).toEqual(new Set(VOICES.map((voice) => CONES[voice].facing)));
        for (const broken of VOICES)
            expect(await facings(broken)).toEqual(
                new Set(
                    VOICES.filter((voice) => voice !== broken).map((voice) => CONES[voice].facing),
                ),
            );
    });

    it.each([
        ['with all of her health', 1, []],
        ['with every loudspeaker', 0.5, []],
        ['with two loudspeakers', 0.5, ['middle']],
        ['with only the left loudspeaker', 0.5, ['middle', 'right']],
        ['with only the middle loudspeaker', 0.5, ['left', 'right']],
        ['with only the right loudspeaker', 0.5, ['left', 'middle']],
        ['with no loudspeaker left', 0.5, ['left', 'middle', 'right']],
        ['in the encore', 0.2, []],
    ] as const)('never sings a phrase that hurts nobody, %s', async (_, share, broken) => {
        const { blasts } = await perform(share, 120, undefined, ...broken);
        const phrase = 8 * 60;
        // After the overture, and the phrase in which the loudspeakers came up and broke.
        const from = blasts.findLast(({ tick }) => tick < 4 * phrase)?.tick ?? 0;
        expect(from).toBeGreaterThan(0);
        const ticks = blasts.map(({ tick }) => tick).filter((tick) => tick >= from);
        const gaps = [...ticks.slice(1), 120 * 60].map((tick, index) => tick - (ticks[index] ?? 0));
        expect(Math.max(...gaps)).toBeLessThan(phrase * 1.5);
    });

    it('lets the fountain play once nothing answers her, and still dances at the end', async () => {
        const { blasts, diva } = await perform(0.5, 60, undefined, ...VOICES);
        expect(blasts.length).toBeGreaterThan(0);
        for (const { slice } of blasts) expect(slice).toBeUndefined();
        const can = (skill: 'fountainShow' | 'callAndAnswer' | 'lastDance') =>
            content.skills[skill].canUse?.({
                stacksOf: (buff) => diva.buffs[buff]?.stacks ?? 0,
            });
        expect([can('fountainShow'), can('callAndAnswer')]).toEqual([true, false]);
        const divaEncore = { stacks: 1, ticksLeft: Infinity, source: diva.id };
        diva.buffs = { ...diva.buffs, divaEncore };
        expect([can('fountainShow'), can('callAndAnswer'), can('lastDance')]).toEqual([
            ...[false, false, true],
        ]);
    });

    it('has six latecomers in her audience, who come in by the doors once', async () => {
        const { world } = await perform(0.5, 40);
        const late = world.actors.filter(({ kind }) => kind === 'browser');
        expect(late).toHaveLength(LATECOMERS.length);
        const { plan } = fountainCourt;
        const row = plan.findIndex((line) => line.includes('*'));
        const column = plan[row]?.indexOf('*') ?? 0;
        for (const { x, y } of LATECOMERS)
            expect('.RS').toContain(
                plan[Math.floor(row + 0.5 + y / 2)]?.[Math.floor(column + 0.5 + x / 2)],
            );
    });

    it('never makes anyone run past a third to a safe one', () => {
        const rng = createRng(4);
        for (let song = 0; song < 200; song++) {
            const notes = composeCall(() => getNextFloat(rng)).map((voice) =>
                VOICES.indexOf(voice),
            );
            expect(notes).toHaveLength(4);
            const steps = notes.slice(1).map((note, index) => Math.abs(note - (notes[index] ?? 0)));
            expect(Math.max(...steps)).toBe(1);
            expect(steps.filter((step) => step === 0).length).toBeLessThan(2);
        }
    });
});
