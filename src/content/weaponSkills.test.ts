import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ItemDef, SkillDef } from '../sim/api.ts';
import { getSkillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { restoreInventory } from '../sim/savedGame.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getSkillIn, getVariations } from '../sim/skills.ts';
import type { SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { thornShot } from './skills/thornShot.ts';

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

/** A Sentinel with this in both hands, and what happens as she uses her skills. */
function setup(kind: string, body = 'cervitaur') {
    // Numbers of its own, so that balance changes don't matter here.
    const values = { damage: 1, width: 0.3 };
    const fixed = {
        ...content,
        skills: { ...content.skills, thornShot: { ...thornShot, values } },
    };
    const world = createWorld(1);
    const simulation = createSimulation(fixed, world, strictHost);
    const player = spawnActor(world, fixed, 'sentinel', { x: 0, y: 0 }, { body });
    const item = { id: 900, kind };
    player.inventory = { bag: [], worn: { mainHand: item, offHand: item } };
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
    expect(getSkillIn(content, player, 0)).toBe('thornShot');
    addDummy(7);
    const first = addDummy(4);
    addDummy(3, 3);
    const struck = (events: SimEvent[]) =>
        events.flatMap((event) => (event.type === 'hit' ? [event.target] : []));
    expect(struck(await run(60, 0))).toEqual([first.id]);

    const far = setup('lightningStaff');
    far.addDummy(thornShot.area.range + 3);
    expect(struck(await far.run(60, 0))).toEqual([]);
});

it.each(['pinned', 'immobilized'])('gets sap from a thorn in someone %s', async (held) => {
    const sapAfter = async (buffs: Record<string, number>) => {
        const { player, run, addDummy } = setup('flarePistol');
        const dummy = addDummy(4);
        for (const [buff, stacks] of Object.entries(buffs))
            dummy.buffs = { ...dummy.buffs, [buff]: { stacks, ticksLeft: 600, source: 0 } };
        await run(60, 0);
        return player.buffs.sap?.stacks ?? 0;
    };
    // It also rises by itself, the same both times.
    expect(await sapAfter({ [held]: 1 })).toBe((await sapAfter({})) + 3);
});

it.each(['ashSpear', 'harbourCutlass', 'flarePistol', 'lightningStaff'])(
    'lets a human Sentinel with %s use every skill',
    async (kind) => {
        const { player, run, addDummy } = setup(kind, 'human');
        addDummy(2.5);
        const slots = ['secondary', 'dodge', ...content.classes.sentinel.skills.keys()] as const;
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

it('gives a Sentinel from an old save her spear, and with it the skill she had', () => {
    const saved = [{ kind: 'ashSpear', worn: ['mainHand', 'offHand'] }];
    const { inventory, left, unknown } = restoreInventory(
        content,
        content.bodies.cervitaur,
        saved,
        () => 1,
    );
    expect([left, unknown]).toEqual([[], []]);
    const listed = content.classes.sentinel.skills[0] ?? '';
    expect(getSkillIn(content, { kind: 'sentinel', inventory }, 0)).toBe(listed);
    expect(getVariations(content, listed)).toEqual(['spearThrust', 'thornShot']);
});
