import { beforeEach, expect, it } from 'vitest';
import type { ActorDef, Content, FormDef } from './content.ts';
import type { Inventory } from './inventory.ts';
import type { ItemDef } from './items.ts';
import { getSkillChoice } from './skillChoice.ts';
import { getNextSkill, isUnlocked } from './skills.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

// What someone has in their slots is worked out once and kept, see `getSkillChoice`. Here everything that it depends on
// changes, always for the same actor, who was asked before.

const body = { radius: 0.5, moveSpeed: 6, acceleration: 1000, maxHealth: 100 };
const slot = (name: string, takes: string) => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 } },
    size: { width: 1, height: 1 },
});
const slots = [slot('head', 'head'), slot('main', 'weapon')];
const hero: ActorDef = {
    ...{ ...body, team: 'players', body: { size: { width: 4, height: 4 }, slots } },
    ...{ skills: ['cut', 'yell', 'dig'], dodge: 'roll', opensAt: { dig: 2 } },
};
const beast: FormDef = {
    ...{
        ...body,
        name: 'Beast',
        skills: ['bite'],
        model: { name: 'capsule', color: 0, height: 1 },
    },
    ...{ size: { width: 4, height: 4 }, slots },
};
const skill = { windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 }, execute() {} };
const weapon = (kind: string, fights: 'melee' | 'ranged'): ItemDef => ({
    ...{ name: kind, icon: '', wornOn: 'weapon', shape: ['#'] },
    weapon: { kind, fights, power: 'attack', damage: { min: 1, max: 1 } },
});
const content: Content = {
    room: { width: 60, height: 60 },
    levels: { thresholds: [10], worth: { ordinary: 0, ranks: {} } },
    actors: { hero, digger: { ...hero, skills: ['dig', 'yell'] } },
    forms: { beast },
    skills: {
        cut: { ...skill, needs: 'melee', variations: ['shot'] },
        shot: { ...skill, needs: 'ranged' },
        ...{ yell: skill, dig: skill, roll: skill, bite: skill },
    },
    items: {
        sword: weapon('sword', 'melee'),
        pistol: weapon('pistol', 'ranged'),
        mask: { name: 'Mask', icon: '', wornOn: 'head', shape: ['#'], turnsInto: 'beast' },
    },
};

let player: Actor;
const wear = (worn: Record<string, string>) => {
    const items = Object.entries(worn).map(([name, kind], index) => [name, { id: index, kind }]);
    player.inventory = { bag: [], worn: Object.fromEntries(items) as Inventory['worn'] };
};
/** What each button does, as the skill bar asks for it in every frame. */
const readBar = () => ([0, 1, 2, 'dodge'] as const).map((at) => getNextSkill(content, player, at));

beforeEach(() => {
    player = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    wear({ main: 'sword' });
    player.experience = 10;
    expect(readBar()).toEqual(['cut', 'yell', 'dig', 'roll']);
});

it('keeps what is in the slots for as long as nothing changes', () => {
    const before = getSkillChoice(content, player);
    expect(getSkillChoice(content, { ...player })).toBe(before);
    player.chosenSkills = { 0: 'dig' };
    const chosen = getSkillChoice(content, player);
    expect(chosen).not.toBe(before);
    expect(getSkillChoice(content, { ...player })).toBe(chosen);
});

it('follows another choice, also back to what is usual', () => {
    player.chosenSkills = { 0: 'dig', 1: 'cut' };
    expect(readBar()).toEqual(['dig', 'cut', undefined, undefined]);
    player.chosenSkills = { 0: 'yell', dodge: 'roll' };
    expect(readBar()).toEqual(['yell', undefined, undefined, 'roll']);
    delete player.chosenSkills;
    expect(readBar()).toEqual(['cut', 'yell', 'dig', 'roll']);
});

it('follows another weapon', () => {
    player.chosenSkills = { 1: 'cut' };
    expect(readBar()[1]).toBe('cut');
    wear({ main: 'pistol' });
    expect(readBar()[1]).toBe('shot');
    wear({ main: 'sword' });
    expect(readBar()[1]).toBe('cut');
});

it('follows the level', () => {
    player.experience = 0;
    expect(isUnlocked(content, player, 2)).toBe(false);
    expect(readBar()).toEqual(['cut', 'yell', undefined, 'roll']);
    player.experience = 10;
    expect(readBar()[2]).toBe('dig');
});

it('follows another form and another class', () => {
    player.chosenSkills = { 0: 'dig' };
    expect(readBar()[0]).toBe('dig');
    wear({ head: 'mask' });
    expect(readBar()).toEqual(['bite', undefined, undefined, undefined]);
    wear({ main: 'sword' });
    expect(readBar()[0]).toBe('dig');
    player.kind = 'digger';
    delete player.chosenSkills;
    expect(readBar().slice(0, 2)).toEqual(['dig', 'yell']);
});

it('can not be changed by whoever asked, as others get the same', () => {
    const choice = getSkillChoice(content, player) as Record<string, string>;
    expect(() => (choice[0] = 'yell')).toThrow(TypeError);
    expect(readBar()[0]).toBe('cut');
});
