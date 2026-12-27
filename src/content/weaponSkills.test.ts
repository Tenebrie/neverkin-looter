import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ItemDef, SkillDef } from '../sim/api.ts';
import { getSkillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { restoreInventory } from '../sim/savedGame.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getSkillIn } from '../sim/skills.ts';
import { getVariations } from '../sim/skillVariations.ts';
import { getHeldInTurn, getWeaponSpeed } from '../sim/stats.ts';
import type { SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { aerialVolley } from './skills/aerialVolley.ts';

const skills: Readonly<Record<string, SkillDef>> = content.skills;

it('has a weapon in every item for the hands, and in no other', () => {
    for (const [kind, { wornOn, weapon }] of Object.entries<ItemDef>(content.items))
        expect(weapon !== undefined, kind).toBe(wornOn === 'weapon');
});

it('has variations that exist, need another weapon, and belong to one skill each', () => {
    const listed = Object.values(skills).flatMap(({ variations = [] }) => variations);
    expect(new Set(listed).size).toBe(listed.length);
    for (const [name, { variations = [] }] of Object.entries(skills)) {
        const needs = [name, ...variations].map((one) => getSkillDef(content, one).needs);
        expect(new Set(needs).size, name).toBe(needs.length);
        for (const one of variations) expect(skills[one]?.variations, one).toBeUndefined();
    }
});

/** A Warden with this in both hands, and what happens as she uses her skills. */
function setup(kind: string, body = 'cervitaur', offHand = kind) {
    // Numbers of its own, so that balance changes don't matter here.
    const values = { damage: 1, sap: 1, width: 0.3, beside: 0.5, radius: 1.2 };
    const fixed = {
        ...content,
        skills: { ...content.skills, aerialVolley: { ...aerialVolley, values } },
    };
    const world = createWorld(1);
    const simulation = createSimulation(fixed, world, strictHost);
    const player = spawnActor(world, fixed, 'warden', { x: 0, y: 0 }, { body });
    const item = { id: 900, kind };
    player.inventory = { bag: [], worn: { mainHand: item, offHand: { id: 901, kind: offHand } } };
    const run = async (ticks: number, skill?: SkillSlot) => {
        const events: SimEvent[] = [];
        for (let tick = 0; tick < ticks; tick++) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
            const asked = tick === 0 && skill !== undefined ? { ...input, skill } : input;
            events.push(...(await simulation.step(new Map([[player.id, asked]]))));
        }
        return events;
    };
    const addDummy = (x: number, y = 0) => spawnActor(world, fixed, 'targetDummy', { x, y });
    return { player, run, addDummy };
}

it('shoots a thorn at the first enemy in line, and no further than its range', async () => {
    const { player, run, addDummy } = setup('lightningStaff');
    expect(getSkillIn(content, player, 0)).toBe('aerialVolley');
    addDummy(7);
    const first = addDummy(4);
    addDummy(3, 3);
    const struck = (events: SimEvent[]) =>
        events.flatMap((event) => (event.type === 'hit' ? [event.target] : []));
    expect(struck(await run(60, 0))).toEqual([first.id]);

    const far = setup('lightningStaff');
    far.addDummy(aerialVolley.area.range + 3);
    expect(struck(await far.run(60, 0))).toEqual([]);
});

it('strikes and shoots in turns with a sword in one hand and a pistol in the other', async () => {
    const { player, run, addDummy } = setup('harbourCutlass', 'human', 'flarePistol');
    addDummy(2.5);
    const used: string[] = [];
    for (let press = 0; press < 7; press++)
        for (const event of await run(60, 0))
            if (event.type === 'skill' && event.actor === player.id) used.push(event.skill);
    expect(used).toEqual([
        ...['aerialCut', 'aerialVolley', 'aerialSlamFinish'],
        ...['aerialVolley', 'aerialCut', 'aerialVolleyFinish'],
        'aerialCut',
    ]);

    // Both are in use, so she is as fast as with two of a kind.
    const speedOf = (main: string, off: string) =>
        getWeaponSpeed(content, setup(main, 'human', off).player, 'aerialCut');
    const [swords, pistols] = [
        speedOf('harbourCutlass', 'harbourCutlass'),
        getWeaponSpeed(content, setup('flarePistol', 'human').player, 'aerialVolley'),
    ];
    expect(speedOf('harbourCutlass', 'flarePistol')).toBeCloseTo((swords + pistols) / 2);
});

it.each(['ashSpear', 'harbourCutlass', 'flarePistol', 'lightningStaff'])(
    'lets a human Warden with %s use every skill',
    async (kind) => {
        const { player, run, addDummy } = setup(kind, 'human');
        addDummy(2.5);
        const slots = ['secondary', 'dodge', ...content.classes.warden.skills.keys()] as const;
        const used: string[] = [];
        for (const slot of slots) {
            player.position = { x: 0, y: 0 };
            player.experience = 1e6;
            player.buffs = { sap: { stacks: 100, ticksLeft: Infinity, source: player.id } };
            for (const event of await run(150, slot))
                if (event.type === 'skill' && event.actor === player.id) used.push(event.skill);
        }
        const expected = slots.map((slot) => getSkillIn(content, player, slot));
        expect(used).toEqual(expect.arrayContaining(expected));
    },
);

it('thrusts with every weapon that has a point, and swings all others and bare fists', () => {
    const melee = Object.entries<ItemDef>(content.items).filter(
        ([, { weapon }]) => weapon && weapon.fights !== 'ranged',
    );
    expect(melee.length).toBeGreaterThan(5);
    for (const [kind, { weapon }] of melee) {
        const { strikes } = content.weaponKinds[weapon?.kind as keyof typeof content.weaponKinds];
        expect(getSkillIn(content, setup(kind).player, 0), kind).toBe(
            strikes === 'point' ? 'aerialSlam' : 'aerialCut',
        );
    }
    const { player } = setup('harbourCutlass');
    player.inventory = { bag: [], worn: {} };
    expect(getSkillIn(content, player, 0)).toBe('aerialCut');
});

it('takes turns between a thrust and a swing with a sword and a rapier, each with its own weapon', async () => {
    for (const [main, off] of [
        ['harbourCutlass', 'fencingFoil'],
        ['fencingFoil', 'harbourCutlass'],
    ] as const) {
        const { player, run } = setup(main, 'human', off);
        const used: string[] = [];
        for (let press = 0; press < 5; press++)
            for (const event of await run(60, 0)) {
                if (event.type !== 'skill' || event.actor !== player.id) continue;
                const held = getHeldInTurn(content, player, event.skill, press);
                used.push(`${event.skill} ${held?.weapon.kind}`);
            }
        const [cut, thrust] = ['aerialCut sword', 'aerialSlam rapier'];
        const [first, second] = main === 'harbourCutlass' ? [cut, thrust] : [thrust, cut];
        const slam = `aerialSlamFinish ${first?.split(' ')[1]}`;
        expect(used).toEqual([first, second, slam, second, first]);
    }
});

it('swings wide and thrusts far, for the same damage at the same pace', async () => {
    const { aerialCut, aerialSlam } = content.skills;
    const pace = ({ windup, recovery, values }: SkillDef) => ({ windup, recovery, values });
    expect(pace(aerialCut)).toEqual(pace(aerialSlam));
    const hits = async (kind: string) => {
        const { run, addDummy } = setup(kind);
        const [beside, far] = [addDummy(1.7, 1.7), addDummy(4.4)];
        const struck = (await run(60, 0)).flatMap((event) =>
            event.type === 'hit' ? [event.target] : [],
        );
        return [beside, far].map(({ id }) => struck.includes(id));
    };
    expect(await hits('harbourCutlass')).toEqual([true, false]);
    expect(await hits('ashSpear')).toEqual([false, true]);
});

it('gives a Warden from an old save her spear, and with it the skill she had', () => {
    const saved = [{ kind: 'ashSpear', worn: ['mainHand', 'offHand'] }];
    const { inventory, left, unknown } = restoreInventory(
        content,
        content.bodies.cervitaur,
        saved,
        () => 1,
    );
    expect([left, unknown]).toEqual([[], []]);
    const listed = content.classes.warden.skills[0] ?? '';
    expect(getSkillIn(content, { kind: 'warden', inventory }, 0)).toBe(listed);
    expect(getVariations(content, listed)).toEqual(['aerialSlam', 'aerialCut', 'aerialVolley']);
});
