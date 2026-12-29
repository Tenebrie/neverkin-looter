import { expect, it } from 'vitest';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { LEAVE_SECONDS } from '../render/renderer.ts';
import { createActorViews } from './actorViews.ts';
import { createLastingEffects } from './lastingEffects.ts';
import { createRecentHits } from './recentHits.ts';
import { createRecoils } from './recoils.ts';

const theme = { hot: 0xffffff, main: 0xff0000, deep: 0x330000 };
const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { rat: { ...body, team: 'monsters' } },
    skills: {},
    buffs: {
        ablaze: { theme, vfx: { mark: 'flames', coat: 'embers', full: 4 } },
        singed: { theme, vfx: { coat: 'embers', full: 2 } },
        crowned: { theme, vfx: { mark: 'partyHat' } },
    },
};
const spawnRat = () => spawnActor(createWorld(1), content, 'rat', { x: 1, y: 2 });
const give = (rat: Actor, stacks: Record<string, number>): Actor => ({
    ...rat,
    buffs: Object.fromEntries(
        Object.entries(stacks).map(([name, count]) => [
            name,
            { stacks: count, ticksLeft: 60, source: 0 },
        ]),
    ),
});

function setup() {
    let nextId = 1;
    const lasting = createLastingEffects(content, () => nextId++);
    const rat = spawnRat();
    /** `seconds` since the start. */
    const show = (seconds: number, ...shown: Actor[]) =>
        lasting.view(new Map(shown.map((one) => [one.id, one])), seconds * TICK_RATE);
    return { rat, show };
}

const GOING = LEAVE_SECONDS.flames ?? 0;

it('lets the mark of a buff go softly once it is over, still on whoever had it', () => {
    const { rat, show } = setup();
    const [burning] = show(0, give(rat, { ablaze: 2 }));
    expect(burning).toMatchObject({ style: 'flames', progress: 0.5 });
    expect(burning?.left).toBeUndefined();

    expect(show(1, rat)).toMatchObject([{ id: burning?.id, progress: 0.5, left: 1 }]);
    const moved = { ...rat, position: { x: 4, y: 2 } };
    const [halfway] = show(1 + GOING / 2, moved);
    expect(halfway?.left).toBeCloseTo(0.5);
    expect(halfway?.position).toEqual({ x: 4, y: 2 });
    expect(show(1 + GOING, moved)).toEqual([]);
});

it('lets it go where they were last if they are gone themselves', () => {
    const { rat, show } = setup();
    show(0, give(rat, { ablaze: 2 }));
    expect(show(0.1)).toMatchObject([{ position: { x: 1, y: 2 }, left: 1 }]);
    expect(show(0.11 + GOING)).toEqual([]);
});

it('begins anew if the buff is back before the last mark is gone', () => {
    const { rat, show } = setup();
    const [first] = show(0, give(rat, { ablaze: 1 }));
    show(1, rat);
    const both = show(1.1, give(rat, { ablaze: 4 }));
    expect(both).toHaveLength(2);
    expect(both.find(({ left }) => left === undefined)?.id).not.toBe(first?.id);
    expect(both.find(({ left }) => left !== undefined)?.id).toBe(first?.id);
});

it('removes the marks at once that have no such ending', () => {
    const { rat, show } = setup();
    expect(show(0, give(rat, { crowned: 1 }))).toHaveLength(1);
    expect(show(0.1, rat)).toEqual([]);
});

it('covers a body as far as the strongest buff that leaves the same on it', () => {
    const views = createActorViews(content, createRecentHits(content), createRecoils(content));
    const lookAt = (stacks: Record<string, number>) => {
        const rat = give(spawnRat(), stacks);
        return views.view(new Map([[rat.id, rat]]), 0)[0]?.coats;
    };
    expect(lookAt({})).toBeUndefined();
    expect(lookAt({ ablaze: 1 })).toEqual({ embers: { strength: 0.25, theme } });
    expect(lookAt({ ablaze: 3, singed: 1 })).toEqual({ embers: { strength: 0.75, theme } });
});

it('lets what circles someone go where it was, and move along with them', () => {
    let isThere = true;
    const list = ({ position: { x, y } }: Pick<Actor, 'position'>) =>
        isThere ? [{ index: 0, position: { x: x + 2, y }, height: 1 }] : [];
    const orrery: Content = {
        ...content,
        items: {
            orb: {
                ...{ name: 'Orb', icon: '', shape: ['#'], wornOn: 'hand' },
                implicit: { id: 'orb', value: 0 },
            },
        },
        implicits: {
            orb: { name: 'Orb', pieces: 1, vfx: { orbit: { style: 'orbitingStar', theme, list } } },
        },
    };
    const lasting = createLastingEffects(orrery, () => 1);
    const worn = { hand: { id: 7, kind: 'orb' } };
    const rat = { ...spawnRat(), inventory: { bag: [], worn } };
    const show = (seconds: number, one: Actor) =>
        lasting.view(new Map([[one.id, one]]), seconds * TICK_RATE);
    expect(show(0, rat)).toMatchObject([{ style: 'orbitingStar', position: { x: 3, y: 2 } }]);
    isThere = false;
    const [going] = show(0.1, { ...rat, position: { x: 2, y: 5 } });
    expect(going).toMatchObject({ position: { x: 4, y: 5 }, left: 1 });
    expect(show(0.2 + (LEAVE_SECONDS.orbitingStar ?? 0), rat)).toEqual([]);
});
