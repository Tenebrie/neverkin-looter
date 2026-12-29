import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import { describeAffix } from '../client/statText.ts';
import type { ActorDef } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getStats } from '../sim/stats.ts';
import { listWornAffixes } from '../sim/wornAffixes.ts';
import { defineImplicit, defineOutfit } from './defineOutfit.ts';
import { content } from './gameContent.ts';

const withImplicit = Object.entries<ItemDef>(content.items).flatMap(([kind, { implicit }]) =>
    implicit ? [{ kind, implicit }] : [],
);

describe('the implicits', () => {
    it('are the ones that pieces have, and no affix goes by the same id', () => {
        const ids = withImplicit.map(({ implicit }) => implicit.id);
        expect([...new Set(ids)].toSorted()).toEqual(Object.keys(content.implicits).toSorted());
        expect(ids.filter((id) => Object.hasOwn(content.affixes, id))).toEqual([]);
    });

    it.each(withImplicit)('of $kind says what it does, in words that exist', (one) => {
        const { kind, implicit } = one;
        const lines = describeAffix(content, { id: 1, kind }, implicit).map(({ text }) => text);
        expect(lines.length).toBeGreaterThan(0);
        expect(lines.filter((line) => line.endsWith('.'))).toEqual([]);
        const keywords = getKeywords(content);
        const words = lines.flatMap(listMarkedWords);
        expect(words.filter((word) => !getKeyword(keywords, word))).toEqual([]);
    });
});

it('is on the pieces that have one, each with its own number of them', () => {
    const { items, implicits } = defineOutfit({
        ...{ name: 'Tailor’s', look: '', stats: { armor: 10 } },
        pieces: {
            thimbles: {
                ...{ name: 'Thimbles', wornOn: 'hands', alt: '' },
                implicit: defineImplicit({
                    ...{ pieces: 4, value: 7 },
                    stats: (value) => ({ armor: value }),
                }),
            },
            hat: {
                ...{ name: 'Hat', wornOn: 'head', alt: '' },
                implicit: defineImplicit({ pieces: 1, value: 0, describe: () => 'Look good' }),
            },
            coat: { name: 'Coat', wornOn: 'torso', alt: '' },
        },
    });
    expect(items.thimbles).toMatchObject({
        outfit: 'Tailor’s',
        implicit: { id: 'thimbles', value: 7 },
    });
    expect(items.coat).toMatchObject({ outfit: 'Tailor’s' });
    expect(items.coat.implicit).toBeUndefined();
    expect(implicits).toMatchObject({
        thimbles: { name: 'Tailor’s Thimbles', pieces: 4 },
        hat: { name: 'Tailor’s Hat', pieces: 1 },
    });
});

/** Dressed in these, which need no level here, with whatever is in the main hand. */
const dress = (kinds: Record<string, string>) => ({
    bag: [],
    worn: Object.fromEntries(
        Object.entries(kinds).map(([slot, kind], index) => [slot, { id: 900 + index, kind }]),
    ),
});
const KNIFE = { mainHand: 'knife' };
const items = {
    ...content.items,
    knife: {
        ...{ name: 'Knife', icon: '', shape: ['#'], wornOn: 'weapon' },
        weapon: { kind: 'sword', fights: 'melee', power: 'attack', damage: { min: 10, max: 10 } },
    } as const satisfies ItemDef,
};

describe('Welder’s', () => {
    const { content, spawn } = createSmallFight({ items });
    const damageIn = (kind: string, kinds: Record<string, string>) => {
        const fighter = spawn(kind, [0, 0]);
        fighter.inventory = dress(kinds);
        return getStats(content, fighter).attackDamage;
    };
    const { value: gauntlets } = items.weldersGauntlets.implicit!;
    const twoOthers = { head: 'weldersMask', torso: 'weldersApron' };

    it('add attack damage for bare hands, beside two others', () => {
        const bare = damageIn('dancer', {});
        const set = { ...twoOthers, hands: 'weldersGauntlets' };
        expect(damageIn('dancer', set)).toBe(bare + gauntlets);
        expect(damageIn('dancer', { ...set, ...KNIFE })).toBe(bare);
        expect(damageIn('dancer', { hands: set.hands, head: set.head })).toBe(bare);
    });

    it('give as much on boots, and half on each pair of hooves, so everyone gets the same', () => {
        const all = { ...twoOthers, hands: 'weldersGauntlets' };
        const caps = 'weldersHoofCaps';
        const [ofDancer, ofWarden] = [damageIn('dancer', {}), damageIn('warden', {})];
        expect(damageIn('dancer', { ...all, feet: 'weldersBoots' })).toBe(ofDancer + 2 * gauntlets);
        expect(damageIn('warden', { ...twoOthers, frontHooves: caps })).toBe(
            ofWarden + gauntlets / 2,
        );
        expect(damageIn('warden', { ...all, frontHooves: caps, hindHooves: caps })).toBe(
            ofWarden + 2 * gauntlets,
        );
    });
});

describe('Beekeeper’s Veil', () => {
    const set = { head: 'beekeepersVeil', torso: 'beekeepersCoat', waist: 'beekeepersSmokerBelt' };
    const boxer: ActorDef = {
        ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 50, maxHealth: 1000 },
        skills: ['prod'],
        think: (_world, _content, { position }) => ({
            ...{ move: { x: 0, y: 0 }, aim: { x: position.x - 1, y: 0 }, skill: 0 },
        }),
    };
    /** Stands still while something hits them once, and says what that did to it. */
    const takeHit = async (kinds: Record<string, string>) => {
        const fight = createSmallFight({
            items,
            actors: { boxer },
            skills: {
                prod: {
                    ...{ windup: 0.1, recovery: 5, moveFactor: 0 },
                    area: { range: 3, arc: Math.PI },
                    execute(ctx) {
                        for (const target of ctx.targets()) void ctx.damage(target, 1);
                    },
                },
            },
        });
        const dancer = fight.spawn('dancer', [0, 0]);
        dancer.inventory = dress({ ...kinds, ...KNIFE });
        fight.control(dancer, () => ({}));
        const foe = fight.spawn('boxer', [1.5, 0]);
        const isHit = () => fight.events.some((one) => one.type === 'hit');
        expect(await fight.run(2, isHit)).toBe(true);
        return {
            toxin: foe.buffs['toxin']?.stacks ?? 0,
            lost: boxer.maxHealth - foe.health,
            bursts: fight.events.filter((one) => one.type === 'explosion').length,
        };
    };

    it('stings whoever hits its wearer: buildup, seen for a moment, and no damage', async () => {
        const { toxin, lost, bursts } = await takeHit(set);
        // 15% for a plain hit, whatever the weapon.
        expect(toxin).toBeCloseTo(15 * items.beekeepersVeil.implicit!.value);
        expect([lost, bursts]).toEqual([0, 1]);
    });

    it('stings nobody without two others', async () => {
        const { toxin, bursts } = await takeHit({ head: set.head, torso: set.torso });
        expect([toxin, bursts]).toEqual([0, 0]);
    });
});

describe('Tidewarden’s Lantern Belt', () => {
    const three = { head: 'tidewardensCap', torso: 'tidewardensCoat', hands: 'tidewardensGloves' };
    const set = { ...three, waist: 'tidewardensLanternBelt' };
    const idler: ActorDef = {
        ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 50, maxHealth: 1000 },
        skills: [],
    };
    const { value: radius } = items.tidewardensLanternBelt.implicit!;
    const isBlind = ({ buffs }: { buffs: object }) => 'blinded' in buffs;

    it('blinds enemies as they come near, and lets go of them soon after', async () => {
        const fight = createSmallFight({ items, actors: { idler } });
        const wearer = fight.spawn('dancer', [0, 0]);
        fight.control(wearer, () => ({}));
        const [near, far] = [fight.spawn('idler', [radius, 0]), fight.spawn('idler', [9, 0])];
        const friend = fight.spawn('bystander', [0, 1]);
        wearer.inventory = dress(three);
        await fight.run(1);
        expect(isBlind(near)).toBe(false);
        wearer.inventory = dress(set);
        await fight.run(1);
        expect([near, far, friend, wearer].map(isBlind)).toEqual([true, false, false, false]);
        // It shines for as long as it blinds.
        const listed = () =>
            listWornAffixes(fight.content, wearer).map(({ def }) => def.vfx?.light);
        expect(listed()).toEqual([expect.objectContaining({ range: 18 })]);
        // A piece comes off in the middle of it.
        wearer.inventory = dress({ head: set.head, torso: set.torso, waist: set.waist });
        expect(listed()).toEqual([]);
        await fight.run(1.3);
        expect(isBlind(near)).toBe(false);
    });
});
