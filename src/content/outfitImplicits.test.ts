import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import { describeAffix } from '../client/statText.ts';
import { createLastingEffects } from '../client/view/lastingEffects.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { ActorDef } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getImplicit } from '../sim/items.ts';
import { getStats } from '../sim/stats.ts';
import { listWornAffixes } from '../sim/wornAffixes.ts';
import { defineImplicit, defineOutfit } from './defineOutfit.ts';
import { content } from './gameContent.ts';
import { burstStars, STAR_COUNT } from './orbitingStars.ts';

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
                    ...{ pieces: 4, value: 7, isFlat: true },
                    stats: (value) => ({ armor: value }),
                }),
            },
            hat: {
                ...{ name: 'Hat', wornOn: 'head', alt: '' },
                implicit: defineImplicit({
                    ...{ pieces: 1, value: 0, isFlat: false, describe: () => 'Look good' },
                }),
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

it('is worth more on a higher item level if it is a flat amount, as power is, and only then', () => {
    const { items } = defineOutfit({
        ...{ name: 'Tailor’s', look: '', stats: { armor: 10 } },
        pieces: {
            pins: {
                ...{ name: 'Pins', wornOn: 'hands', alt: '' },
                implicit: defineImplicit({ pieces: 1, value: 20, isFlat: true }),
            },
            tape: {
                ...{ name: 'Tape', wornOn: 'waist', alt: '' },
                implicit: defineImplicit({ pieces: 1, value: 20, isFlat: false }),
            },
        },
    });
    const from = 8;
    const later = { pins: { ...items.pins, dropLevels: { from } }, tape: items.tape };
    const read = (kind: string, level?: number) =>
        getImplicit({ items: later }, { kind, ...(level !== undefined && { level }) })?.value;
    // As much as it says from where it drops on, twice that 10 levels later, and never less.
    expect([undefined, 3, from, from + 5, from + 10].map((level) => read('pins', level))).toEqual([
        20, 20, 20, 28, 40,
    ]);
    expect([undefined, 1, 40].map((level) => read('tape', level))).toEqual([20, 20, 20]);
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

describe('Diver’s Helmet', () => {
    const three = { torso: 'diversSuit', hands: 'diversGauntlets', waist: 'diversWeightBelt' };
    const set = { ...three, head: 'diversHelmet' };
    const { value: perSecond } = items.diversHelmet.implicit!;
    const idler: ActorDef = {
        ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 50, maxHealth: 1000 },
        skills: [],
    };
    const actors = {
        idler,
        chief: { ...idler, title: 'Chief' },
        weakling: { ...idler, maxHealth: 12 },
    };
    /** What tells of every kill of whoever wears it. */
    const kills: number[] = [];
    const trophy = defineOutfit({
        ...{ name: 'Hunter’s', look: '', stats: { armor: 1 } },
        pieces: {
            trophy: {
                ...{ name: 'Trophy', wornOn: 'back', alt: '' },
                implicit: defineImplicit({
                    ...{ pieces: 1, value: 0, isFlat: false, describe: () => 'Tell' },
                    react: { kill: (_ctx, { target }) => void kills.push(target.id) },
                }),
            },
        },
    });
    const start = (kinds: Record<string, string>) => {
        const fight = createSmallFight({
            items: { ...items, ...trophy.items },
            implicits: { ...content.implicits, ...trophy.implicits },
            actors,
        });
        const wearer = fight.spawn('dancer', [0, 0]);
        fight.control(wearer, () => ({}));
        wearer.inventory = dress(kinds);
        return { ...fight, wearer };
    };
    const isOut = ({ buffs }: { buffs: object }) => 'suffocating' in buffs;

    it('takes the air from enemies nearby in 4 s, and then a little health every second', async () => {
        const { spawn, run, wearer } = start(set);
        const [near, far] = [spawn('idler', [5, 0]), spawn('idler', [12, 0])];
        const friend = spawn('bystander', [0, 1]);
        await run(3.5);
        expect([isOut(near), near.health]).toEqual([false, 1000]);
        await run(1);
        expect([near, far, friend, wearer].map(isOut)).toEqual([true, false, false, false]);
        const before = near.health;
        await run(4);
        // The same for each of them, and never more for having been there longer.
        expect(before - near.health).toBeCloseTo(4 * perSecond, 0);
        expect(far.health).toBe(1000);
    });

    it('takes twice as long for those with a title', async () => {
        const { spawn, run } = start(set);
        const chief = spawn('chief', [3, 0]);
        await run(7);
        expect(isOut(chief)).toBe(false);
        await run(1.6);
        expect(isOut(chief)).toBe(true);
    });

    it('lets them breathe again once they are away', async () => {
        const { spawn, run } = start(set);
        const [half, out] = [spawn('idler', [3, 0]), spawn('idler', [-3, 0])];
        await run(2);
        half.position.x = 20;
        await run(0.4);
        const kept = half.buffs['suffocation']?.stacks ?? 0;
        expect(kept).toBeGreaterThan(30);
        await run(1.5);
        expect(half.buffs['suffocation']?.stacks ?? 0).toBeLessThan(kept);
        await run(3);
        expect('suffocation' in half.buffs).toBe(false);
        expect(isOut(out)).toBe(true);
        out.position.x = -20;
        await run(1);
        expect(isOut(out)).toBe(true);
        await run(1);
        expect(isOut(out)).toBe(false);
        const { health } = out;
        await run(2);
        expect(out.health).toBe(health);
    });

    it('ends with a piece that comes off in the middle, and needs all four', async () => {
        const { spawn, run, wearer, content } = start(set);
        const look = () => listWornAffixes(content, wearer).map(({ def }) => def.vfx?.look);
        const foe = spawn('idler', [3, 0]);
        await run(5);
        expect([isOut(foe), look()]).toEqual([true, ['underwater']]);
        wearer.inventory = dress(three);
        expect(look()).toEqual([]);
        await run(2);
        expect(isOut(foe)).toBe(false);
        await run(6);
        expect('suffocation' in foe.buffs).toBe(false);
    });

    it('kills in the name of its wearer', async () => {
        const { spawn, run } = start({ ...set, back: 'trophy' });
        const foe = spawn('weakling', [3, 0]);
        await run(9);
        expect(foe.health).toBeLessThanOrEqual(0);
        expect(kills).toEqual([foe.id]);
    });

    it('of two wearers takes the air twice as fast, but no more health', async () => {
        const { spawn, run, control } = start(set);
        const other = spawn('dancer', [0, 2]);
        other.inventory = dress(set);
        control(other, () => ({}));
        const foe = spawn('idler', [3, 0]);
        await run(2.6);
        expect(isOut(foe)).toBe(true);
        const before = foe.health;
        await run(4);
        expect(before - foe.health).toBeCloseTo(4 * perSecond, 0);
    });
});

describe('Stargazer’s Hoof Rings', () => {
    const { content, spawn } = createSmallFight({ items });
    const rings = 'stargazersHoofRings';
    const three = { head: 'stargazersOrrery', torso: 'stargazersMantle' };
    /** The marks that its wearer has, by the slots that they come from. */
    const listMarks = (kinds: Record<string, string>) => {
        const warden = spawn('warden', [0, 0]);
        warden.inventory = dress(kinds);
        const lasting = createLastingEffects(content, () => 1);
        return lasting
            .view(new Map([[warden.id, warden]]), 0)
            .filter(({ style, user }) => style === 'starSteps' && user === warden.id)
            .map(({ slot }) => slot);
    };

    it('leave stars from each pair of hooves that has them, with 4 pieces', () => {
        const [gloves, belt] = ['stargazersGloves', 'stargazersAstrolabeBelt'];
        const both = { frontHooves: rings, hindHooves: rings };
        expect(listMarks({ ...three, hands: gloves, frontHooves: rings })).toEqual(['frontHooves']);
        expect(listMarks({ ...three, waist: belt, hindHooves: rings })).toEqual(['hindHooves']);
        // Each pair is a piece.
        expect(listMarks({ ...three, ...both })).toEqual(['frontHooves', 'hindHooves']);
        expect(listMarks({ ...three, frontHooves: rings })).toEqual([]);
    });
});

describe('Stargazer’s Orrery', () => {
    const three = {
        ...{ torso: 'stargazersMantle', hands: 'stargazersGloves' },
        waist: 'stargazersAstrolabeBelt',
    };
    const set = { ...three, head: 'stargazersOrrery' };
    const { value: damage } = items.stargazersOrrery.implicit!;
    const idler: ActorDef = {
        ...{ team: 'monsters', radius: 0.4, moveSpeed: 0, acceleration: 50, maxHealth: 1e5 },
        skills: [],
    };
    const start = (kinds: Record<string, string>) => {
        const fight = createSmallFight({ items, actors: { idler } });
        const wearer = fight.spawn('dancer', [0, 0]);
        fight.control(wearer, () => ({}));
        wearer.inventory = dress(kinds);
        const bursts = () =>
            fight.events.flatMap((one) => (one.type === 'explosion' ? [one.position] : []));
        const listStars = () =>
            createLastingEffects(fight.content, () => 1)
                .view(new Map([[wearer.id, wearer]]), fight.world.tick)
                .filter(({ style }) => style === 'orbitingStar')
                .map(({ position }) => position);
        return { ...fight, wearer, bursts, listStars };
    };

    it('has stars at two distances around its wearer, none in step with another', async () => {
        const { run, wearer, listStars } = start(set);
        const measure = () => {
            const { x, y } = wearer.position;
            return listStars().map((at) => ({
                far: Math.hypot(at.x - x, at.y - y),
                angle: Math.atan2(at.y - y, at.x - x),
            }));
        };
        const before = measure();
        expect(before).toHaveLength(STAR_COUNT);
        expect(before.filter(({ far }) => far < 1.8)).toHaveLength(2);
        expect(before.every(({ far }) => far > 1 && far < 2.8)).toBe(true);
        await run(1);
        const turned = measure().map(({ angle }, index) => {
            const by = angle - (before[index]?.angle ?? 0);
            return Math.round(((by + 2 * Math.PI) % (2 * Math.PI)) * 1000);
        });
        expect(new Set(turned).size).toBe(STAR_COUNT);
    });

    it('bursts at whoever touches a star, right where it is seen, and hurts all around', async () => {
        const { run, spawn, bursts, listStars, wearer } = start(set);
        const friend = spawn('bystander', [0, 1.4]);
        const far = spawn('idler', [6, 0]);
        await run(4);
        expect(bursts()).toEqual([]);
        const [star] = listStars();
        const near = [0, 0.7].map((aside) => spawn('idler', [star!.x + aside, star!.y]));
        await run(1 / 60);
        expect(bursts()).toHaveLength(1);
        expect(bursts()[0]!.x).toBeCloseTo(star!.x, 1);
        expect(bursts()[0]!.y).toBeCloseTo(star!.y, 1);
        expect(near.map(({ health }) => 1e5 - health)).toEqual([damage, damage]);
        expect([far.health, friend.health]).toEqual([1e5, 1000]);
        expect(wearer.health).toBeGreaterThan(0);
        expect(listStars()).toHaveLength(STAR_COUNT - 1);
    });

    it('has stars come back one after another, also if all of them burst at once', async () => {
        const { run, wearer, listStars, content } = start(set);
        for (const burst of Object.keys(burstStars)) giveBuff(content, wearer, burst, wearer.id);
        const counts = [listStars().length];
        for (let step = 0; step < 60; step++) {
            await run(0.1);
            counts.push(listStars().length);
        }
        expect(counts.filter((count, index) => count !== counts[index - 1])).toEqual([
            0, 1, 2, 3, 4, 5,
        ]);
    });

    it('needs four pieces, and ends with one that comes off', async () => {
        const { run, spawn, wearer, bursts, listStars } = start(set);
        spawn('idler', [1.4, 0]);
        await run(6);
        const { length } = bursts();
        expect(length).toBeGreaterThan(0);
        wearer.inventory = dress(three);
        expect(listStars()).toEqual([]);
        await run(6);
        expect(bursts()).toHaveLength(length);
    });
});
