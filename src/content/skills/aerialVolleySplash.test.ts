import { expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';
import type { ActorDef, ItemDef, PelletsDef } from '../../sim/api.ts';
import type { EventOf } from '../../sim/events.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { content as game } from '../gameContent.ts';
import { ballastGun } from '../items/ballastGun.ts';
import { aerialSlam } from './aerialSlam.ts';

const DAMAGE = 100;
const BESIDE = 0.5;
const PELLETS = 6;
const post: ActorDef = {
    ...{ team: 'monsters', radius: 0.4, moveSpeed: 0, acceleration: 1 },
    ...{ maxHealth: 1e9, skills: [], pushedBy: 0 },
};
const makeGun = (pellets?: PelletsDef): ItemDef => {
    const weapon = { ...ballastGun.weapon!, damage: { min: DAMAGE, max: DAMAGE }, speed: 1 };
    delete weapon.pellets;
    return { ...ballastGun, types: {}, weapon: { ...weapon, ...(pellets && { pellets }) } };
};
const values = { damage: 1, sap: 0, heavySap: 0, beside: BESIDE, radius: 1.2, push: 0 };
const { warden } = game.classes;

/** One light shot at three enemies who stand side by side. Returns what each took in all, without critical hits. */
async function shoot(gun: ItemDef) {
    const fight = createSmallFight({
        actors: { post },
        items: { ...game.items, gun },
        classes: { ...game.classes, warden: { ...warden, stats: {}, skills: ['aerialSlam'] } },
        skills: Object.fromEntries(
            Object.entries(aerialSlam).map(([name, skill]) => [
                name,
                { ...skill, values, adds: {} },
            ]),
        ),
    });
    fight.world.handling = {
        step: { light: 0, heavy: 0, lightBack: 0, heavyBack: 0 },
        knock: { light: 0, heavy: 0 },
    };
    const briar = fight.spawn('warden', [0, 0], { body: 'human' });
    briar.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    briar.inventory = { bag: [], worn: { mainHand: { id: 900, kind: 'gun' } } };
    const row = [-0.85, 0, 0.85].map((y) => fight.spawn('post', [5, y]));
    fight.control(briar, (tick) => ({ aim: { x: 50, y: 0 }, ...(tick === 0 && { skill: 0 }) }));
    await fight.run(1.5);
    const hits = fight.events.filter((event): event is EventOf<'hit'> => event.type === 'hit');
    return { hits, row };
}

it('one blast of pellets splashes nobody more than once', async () => {
    // Each pellet deals enough of its own that a splash is told apart by its size.
    const { hits, row } = await shoot(makeGun({ count: PELLETS, less: 0.9 }));
    const plain = hits.filter(({ critical }) => !critical).map(({ amount }) => Math.round(amount));
    const isSplash = ({ amount }: EventOf<'hit'>) => amount >= DAMAGE * BESIDE * 0.9;
    const most = Math.max(
        ...row.map(({ id }) => hits.filter((hit) => hit.target === id && isSplash(hit)).length),
    );
    expect(new Set(hits.map(({ target }) => target)).size).toBe(3);
    expect(most, `of ${plain.join(', ')}`).toBe(1);
});
