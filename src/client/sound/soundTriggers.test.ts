import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content, SkillDef } from '../../sim/content.ts';
import type { MementoDef } from '../../sim/crafting.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { BodyDef, ItemDef } from '../../sim/items.ts';
import type { RatModel } from '../../sim/models.ts';
import type { TilesetDef } from '../../sim/tileset.ts';
import type { SkillVfx } from '../../sim/vfx.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { DropView } from '../render/renderer.ts';
import { shownElement } from '../shownElement.ts';
import { CUES } from './cues.ts';
import type { HeardFrame } from './soundTriggers.ts';
import { createSoundTriggers } from './soundTriggers.ts';

const skill = (vfx: SkillVfx, more: Partial<SkillDef> = {}): SkillDef => ({
    ...{ vfx, windup: 0.1, recovery: 0.5, moveFactor: 1, area: { range: 3, arc: 1 } },
    execute() {},
    ...more,
});
const createSlot = (name: string, takes: string) => ({
    ...{ name, label: '', takes, at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
});
const createBody = (takes: string): BodyDef => ({
    slots: [createSlot(takes, takes)],
    size: { width: 2, height: 2 },
});
const createWeapon = (kind: string): ItemDef => ({
    ...{ name: kind, icon: '', wornOn: 'weapon', shape: ['#'] },
    weapon: { kind, fights: 'ranged', power: 'attack', damage: { min: 1, max: 1 } },
});
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const ratModel = { name: 'rat', color: 0, height: 1, length: 1 } as RatModel;
const content: Content = {
    room: {
        ...{ width: 90, height: 90 },
        decks: [
            { position: { x: 0, y: 0 }, width: 200, depth: 10, surface: 'metal' },
            // Partly under the other.
            { position: { x: 0, y: 10 }, width: 200, depth: 20, surface: 'wood' },
        ],
    },
    tilesets: { cave: { ground: { surface: 'stone' } } as TilesetDef },
    actors: {
        hero: { ...stats, team: 'players', body: createBody('feet') },
        deer: { ...stats, team: 'players', body: createBody('hooves') },
        gunner: { ...stats, team: 'players', body: createBody('weapon') },
        duelist: {
            ...{ ...stats, team: 'players' },
            body: {
                ...createBody('weapon'),
                slots: [createSlot('mainHand', 'weapon'), createSlot('offHand', 'weapon')],
            },
        },
        wolf: { ...stats, team: 'monsters' },
        rat: { ...stats, team: 'monsters', model: ratModel },
    },
    skills: {
        cut: skill({ cast: 'slash' }),
        chop: skill({ cast: 'slash' }, { windup: 0.5 }),
        box: skill({ trail: 'boxing', beat: 0.1, strike: { material: 'hoof' } }, { windup: 0.5 }),
        shoot: skill({ cast: 'thorn' }),
        hack: skill({ cast: 'slash' }, { scales: { damage: 'attack' }, windup: 0.5 }),
        kick: skill(
            { cast: 'kick', strike: { material: 'hoof', lands: 'slam' } },
            { scales: { damage: 'attack' } },
        ),
        cleave: skill(
            { cast: 'slash' },
            {
                ...{ scales: { damage: 'attack' }, windup: 0.5, twoWeapons: 'double' },
                ...{ needs: 'blade', variations: ['snipe'] },
            },
        ),
        snipe: skill(
            { cast: 'shot' },
            {
                ...{ scales: { damage: 'attack' }, windup: 0.5, twoWeapons: 'double' },
                needs: 'shot',
            },
        ),
        blastShot: skill({ cast: 'shot', explosion: 'burst' }, { scales: { damage: 'attack' } }),
        smite: skill({ cast: 'throw' }, { scales: { damage: 'spell' } }),
        shine: skill({ cast: 'nova' }),
        nurse: skill({ explosion: 'sapStrike' }),
        deal: skill({ cast: 'throw', flight: 'card' }),
        shuffle: skill({ cast: 'nova', sound: 'cardThrow' }),
        pound: skill({ pose: 'overhead', explosion: 'slam' }, { windup: 0.5 }),
        storm: skill({ explosion: 'lightning' }),
        roll: skill({ trail: 'afterimage' }, { dodges: 0.2 }),
        smash: skill({ windup: 'area', cast: 'slam' }, { windup: 1 }),
        spit: skill({ explosion: 'burst', isSudden: true }),
        scratch: skill({ windup: 'area', cast: 'claw' }, { windup: 0.4 }),
    },
    items: {
        pistol: createWeapon('handgun'),
        rod: createWeapon('staff'),
        sling: createWeapon('sling'),
        axe: createWeapon('axe'),
        globe: {
            ...{ name: 'Globe', icon: '', wornOn: [], shape: ['#'] },
            memento: { sound: 'shake' } as MementoDef,
        },
    },
    entities: { box: { sound: 'chest' }, sign: {} },
    buffs: { flames: { vfx: { sound: 'ignites' } }, sap: {} },
    weaponKinds: {
        handgun: { name: 'handgun', strikes: 'shot' },
        staff: { name: 'staff', strikes: 'magic' },
        axe: { name: 'axe', strikes: 'blade' },
    },
};

const plain = { candidates: ['a-1'], loudness: 0, pitch: 0, variation: 0, voices: 1 };
/** The game's cues, but with sounds of their own for blades, and for what magic hits. */
const cues = { ...CUES, bladeSwing: plain, bladeHit: plain, magicHit: plain, shotHit: plain };

const heard: string[] = [];
/** How much quieter than usual the quietest was, in dB. */
let softest = 0;
/** How much higher each was, in semitones. */
const notes: number[] = [];
/** Of the last one. */
let lasts: number | undefined;
/** What the last warning was about, and what has gone silent since. */
let about: string | undefined;
const hushed: string[] = [];
let triggers: ReturnType<typeof createSoundTriggers>;
let world: ReturnType<typeof createWorld>;
let self: Actor;
let friend: Actor;
let wolf: Actor;

const spawn = (kind: string, position: Vec2) => spawnActor(world, content, kind, position);

beforeEach(() => {
    softest = 0;
    hushed.length = 0;
    world = createWorld();
    self = spawn('hero', { x: 0, y: 0 });
    friend = spawn('hero', { x: 4, y: 0 });
    wolf = spawn('wolf', { x: 2, y: 0 });
    triggers = createSoundTriggers(
        content,
        (cue, importance, _position, tone = {}) => {
            softest = Math.max(softest, tone.softer ?? 0);
            notes.push(tone.note ?? 0);
            lasts = tone.lasts;
            about = tone.about;
            heard.push(`${cue} ${importance}`);
        },
        cues,
        (one) => hushed.push(one),
    );
});

/** What is heard in one frame. */
function hear(frame: Partial<HeardFrame>): string[] {
    heard.length = 0;
    notes.length = 0;
    const nothing = { events: [], drops: [], items: [], rift: null, riftsClosed: 0, time: 0 };
    triggers.update({ ...nothing, actors: world.actors, self: self.id, ...frame });
    return [...heard];
}
const hearEvents = (...events: SimEvent[]) => hear({ events });

const hit = (source: Actor, target: Actor, more: Partial<EventOf<'hit'>> = {}): SimEvent => ({
    ...{ type: 'hit', source: source.id, target: target.id, amount: 3, damageType: 'physical' },
    ...more,
});
const use = ({ id, kind, position }: Actor, name: string): SimEvent => ({
    ...{ type: 'skill', actor: id, kind, skill: name, position, facing: 0 },
});

describe('hits', () => {
    it('matter by who deals and who takes them', () => {
        expect(hearEvents(hit(self, wolf))).toEqual(['hit own']);
        expect(hearEvents(hit(friend, wolf))).toEqual(['hit friend']);
        expect(hearEvents(hit(wolf, friend))).toEqual(['hit rest']);
        expect(hearEvents(hit(wolf, self))).toEqual(['hit danger']);
    });

    it('crunch when critical, and crackle with static', () => {
        expect(hearEvents(hit(self, wolf, { critical: true }))).toEqual(['critical own']);
        const damageType = 'static';
        expect(hearEvents(hit(self, wolf, { damageType }))).toEqual(['zap own', 'hit own']);
        const strike = hit(self, wolf, { damageType, cause: 'strike' });
        expect(hearEvents(strike)).toEqual(['staticStrike own']);
        // Whoever only shares a hit isn't struck by a weapon.
        const shared = hit(self, wolf, { damageType, cause: 'shared', from: friend.id });
        expect(hearEvents(shared)).toEqual(['zap own']);
    });

    it('are wind when evaded, along with the hit if some of it lands', () => {
        expect(hearEvents(hit(wolf, self, { evaded: 2 }))).toEqual(['hit danger', 'evaded own']);
        const evade: SimEvent = { type: 'evade', source: wolf.id, target: self.id, amount: 5 };
        expect(hearEvents(evade)).toEqual(['evaded own']);
    });

    it('are heard on someone who has just gone', () => {
        hear({});
        world.actors = world.actors.filter((actor) => actor !== wolf);
        expect(hearEvents(hit(self, wolf))).toEqual(['hit own']);
        expect(hearEvents(hit(self, wolf))).toEqual([]);
    });
});

it('hears skills swing, dodge, or be conjured', () => {
    expect(hearEvents(use(self, 'cut'))).toEqual(['swing own']);
    expect(hearEvents(use(wolf, 'cut'))).toEqual(['swing rest']);
    expect(hearEvents(use(friend, 'roll'))).toEqual(['dodge friend']);
    expect(hearEvents(use(self, 'shine'))).toEqual(['conjure own']);
    expect(hearEvents(use(wolf, 'shine'))).toEqual([]);
});

it('hears sap that strikes someone land, warm and heavy', () => {
    const { id: source, kind, position } = self;
    const strike = {
        type: 'explosion',
        source,
        kind,
        skill: 'nurse',
        position,
        radius: 1,
    } as const;
    expect(hearEvents(strike)).toEqual(['lifeHitHeavy own']);
});

it('hears cards rather than the arm that throws them, and a sound of its own rather than magic', () => {
    expect(hearEvents(use(self, 'deal'))).toEqual(['cardThrow own']);
    expect(hearEvents(use(self, 'shuffle'))).toEqual(['cardThrow own']);
    // Nor as it winds up.
    self.action = { skill: 'deal', elapsed: 1, executed: false, aim: { x: 1, y: 0 } };
    expect(hear({})).toEqual([]);
    self.action = null;
});

it('hears a slam on the ground swing and land, whether it hits anyone or not', () => {
    self.action = { skill: 'pound', elapsed: 27, executed: false, aim: { x: 1, y: 0 } };
    expect(hear({})).toEqual(['swing own']);
    self.action.executed = true;
    const { id, kind, position } = self;
    const lands: SimEvent = {
        ...{ type: 'explosion', source: id, kind, skill: 'pound', position, radius: 2 },
    };
    expect(hearEvents(use(self, 'pound'), lands)).toEqual(['slam own']);
    self.action = null;
});

it('hears a swing just before it lands, and only once', () => {
    const wind = (elapsed: number, executed = false) => {
        self.action = { skill: 'chop', elapsed, executed, aim: { x: 1, y: 0 } };
    };
    wind(1);
    expect(hear({})).toEqual([]);
    wind(0.45 * TICK_RATE);
    expect(hear({})).toEqual(['swing own']);
    expect(hear({})).toEqual([]);
    wind(0.5 * TICK_RATE, true);
    expect(hearEvents(use(self, 'chop'), hit(self, wolf))).toEqual(['hit own']);
    // The next one is another.
    wind(0.45 * TICK_RATE);
    expect(hear({})).toEqual(['swing own']);
    self.action = null;
    expect(hear({})).toEqual([]);
});

it('hears each strike of a flurry swing, and then land if there is someone', () => {
    const goOn = (seconds: number, ...events: SimEvent[]) => {
        const elapsed = Math.round(seconds * TICK_RATE);
        self.action = { skill: 'box', elapsed, executed: seconds >= 0.5, aim: { x: 1, y: 0 } };
        return hear({ events });
    };
    // Each lands on a tenth, and swings a little before.
    expect(goOn(0.45)).toEqual(['hoofSwing own']);
    expect(goOn(0.5, hit(self, wolf))).toEqual(['hoofHit own']);
    expect(goOn(0.52)).toEqual(['hoofSwing own']);
    expect(goOn(0.6, hit(self, wolf))).toEqual(['hoofHit own']);
    expect(goOn(0.62)).toEqual(['hoofSwing own']);
    expect(goOn(0.7)).toEqual([]);
    expect(goOn(0.72)).toEqual(['hoofSwing own']);
});

it('hears shots by the weapon that they come from', () => {
    const gunner = spawn('gunner', { x: 0, y: 0 });
    const shootWith = (kind: string) => {
        gunner.inventory = { bag: [], worn: { weapon: { id: 900, kind } } };
        return hearEvents(use(gunner, 'shoot'));
    };
    expect(shootWith('pistol')).toEqual(['shotSwing friend']);
    expect(shootWith('rod')).toEqual(['magicSwing friend']);
    expect(shootWith('sling')).toEqual(['swing friend']);
});

describe('what strikes', () => {
    let gunner: Actor;
    beforeEach(() => (gunner = spawn('gunner', { x: 0, y: 0 })));
    /** What is heard of a skill as it is used, and as it hits. */
    const strikeWith = (kind: string, name: string, more: Partial<EventOf<'hit'>> = {}) => {
        gunner.inventory = { bag: [], worn: { weapon: { id: 900, kind } } };
        gunner.action = { skill: name, elapsed: 40, executed: true, aim: { x: 1, y: 0 } };
        return hearEvents(use(gunner, name), hit(gunner, wolf, more));
    };

    it('is the weapon in use, both as it swings and as it hits', () => {
        expect(strikeWith('axe', 'hack')).toEqual(['bladeSwing friend', 'bladeHit friend']);
        expect(strikeWith('rod', 'shoot')).toEqual(['magicSwing friend', 'magicHit friend']);
        // Without a material, and so with the sounds for any.
        expect(strikeWith('sling', 'hack')).toEqual(['swing friend', 'hit friend']);
    });

    it('is what the skill says instead, and how hard, also when critical', () => {
        expect(strikeWith('axe', 'kick')).toEqual(['hoofSwing friend', 'hoofSlam friend']);
        const critical = strikeWith('axe', 'kick', { critical: true });
        expect(critical).toEqual(['hoofSwing friend', 'critical friend', 'hoofSlam friend']);
        expect(strikeWith('axe', 'hack', { critical: true })).toEqual([
            'bladeSwing friend',
            'critical friend',
        ]);
    });

    it('is not the weapon for a skill that does without, nor does a gun go off when swung', () => {
        expect(strikeWith('axe', 'smite')).toEqual(['swing friend', 'hit friend']);
        expect(strikeWith('pistol', 'smite')).toEqual(['swing friend', 'hit friend']);
        expect(strikeWith('pistol', 'hack')).toEqual(['swing friend', 'shotHit friend']);
    });

    it('is that of either hand when both strike at once, each heard once', () => {
        const duelist = spawn('duelist', { x: 4, y: 0 });
        const strike = (main: string, off: string, skills: readonly string[]) => {
            const worn = { mainHand: { id: 900, kind: main }, offHand: { id: 901, kind: off } };
            duelist.inventory = { bag: [], worn };
            const [skill = ''] = skills;
            duelist.action = { skill, elapsed: 28, executed: false, aim: { x: 1, y: 0 } };
            const before = hear({});
            duelist.action = { ...duelist.action, elapsed: 30, executed: true };
            const events = skills.flatMap((name, hand) => [
                { ...use(duelist, name), hand } as SimEvent,
                hit(duelist, wolf, { hand }),
            ]);
            const after = hearEvents(...events);
            duelist.action = null;
            hear({});
            return [before, after];
        };
        expect(strike('axe', 'axe', ['cleave', 'cleave'])).toEqual([
            ['bladeSwing friend', 'bladeSwing friend'],
            ['bladeHit friend', 'bladeHit friend'],
        ]);
        const [before, after] = strike('axe', 'pistol', ['cleave', 'snipe']);
        expect(before).toEqual(['bladeSwing friend']);
        expect(after).toContain('bladeHit friend');
        expect(after).toContain('shotHit friend');
        expect(after).toHaveLength(3);
    });

    it('is heard just before it lands, too', () => {
        gunner.inventory = { bag: [], worn: { weapon: { id: 900, kind: 'axe' } } };
        gunner.action = {
            ...{ skill: 'hack', elapsed: 0.45 * TICK_RATE, executed: false },
            aim: { x: 1, y: 0 },
        };
        expect(hear({})).toEqual(['bladeSwing friend']);
    });
});

describe('an element', () => {
    let gunner: Actor;
    beforeEach(() => {
        gunner = spawn('gunner', { x: 0, y: 0 });
        gunner.inventory = { bag: [], worn: { weapon: { id: 900, kind: 'pistol' } } };
    });
    afterEach(() => shownElement.show(undefined));
    const hold = (kind: string) => {
        gunner.inventory = { bag: [], worn: { weapon: { id: 900, kind } } };
    };

    it('is heard above the weapon that fires it', () => {
        shownElement.show('cold');
        expect(hearEvents(use(gunner, 'snipe'))).toEqual(['coldCast friend', 'shotSwing friend']);
        expect(softest).toBeGreaterThan(0);
        shownElement.show('physical');
        softest = 0;
        expect(hearEvents(use(gunner, 'snipe'))).toEqual(['shotSwing friend']);
        expect(softest).toBe(0);
    });

    it('is all there is to hear of a staff', () => {
        hold('rod');
        shownElement.show('fire');
        expect(hearEvents(use(gunner, 'blastShot'))).toEqual(['fireCast friend']);
        shownElement.show('physical');
        expect(hearEvents(use(gunner, 'blastShot'))).toEqual(['magicSwing friend']);
    });

    it('is heard with the second one, if it is made of two', () => {
        hold('rod');
        shownElement.show(['fire', 'static']);
        expect(hearEvents(use(gunner, 'blastShot'))).toEqual([
            'fireCast friend',
            'staticShot friend',
        ]);
    });

    it('is heard as it lands and as it goes off', () => {
        shownElement.show('fire');
        expect(hearEvents(hit(gunner, wolf))).toEqual(['fireHit friend', 'hit friend']);
        const { id, kind, position } = gunner;
        const burst: SimEvent = {
            ...{ type: 'explosion', source: id, kind, skill: 'blastShot', position, radius: 2 },
        };
        expect(hearEvents(burst)).toEqual(['blast friend']);
        shownElement.show('cold');
        expect(hearEvents(burst)).toEqual(['coldHit friend']);
        shownElement.show('life');
        expect(hearEvents(burst)).toEqual(['poof friend']);
    });

    it('is deeper in a heavy attack, or another sound if it has one', () => {
        const strike = (attack: 'light' | 'heavy') => hearEvents(hit(gunner, wolf, { attack }));
        const builtUp = (attack: 'light' | 'heavy') =>
            hearEvents(hit(gunner, wolf, { attack, cause: 'strike' }));
        shownElement.show('static');
        expect(builtUp('light')).toEqual(['staticStrike friend']);
        expect(notes).toEqual([0]);
        expect(builtUp('heavy')).toEqual(['staticStrike friend']);
        for (const note of notes) expect(note).toBeLessThan(0);
        shownElement.show('fire');
        expect(strike('light')).toEqual(['fireHit friend', 'hit friend']);
        expect(strike('heavy')).toEqual(['fireHitHeavy friend', 'hit friend']);
        expect(notes[0]).toBe(0);
        shownElement.show('nature');
        expect(strike('light')).toEqual(['natureHit friend', 'hit friend']);
        expect(strike('heavy')).toEqual(['natureHitHeavy friend', 'hit friend']);
        expect(notes[0]).toBe(0);
    });

    it('has a sound of its own as it is shot, and as what it built up strikes', () => {
        shownElement.show('static');
        hold('rod');
        expect(hearEvents(use(gunner, 'blastShot'))).toEqual(['staticShot friend']);
        hold('axe');
        expect(hearEvents(use(gunner, 'cleave'))[0]).toBe('staticCast friend');
        expect(hearEvents(hit(gunner, wolf))).toEqual(['zap friend', 'hit friend']);
        expect(hearEvents(hit(gunner, wolf, { cause: 'strike' }))).toEqual(['staticStrike friend']);
    });

    it('is left to a weapon that sounds like it by itself', () => {
        shownElement.show('kinetic');
        softest = 0;
        expect(hearEvents(use(gunner, 'snipe'))).toEqual(['shotSwing friend']);
        expect(softest).toBe(0);
        gunner.action = {
            skill: 'snipe',
            aim: { x: 1, y: 0 },
            elapsed: 0,
            executed: false,
        };
        expect(hearEvents(hit(gunner, wolf))).toEqual(['shotHit friend']);
        gunner.action = null;
        hold('rod');
        expect(hearEvents(use(gunner, 'blastShot'))).toEqual(['kineticCast friend']);
        hold('axe');
        expect(hearEvents(use(gunner, 'cleave'))[0]).toBe('kineticCast friend');
        expect(hearEvents(hit(gunner, wolf))).toEqual(['kineticHit friend', 'hit friend']);
    });

    it('of a monster is only heard as it hits', () => {
        shownElement.show('fire');
        expect(hearEvents(use(wolf, 'cut'))).toEqual(['swing rest']);
        expect(hearEvents(hit(wolf, self, { damageType: 'static' }))).toEqual([
            'zap danger',
            'hit danger',
        ]);
    });
});

it('hears only rats squeak as they die', () => {
    const position = { x: 0, y: 0 };
    const die = (kind: string): SimEvent => ({ type: 'death', actor: 99, kind, position });
    expect(hearEvents(die('rat'), die('wolf'))).toEqual(['ratDeath friend']);
});

it('hears levels and travels', () => {
    const from = { x: 0, y: 0 };
    const to = { x: 500, y: 0 };
    const events: SimEvent[] = [
        { type: 'levelUp', actor: self.id, from: 1, level: 2, position: from },
        { type: 'travel', actor: friend.id, from, to },
        { type: 'travel', actor: self.id, from, to },
    ];
    expect(hearEvents(...events)).toEqual(['levelUp own', 'portal friend', 'portal own']);
});

it('hears a rift open and close, but not one that was open already', () => {
    const portal = { kind: 'portal', position: { x: 5, y: 0 } };
    const heardCues: string[] = [];
    const gated = createSoundTriggers(
        { ...content, rift: { portal } } as unknown as Content,
        (cue, importance, { x }) => heardCues.push(`${cue} ${importance} ${x}`),
        cues,
    );
    const nothing = { events: [], drops: [], items: [], riftsClosed: 0, time: 0 };
    const show = (rift: unknown) =>
        gated.update({
            ...{ ...nothing, actors: world.actors, self: self.id },
            rift: rift as HeardFrame['rift'],
        });
    const rift = { dungeon: { origin: { x: 900, y: 900 }, cell: 1, rows: [] } };
    for (const one of [rift, rift, null, null, rift]) show(one);
    expect(heardCues.filter((cue) => cue.startsWith('rift'))).toEqual([
        'riftClose friend 5',
        'riftOpen friend 5',
    ]);
});

describe('warnings', () => {
    const telegraph = (kind: string, x: number, seconds = 1): SimEvent => ({
        ...{ type: 'telegraph', source: 9, kind, ability: 1, position: { x, y: 0 } },
        ...{ radius: 2, seconds },
    });

    it('are for areas of monsters, and matter most if they are close to us', () => {
        expect(hearEvents(telegraph('wolf', 3))).toEqual(['warning danger']);
        expect(hearEvents(telegraph('wolf', 20))).toEqual(['warning rest']);
        expect(hearEvents(telegraph('hero', 3), telegraph('wolf', 3, 0.3))).toEqual([]);
    });

    it('end as the area is hit, unless that is called off', () => {
        hear({ events: [telegraph('wolf', 3)], time: 100 });
        expect(lasts).toBe(1);
        expect(hear({ time: 100 + TICK_RATE - 1 })).toEqual([]);
        expect(hear({ time: 100 + TICK_RATE })).toEqual(['struck danger']);
        expect(hear({ time: 101 + TICK_RATE })).toEqual([]);
        hear({ events: [{ ...telegraph('wolf', 3), skill: 'storm' } as SimEvent], time: 200 });
        expect(hear({ time: 200 + TICK_RATE })).toEqual(['thunder danger']);
        hear({ events: [telegraph('wolf', 3)], time: 300 });
        hear({ events: [{ type: 'cancel', source: 9, ability: 1 }], time: 310 });
        expect(hear({ time: 300 + TICK_RATE })).toEqual([]);
    });

    it('never come for what nothing warns of', () => {
        const sudden = { ...telegraph('wolf', 3), skill: 'spit' } as SimEvent;
        expect(hear({ events: [sudden], time: 100 })).toEqual([]);
        expect(hear({ time: 100 + TICK_RATE })).toEqual([]);
    });

    const windUp = (name: string, elapsed: number) => {
        wolf.action = { skill: name, elapsed, executed: false, aim: { x: 0, y: 0 } };
        return hear({});
    };

    it('come once for each long wind-up', () => {
        expect(windUp('smash', 1)).toEqual(['warning danger']);
        expect(windUp('smash', 30)).toEqual([]);
        // Time may go back a little.
        expect(windUp('smash', 28)).toEqual([]);
        // As it lands, there is only its swing.
        expect(windUp('smash', 58)).toEqual(['swing rest']);
        expect(windUp('smash', 0)).toEqual(['warning danger']);
        // One that a hit sets back is still the same.
        expect([windUp('smash', 30), windUp('smash', 18)]).toEqual([[], []]);
        expect(windUp('scratch', 0)).toEqual([]);
    });

    it('come with a hit for each wind-up that gets that far', () => {
        windUp('smash', 1);
        wolf.action = { skill: 'smash', elapsed: 60, executed: true, aim: { x: 0, y: 0 } };
        expect(hear({})).toEqual(['struck danger']);
        expect(hear({})).toEqual([]);
        windUp('smash', 1);
        wolf.action = null;
        expect(hear({})).toEqual([]);
    });

    it('go silent once what they warn of is broken off, and only then', () => {
        windUp('smash', 1);
        const name = about;
        expect(name).toBeDefined();
        windUp('smash', 30);
        wolf.action = { skill: 'smash', elapsed: 60, executed: true, aim: { x: 0, y: 0 } };
        hear({});
        wolf.action = null;
        hear({});
        expect(hushed).toEqual([]);
        windUp('smash', 1);
        wolf.action = null;
        hear({});
        expect(hushed).toEqual([name]);
        // Also if they die.
        windUp('smash', 1);
        world.actors = world.actors.filter(({ id }) => id !== wolf.id);
        hear({});
        hear({});
        expect(hushed).toEqual([name, name]);
        hear({ events: [telegraph('wolf', 3)], time: 100 });
        const area = about;
        hear({ events: [{ type: 'cancel', source: 9, ability: 1 }], time: 110 });
        expect(hushed.at(-1)).toBe(area);
    });
});

describe('footfalls', () => {
    /** Walks for some seconds at 60 frames per second. */
    const walk = (
        actor: Actor,
        speed: number,
        seconds: number,
        start = 0,
        rift: HeardFrame['rift'] = null,
    ) => {
        const all: string[] = [];
        for (let frame = 0; frame <= seconds * 60; frame++) {
            actor.position = { x: actor.position.x + speed / 60, y: actor.position.y };
            all.push(...hear({ rift, time: start + (frame / 60) * TICK_RATE }));
        }
        return all;
    };

    it('go by the distance, and by what feet they are', () => {
        const slow = walk(self, 3.5, 3);
        const fast = walk(self, 7, 3, 1000);
        expect(new Set([...slow, ...fast])).toEqual(new Set(['stepMetal own']));
        expect(fast).toHaveLength(10);
        expect(slow).toHaveLength(5);
        const deer = spawn('deer', { x: 0, y: 0 });
        expect(new Set(walk(deer, 7, 1, 2000))).toEqual(new Set(['hoofMetal friend']));
    });

    it('are one for each foot that is seen to come down, softer on the spot, and none in a roll', () => {
        let down = [true, true, true, true];
        const step = (time: number, feet: boolean[]) => {
            down = feet;
            return hear({ time, getFeetDown: (id) => (id === self.id ? down : undefined) });
        };
        const up = [false, false, true, true];
        expect(step(0, up)).toEqual([]);
        expect(step(1, [true, true, true, true])).toEqual(['stepMetal own', 'stepMetal own']);
        expect(softest).toBeGreaterThan(0);
        expect(step(2, [true, true, true, true])).toEqual([]);
        expect(step(3, up)).toEqual([]);
        self.action = { skill: 'roll', elapsed: 1, executed: true, aim: { x: 0, y: 0 } };
        expect(step(4, [true, true, true, true])).toEqual([]);
    });

    it('go by what is under them: a deck, the first of two, or the ground of a rift', () => {
        const deer = spawn('deer', { x: 0, y: 4 });
        expect(new Set(walk(deer, 7, 1))).toEqual(new Set(['hoofMetal friend']));
        deer.position = { x: 0, y: 12 };
        expect(new Set(walk(deer, 7, 1, 1000))).toEqual(new Set(['hoofWood friend']));
        const rows = Array<string>(100).fill('.'.repeat(100));
        const origin = { x: -50, y: -50 };
        const dungeon = { origin, cell: 1, rows, entrance: { x: 0, y: 0 } };
        const rift = { dungeon, props: [], openedAt: 0 };
        expect(new Set(walk(deer, 7, 1, 2000, rift))).toEqual(new Set(['hoofStone friend']));
    });

    it('are not heard of those who stand, dodge or jump far away, nor of monsters', () => {
        expect(walk(self, 0.3, 3)).toEqual([]);
        expect(walk(wolf, 7, 1, 1000)).toEqual([]);
        self.action = { skill: 'roll', elapsed: 1, executed: true, aim: { x: 0, y: 0 } };
        expect(walk(self, 14, 0.3, 2000)).toEqual([]);
        self.action = null;
        self.position = { x: 500, y: 0 };
        expect(hear({ time: 2019 })).toEqual([]);
    });
});

it('a chest is heard as it opens, but not everything that is used', () => {
    const open = (kind: string, actor: Actor): SimEvent => ({
        ...{ type: 'use', actor: actor.id, kind, position: { x: 0, y: 0 } },
    });
    expect(hearEvents(open('box', self), open('sign', self))).toEqual(['chest own']);
    expect(hearEvents(open('box', friend))).toEqual(['chest friend']);
});

describe('drops', () => {
    const drop = (id: number, age: number, shine: DropView['shine'] = 0): DropView => {
        const position = { x: 1, y: 0 };
        return { id, position, from: position, age, color: 0, shine };
    };

    it('are heard as they fly and as they land, once each, and better ones differently', () => {
        expect(hear({ drops: [drop(1, 0.1), drop(2, 0.1, 2), drop(3, 0.1, 1)] })).toEqual([
            ...['drop own', 'drop own', 'drop own'],
        ]);
        expect(hear({ drops: [drop(1, 0.2), drop(2, 0.2, 2), drop(3, 0.2, 1)] })).toEqual([]);
        expect(hear({ drops: [drop(1, 0.6), drop(2, 0.6, 2), drop(3, 0.6, 1)] })).toEqual([
            ...['loot own', 'rare own', 'magic own'],
        ]);
        expect(hear({ drops: [drop(1, 0.7), drop(2, 0.7, 2)] })).toEqual([]);
    });

    it('tell legendaries and mementos from everything else', () => {
        const position = { x: 1, y: 0 };
        const globe = { id: 2, item: { id: 2, kind: 'globe' }, position, from: position };
        const items = [{ ...globe, droppedAt: 0 }];
        hear({ drops: [drop(1, 0.1, 3), drop(2, 0.1)], items });
        expect(hear({ drops: [drop(1, 0.6, 3), drop(2, 0.6)], items })).toEqual([
            ...['legendary own', 'memento own'],
        ]);
    });

    it('are heard each time that one is thrown up again, also before it lands', () => {
        expect(hear({ drops: [drop(1, 0)] })).toEqual(['drop own']);
        expect(hear({ drops: [drop(1, 0.2)] })).toEqual([]);
        expect(hear({ drops: [drop(1, 0.05)] })).toEqual(['drop own']);
        expect(hear({ drops: [drop(1, 0.6)] })).toEqual(['loot own']);
    });

    it('are silent if they lay there before, or were picked up in the air', () => {
        expect(hear({ drops: [drop(1, 30), drop(2, 0.1)] })).toEqual(['drop own']);
        expect(hear({ drops: [] })).toEqual([]);
        expect(hear({ drops: [drop(2, 1)] })).toEqual([]);
    });
});

describe('bets', () => {
    const win = ({ id }: Actor, rarity: EventOf<'betWon'>['rarity'], x = 4): SimEvent => ({
        ...{ type: 'betWon', actor: id, item: 1, position: { x, y: 0 }, rarity },
    });

    it('roll the dice only for whoever bets', () => {
        expect(hearEvents(win(self, 'magic'))).toEqual(['dice own']);
        expect(hearEvents(win(self, 'rare'))).toEqual(['dice own', 'rare own']);
        expect(hearEvents(win(friend, 'magic'))).toEqual([]);
    });

    it('are heard to be won by others only close by, and quieter', () => {
        expect(hearEvents(win(self, 'legendary'))).toContain('legendary own');
        expect(softest).toBe(0);
        expect(hearEvents(win(friend, 'legendary'))).toEqual(['legendary friend']);
        expect(softest).toBeGreaterThan(0);
        expect(hearEvents(win(friend, 'unique', 15))).toEqual([]);
    });
});

it('hears someone catch fire, and not that they burn on or came into sight burning', () => {
    const burning = { ...wolf, buffs: { flames: { stacks: 1 } } } as unknown as Actor;
    const more = {
        ...wolf,
        buffs: { flames: { stacks: 5 }, sap: { stacks: 1 } },
    } as unknown as Actor;
    expect(hear({ actors: [burning] })).toEqual([]);
    expect(hear({ actors: [wolf] })).toEqual([]);
    expect(hear({ actors: [burning] })).toEqual(['ignite friend']);
    expect(hear({ actors: [more] })).toEqual([]);
});

it('hears what falls over break once, also if time goes back', () => {
    const fallen = {
        prop: 0,
        position: { x: 1, y: 0 },
        heading: 0,
        speed: 3,
        since: 100,
        lands: 0.5,
    };
    const toppled = [fallen];
    hear({ time: 100 });
    expect(hear({ time: 129, toppled })).toEqual([]);
    expect(hear({ time: 131, toppled })).toEqual(['shattered rest']);
    expect(hear({ time: 128, toppled })).toEqual([]);
    expect(hear({ time: 132, toppled })).toEqual([]);
});
