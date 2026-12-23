import { expect, it } from 'vitest';
import type { ClassBodyDef } from '../sim/api.ts';
import { getActorDef } from '../sim/content.ts';
import { GENDERS } from '../sim/world.ts';
import { content } from './gameContent.ts';

const bodies: Readonly<Record<string, ClassBodyDef>> = content.bodies;

it.each(Object.entries(content.classes))(
    '%s has a model in every body',
    (kind, { bodies: its }) => {
        for (const body of its)
            for (const gender of GENDERS)
                expect(getActorDef(content, { kind, body, gender }).model?.name).toBeDefined();
    },
);

it.each(Object.entries(bodies))('%s has models only of classes that can have it', (body, def) => {
    const having = Object.entries(content.classes)
        .filter(([, one]) => (one.bodies as readonly string[]).includes(body))
        .map(([kind]) => kind);
    expect(Object.keys(def.models ?? {}).sort()).toEqual(having.sort());
});

it('has no class with the name of another actor', () => {
    const others = Object.keys(content.actors);
    expect(Object.keys(content.classes).filter((kind) => others.includes(kind))).toEqual([]);
});
