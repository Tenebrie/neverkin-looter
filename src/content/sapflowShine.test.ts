import { expect, it } from 'vitest';
import { getMaxHealth } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import { isWorthUsing } from '../sim/skills.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it('lights up Sapflow only for who is hurt enough for all of it, and has the sap', () => {
    const briar = spawnActor(createWorld(1), content, 'sentinel', { x: 0, y: 0 });
    const most = getMaxHealth(content, briar);
    const { healing = 0 } = content.skills.sapflow.values ?? {};
    const shines = () => isWorthUsing(content, briar, 'sapflow');
    briar.health = most * (1 - healing) - 1;
    briar.buffs = {};
    expect(shines()).toBe(false);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    expect(shines()).toBe(true);
    briar.health = most * (1 - healing) + 1;
    expect(shines()).toBe(false);
    briar.health = most;
    expect(shines()).toBe(false);
});
