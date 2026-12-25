import { expect, it } from 'vitest';
import { giveBuff } from '../sim/buffs.ts';
import { TICK_RATE } from '../sim/config.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it('dazes monsters for longer than players, but not for as long as a stun', () => {
    const last = (kind: string, buff: string) => {
        const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
        giveBuff(content, actor, buff, actor.id);
        return (actor.buffs[buff]?.ticksLeft ?? 0) / TICK_RATE;
    };
    expect(last('grunt', 'dazed')).toBeGreaterThan(last('sentinel', 'dazed'));
    expect(last('sentinel', 'dazed')).toBeGreaterThan(0);
    expect(last('grunt', 'stunned')).toBeGreaterThan(last('grunt', 'dazed'));
});
