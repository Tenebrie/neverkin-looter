import { expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import { dash, DASH } from '../content/attacks/attackShapes.ts';
import { createSnapshotDecoder, createSnapshotEncoder } from '../net/snapshot.ts';
import type { ActorDef, SkillDef } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import { createGroundSource } from '../sim/ground.ts';
import type { Actor, ActorInput } from '../sim/world.ts';

const { area, carries } = dash(5, 1);
const lunge: SkillDef = {
    ...{ windup: 0.1, recovery: 0.4, moveFactor: 0.5, area, followsAim: true },
    ...(carries && { carries }),
    execute() {},
};
const fighter: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 100 },
    ...{ maxHealth: 100, skills: ['lunge'], stats: { haste: 13 } },
};
const TICKS = 40;

/** An actor as its own client gets to know it. */
function receive(actor: Actor, tick: number): Actor {
    const encode = createSnapshotEncoder(actor.id);
    const snapshot = { tick, paused: false, ack: 0, actors: [actor], drops: [] };
    const bytes = encode({ ...snapshot, plainEntities: [], events: [] });
    const [received] = createSnapshotDecoder()(bytes).actors;
    if (!received) throw new Error('Nobody arrived');
    return received;
}

it.each([
    ['dashes', 9, DASH.metres],
    ['stays', DASH.leastAim - 0.5, 0],
])(
    'a client that hears of any moment of a dash agrees on where it ends: one who %s',
    async (_, aim, metres) => {
        const fight = createSmallFight({ actors: { fighter }, skills: { lunge } });
        const { content, world } = fight;
        const user = fight.spawn('fighter', [0, 0]);
        const inputAt = (tick: number): ActorInput => ({
            ...{ move: { x: 0, y: 0 }, aim: { x: aim, y: 0 } },
            ...(tick === 0 && { skill: 0 }),
        });
        const heard: Actor[] = [];
        for (let tick = 0; tick < TICKS; tick++) {
            fight.control(user, () => inputAt(tick));
            await fight.run(1 / 60);
            heard.push(receive(user, tick));
        }
        expect(user.position.x).toBeCloseTo(metres, 1);
        const ground = createGroundSource(content)(world);
        for (const [tick, own] of heard.entries()) {
            for (let next = tick + 1; next < TICKS; next++)
                controlActor(own, inputAt(next), content, ground, () => undefined);
            expect(Math.abs(own.position.x - user.position.x), `from ${tick}`).toBeLessThan(0.05);
        }
    },
);
