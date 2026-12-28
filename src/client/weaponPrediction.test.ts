import { setImmediate } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { createSnapshotDecoder, createSnapshotEncoder } from '../net/snapshot.ts';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import type { ItemDef, SlotDef } from '../sim/items.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { getTurn } from '../sim/weaponTurns.ts';
import type { Actor, ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createSkillPrediction } from './prediction.ts';

const slot = (name: string): SlotDef => ({
    ...{ name, label: name, takes: 'weapon' },
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});
const hero: ActorDef = {
    team: 'players',
    body: { size: { width: 4, height: 4 }, slots: [slot('main'), slot('off')] },
    radius: 0.5,
    moveSpeed: 5,
    acceleration: 1000,
    maxHealth: 100,
    stats: { spellPower: 30 },
    skills: ['strike', 'heal', 'jab', 'prod'],
};
const skill = { windup: 0, recovery: 0.05, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } };
const hit: SkillDef = {
    ...skill,
    scales: { damage: 'weapon' },
    values: { damage: 1 },
    execute(ctx) {
        for (const target of ctx.targets())
            void ctx.damage(target, ctx.values.damage!, { direct: true });
    },
};
const weapon = (
    kind: string,
    def: Pick<WeaponDef, 'fights' | 'power'>,
    damage: number,
    speed = 1,
): ItemDef => ({
    ...{ name: kind, icon: '', wornOn: 'weapon', shape: ['#'] },
    weapon: { kind, ...def, damage: { min: damage, max: damage }, speed },
});
/** Two light attacks, and then a heavy one that uses both weapons at once. */
const combo = (twoWeapons: 'double' | 'combined', heavy: string, needs: string): SkillDef[] => [
    {
        ...{ ...hit, needs, twoWeapons: 'inTurn', windup: 0.05 },
        changeSelf: (self) => self.give('rhythm'),
        followUp: { skill: heavy, buff: 'rhythm', stacks: 2 },
    },
    {
        ...{ ...hit, needs, twoWeapons, windup: 0.05, values: { damage: 2 } },
        changeSelf: (self) => self.take('rhythm'),
    },
];
const [jab, jabHeavy] = combo('double', 'jabHeavy', 'melee');
const [flick, flickHeavy] = combo('double', 'flickHeavy', 'ranged');
const [prod, prodHeavy] = combo('combined', 'prodHeavy', 'melee');
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero,
        dummy: { ...hero, team: 'monsters', maxHealth: 1e5, moveSpeed: 0, skills: [] },
    },
    skills: {
        strike: { ...hit, needs: 'melee', variations: ['shot'] },
        shot: { ...hit, needs: 'ranged' },
        heal: { ...skill, execute() {} },
        jab: { ...jab!, variations: ['flick'] },
        ...{ jabHeavy: jabHeavy!, flick: flick!, flickHeavy: flickHeavy! },
        ...{ prod: prod!, prodHeavy: prodHeavy! },
    },
    buffs: { rhythm: { maxStacks: 2 } },
    items: {
        sword: weapon('sword', { fights: 'melee', power: 'attack' }, 10),
        axe: weapon('axe', { fights: 'melee', power: 'attack' }, 20),
        pistol: weapon('pistol', { fights: 'ranged', power: 'attack' }, 40),
        cards: weapon('cards', { fights: 'mixed', power: 'spell' }, 1),
        quickSword: weapon('quickSword', { fights: 'melee', power: 'attack' }, 10, 2),
        slowAxe: weapon('slowAxe', { fights: 'melee', power: 'attack' }, 20, 0.5),
        slowPistol: weapon('slowPistol', { fights: 'ranged', power: 'attack' }, 40, 0.5),
    },
};

/** Our own actor as a client gets to know it. */
function receive(actor: Actor, tick: number): Actor {
    const encode = createSnapshotEncoder(actor.id);
    const snapshot = { tick, paused: false, ack: 0, actors: [actor], drops: [] };
    const bytes = encode({ ...snapshot, plainEntities: [], events: [] });
    const [received] = createSnapshotDecoder()(bytes).actors;
    if (!received) throw new Error('Nobody arrived');
    return received;
}

/** Uses these slots one after the other, and returns what they dealt on the server and in the prediction. */
async function playBoth(held: readonly string[], slots: readonly number[], ticks = 10) {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const own = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const dummy = spawnActor(world, content, 'dummy', { x: 1.5, y: 0 });
    const [main = '', off = ''] = held;
    own.inventory = {
        bag: [],
        worn: { main: { id: 500, kind: main }, off: { id: 501, kind: off } },
    };
    const [served, predicted]: [number[], number[]] = [[], []];
    const note = (event: SimEvent, amounts: number[]) => {
        if (event.type === 'hit' && event.source === own.id) amounts.push(Math.round(event.amount));
    };
    const ground = createGroundSource(content)(world);
    const prediction = createSkillPrediction(
        content,
        (event) => note(event, predicted),
        () => ground,
    );
    let player = receive(own, 0);
    const inputs = slots.flatMap((slot) => [
        slot,
        ...Array.from({ length: ticks - 1 }, () => undefined),
    ]);
    for (const [tick, asked] of inputs.entries()) {
        // Halfway through, it starts over from what the server says.
        if (tick === 3 * ticks) player = receive(own, tick);
        const input: ActorInput = {
            move: { x: 0, y: 0 },
            aim: { x: 1.5, y: 0 },
            ...(asked !== undefined && { skill: asked }),
        };
        prediction.tick(player, [structuredClone(dummy)]);
        controlActor(player, input, content, ground, (action, ticksLate) =>
            prediction.start(player, action, ticksLate),
        );
        await setImmediate();
        for (const event of await simulation.step(new Map([[own.id, input]]))) note(event, served);
        expect(player.swings).toBe(own.swings);
    }
    return { served, predicted };
}

it.each([
    [
        ['sword', 'axe'],
        [10, 20, 10, 20],
    ],
    [
        ['pistol', 'cards'],
        [40, 30, 40, 30],
    ],
    [
        // One shoots and the other strikes, as two variations of the same skill.
        ['pistol', 'sword'],
        [40, 10, 40, 10],
    ],
])(
    'predicts what %s deal in turn as the server does, also from a snapshot',
    async (held, dealt) => {
        // Something else in between, which must not take a turn.
        const { served, predicted } = await playBoth(held, [0, 1, 0, 0, 1, 1, 0]);
        expect(served).toEqual(dealt);
        expect(predicted).toEqual(served);
    },
);

it.each([
    [['quickSword', 'slowAxe'], 2, [10, 20, 20, 40]],
    [['quickSword', 'slowPistol'], 2, [10, 40, 20, 80]],
    [['slowPistol', 'quickSword'], 2, [40, 10, 80, 20]],
    [['quickSword', 'slowAxe'], 3, [10, 20, 60]],
])(
    'predicts both of %j at once at the end of a combo, and whose turn it is after it',
    async (held, slot, dealt) => {
        // From the snapshot on, it is in the middle of a combo.
        const presses = Array.from({ length: 6 }, () => slot);
        const { served, predicted } = await playBoth(held, presses, 24);
        expect(served).toEqual([...dealt, ...dealt]);
        expect(predicted).toEqual(served);
    },
);

it('tells other players whose turn it is, before a strike and after it', () => {
    const world = createWorld(1);
    const actor = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const own = spawnActor(world, content, 'hero', { x: 5, y: 0 });
    const [encode, decode] = [createSnapshotEncoder(own.id), createSnapshotDecoder()];
    let tick = 0;
    for (const swings of [0, 1, 2, 3, 4])
        for (const executed of [false, true]) {
            actor.swings = swings + (executed ? 1 : 0);
            actor.action = { skill: 'strike', executed, elapsed: 0, aim: { x: 1, y: 0 } };
            const actors = [structuredClone(actor), structuredClone(own)];
            const sent = { tick: ++tick, paused: false, ack: 0, actors };
            const seen = decode(
                encode({ ...sent, plainEntities: [], drops: [], ties: [], events: [] }),
            );
            const other = seen.actors.find(({ id }) => id === actor.id);
            expect(other && getTurn(other) % 2, `${swings} ${executed}`).toBe(swings % 2);
        }
});
