import { expect, it } from 'vitest';
import type { Content, SkillDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createOneOffEffects } from './oneOffEffects.ts';
import { createRecentHits } from './recentHits.ts';

const slam: SkillDef = {
    ...{ windup: 1, recovery: 0.5, moveFactor: 1, area: { range: 3, arc: 1 } },
    vfx: { cast: 'slam', explosion: 'slam' },
    execute() {},
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        ogre: {
            ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10 },
            ...{ team: 'monsters', skills: ['slam'] },
        },
    },
    skills: { slam },
};

it('is passed on to whatever shows an attack and what it sets off', () => {
    const ogre = spawnActor(createWorld(1), content, 'ogre', { x: 0, y: 0 });
    const show = (strength?: number) => {
        let id = 0;
        const effects = createOneOffEffects(
            content,
            createRecentHits(content),
            () => id++,
            (_, to) => to,
        );
        const actors = new Map([[ogre.id, ogre]]);
        const by = { kind: 'ogre', skill: 'slam', position: { x: 0, y: 0 } } as const;
        const strong = strength === undefined ? {} : { strength };
        const events: SimEvent[] = [
            { type: 'skill', actor: ogre.id, facing: 0, ...by, ...strong },
            { type: 'explosion', source: ogre.id, radius: 2, ...by, ...strong },
        ];
        for (const event of events) effects.record(event, actors, 0);
        return effects.view(actors, 1).map((effect) => effect.strength);
    };
    expect(show(3)).toEqual([3, 3]);
    expect(show()).toEqual([undefined, undefined]);
});
