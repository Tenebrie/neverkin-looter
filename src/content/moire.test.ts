import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getDamageTaken, getMoveFactor } from '../sim/actorStats.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { getSkillChoice, placeSkill } from '../sim/skillChoice.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { RIBBONS } from './ribbons.ts';
import { ribbonLash } from './skills/ribbonLash.ts';
import { thirdBeat } from './skills/thirdBeat/thirdBeat.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const STILL = { x: 0, y: 0 };
/** The slot of Stitch. */
const STITCH = 4;

/** Moiré at the origin, and enemies who only stand there. */
function ballroom(spots: readonly (readonly [number, number])[], kind = 'targetDummy') {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const moire = spawnActor(world, content, 'dancer', STILL);
    moire.chosenSkills = placeSkill(getSkillChoice(content, moire), 'glissade', 'dodge');
    moire.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    const enemies = spots.map(([x, y]) => {
        const enemy = spawnActor(world, content, kind, { x, y });
        enemy.health = 1e5;
        enemy.asleep = true;
        return enemy;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const turn = { move: STILL, aim: { x: 6, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[moire.id, turn]]))));
        }
    };
    const use = async (skill: SkillSlot, input: Partial<ActorInput> = {}) => {
        await run(1 / 60, { ...input, skill });
        await run(0.5, input);
    };
    const worn = () => moire.buffs['dressed']?.stacks ?? 0;
    /** What hits have dealt to each, as dummies never lose health. */
    const lost = () =>
        enemies.map(({ id }) =>
            events.reduce(
                (sum, event) =>
                    event.type === 'hit' && event.target === id ? sum + event.amount : sum,
                0,
            ),
        );
    return { world, simulation, moire, enemies, events, run, use, worn, lost };
}

/** Two rats, which can be thrown about, unlike a dummy. */
const rats = (...spots: (readonly [number, number])[]) => ballroom(spots, 'runt');

describe('her dress', () => {
    it('protects her while she wears it, and makes her fast while it is out', async () => {
        const { moire, run, use, worn } = ballroom([]);
        await run(0.1);
        expect(worn()).toBe(RIBBONS);
        const [safe, slow] = [getDamageTaken(content, moire), getMoveFactor(content, moire)];
        await use(STITCH);
        expect(worn()).toBe(RIBBONS - 1);
        expect(getDamageTaken(content, moire)).toBeGreaterThan(safe);
        expect(getMoveFactor(content, moire)).toBeGreaterThan(slow);
    });

    it('is whole again once the ribbons have come home by themselves', async () => {
        const { world, run, use, worn } = ballroom([]);
        await use(STITCH);
        await run(10);
        expect(worn()).toBe(RIBBONS);
        expect(world.ties).toEqual([]);
    });

    it('never has more than its ribbons out', async () => {
        const { world, run, use, worn } = ballroom([]);
        await run(0.1);
        await use(3);
        await use(STITCH);
        await run(1);
        await use(STITCH);
        expect(world.ties).toHaveLength(RIBBONS);
        expect(worn()).toBe(0);
    });

    it('comes home from whoever dies, and from her own death', async () => {
        const { world, enemies, moire, run, use, worn } = ballroom([[4, 0]]);
        await use(STITCH);
        expect(worn()).toBe(RIBBONS - 1);
        enemies[0]!.health = 0;
        await run(0.1);
        expect(worn()).toBe(RIBBONS);
        await run(1);
        await use(STITCH);
        moire.health = 0;
        moire.respawnIn = 60;
        await run(0.1);
        expect(world.ties).toEqual([]);
    });

    it('goes when she becomes someone else', async () => {
        const { world, simulation, moire, run, use } = ballroom([]);
        await use(STITCH);
        simulation.changeKind(moire.id, 'warden', { anywhere: true });
        await run(0.1);
        expect(world.ties).toEqual([]);
        expect(moire.buffs['dressed']).toBeUndefined();
    });
});

describe('a stitch', () => {
    it('ties two enemies together, who then share what one of them takes', async () => {
        const { enemies, use, run, lost } = ballroom([
            [4, 0],
            [4, 3],
        ]);
        await use(STITCH);
        for (const { buffs } of enemies) expect(buffs['stitched']).toBeDefined();
        const [, before = 0] = lost();
        const [first = 0] = lost();
        // Only the first one is in reach of a lash.
        await use(0);
        const [now = 0, other = 0] = lost();
        expect(other - before).toBeCloseTo((now - first) * 0.3);
        await run(10);
        for (const { buffs } of enemies) expect(buffs['stitched']).toBeUndefined();
    });

    it('does not echo back and forth', async () => {
        const { use, events } = ballroom([
            [4, 0],
            [4, 3],
        ]);
        await use(STITCH);
        const hits = events.filter(({ type }) => type === 'hit');
        // Two of the needle, and what each shares with the other.
        expect(hits).toHaveLength(4);
    });

    it('drags one along when the other is thrown', async () => {
        const { simulation, enemies, use, run, world } = rats([4, 0], [4, 3]);
        await use(STITCH);
        const briar = spawnActor(world, content, 'warden', { x: 2.6, y: 0 });
        const before = enemies.map(({ position }) => ({ ...position }));
        const slot = content.classes.warden.skills.indexOf('hindKick');
        const kick = { move: STILL, aim: { x: 9, y: 0 }, skill: slot };
        briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
        for (let i = 0; i < 40; i++) await simulation.step(new Map([[briar.id, kick]]));
        await run(0.3);
        const [first, second] = enemies.map(({ position }, i) => position.x - before[i]!.x);
        expect(first).toBeGreaterThan(1.5);
        expect(second).toBeGreaterThan(1.5);
    });
});

it('ties two ribbons with every third lash, and hits harder with the tip', async () => {
    const { world, run, lost, worn } = ballroom([[4.4, 0]]);
    await run(0.3, { skill: 0 });
    const [atTip = 0] = lost();
    const close = ballroom([[2, 0]]);
    await close.run(0.3, { skill: 0 });
    expect(atTip).toBeCloseTo((close.lost()[0] ?? 0) * 2, 0);
    expect(worn()).toBe(RIBBONS);
    // The rest of the first, the second, and up to where the third hits.
    await run(ribbonLash.windup + 2 * ribbonLash.recovery + thirdBeat.windup + 0.1, { skill: 0 });
    expect(world.ties?.map(({ kind }) => kind)).toEqual(['held', 'held']);
});

it('winds everyone in with a Pirouette, and wears the whole dress again', async () => {
    const { enemies, use, run, worn, lost } = rats([5, 0], [5, 2]);
    await use(STITCH);
    const before = lost();
    await use(1);
    await run(0.2);
    expect(worn()).toBe(RIBBONS);
    for (const { position } of enemies)
        expect(Math.hypot(position.x, position.y)).toBeLessThan(2.6);
    lost().forEach((now, i) => expect(now).toBeGreaterThan(before[i]!));
});

describe('Pas de Deux', () => {
    it('calls a partner who cuts what comes between them, and keeps her safe', async () => {
        const { moire, use, run, lost } = ballroom([[2, 0]]);
        await use(2, { aim: { x: 4, y: 0 } });
        await run(1);
        const [cut = 0] = lost();
        expect(cut).toBeGreaterThan(0);
        expect(moire.buffs['inStep']).toBeDefined();
        await run(10);
        expect(moire.buffs['inStep']).toBeUndefined();
    });

    it('rather dances with an ally', async () => {
        const { world, use } = ballroom([]);
        const friend = spawnActor(world, content, 'hexdealer', { x: 4, y: 0 });
        await use(2, { aim: { x: 4.5, y: 0 } });
        expect(world.ties).toMatchObject([{ kind: 'waltz', to: { actor: friend.id } }]);
        expect(friend.buffs['inStep']).toBeDefined();
    });
});

it('drops the whole dress at the Curtain Call, once for each ribbon worn', async () => {
    const { enemies, run, use, worn, events } = ballroom([[3, 0]]);
    await run(0.1);
    await use(3);
    expect(worn()).toBe(0);
    expect(enemies[0]!.buffs['immobilized']).toBeDefined();
    await run(1.5);
    expect(events.filter(({ type }) => type === 'hit')).toHaveLength(RIBBONS);
});

describe('Glissade', () => {
    it('can be taken back', async () => {
        const { moire, use } = ballroom([]);
        const ahead = { move: { x: 0, y: 1 } };
        await use('dodge', { ...ahead });
        const { y } = moire.position;
        expect(y).toBeGreaterThan(5);
        await use('dodge');
        expect(Math.hypot(moire.position.x, moire.position.y)).toBeLessThan(0.3);
    });

    it('stays where it went when it is too late', async () => {
        const { moire, run, use } = ballroom([]);
        await use('dodge');
        await run(1.6);
        const { x } = moire.position;
        await use('dodge');
        expect(moire.position.x).toBeGreaterThanOrEqual(x);
    });
});
