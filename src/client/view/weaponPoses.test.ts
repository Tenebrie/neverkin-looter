import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createViewBuilder } from './viewBuilder.ts';

/** What the body of someone does who has just used a skill with these weapons in hand. */
function getPoseWith(kind: string, skill: string, weapons: readonly string[], swings = 0) {
    const world = createWorld(1);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
    const [mainHand, offHand] = weapons.map((one) => ({ id: world.nextId++, kind: one }));
    actor.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    actor.action = { skill, elapsed: 0, executed: false, aim: { x: 1, y: 0 } };
    actor.swings = swings;
    const [view] = createViewBuilder(content).view([actor], { x: 0, y: 0 }, 0).actors;
    return view?.pose;
}

it.each([
    ['ribbonLash', [], 'lash'],
    ['ribbonLash', ['silverNeedle'], 'lash'],
    ['ribbonLash', ['harbourCutlass'], 'slash'],
    // Nothing is shot from it, so she doesn't shoot.
    ['ribbonLash', ['flarePistol'], 'lash'],
    ['aerialVolley', ['flarePistol'], 'quickShot'],
    ['aerialSlam', ['ashSpear'], 'jab'],
    ['aerialCut', ['harbourCutlass'], 'slash'],
    ['fabulousDraw', ['tarotDeck'], 'deal'],
    ['fabulousDrawSpear', ['ashSpear'], 'jab'],
    ['fabulousDrawStaffHeavy', ['lightningStaff'], 'powerShot'],
    // It says what it looks like, whatever is in hand.
    ['stitch', ['harbourCutlass'], 'stitch'],
])('%s with %j looks like %s', (skill, weapons, pose) => {
    const kind = skill.startsWith('fabulousDraw') ? 'hexdealer' : 'dancer';
    expect(getPoseWith(kind, skill, weapons)?.name).toBe(pose);
});

it('shoots from the left hand when it is its turn', () => {
    const [first, second] = [0, 1].map((swings) => {
        return getPoseWith('dancer', 'ribbonLash', ['flarePistol', 'rivetGun'], swings);
    });
    expect(first?.isLeft).toBeUndefined();
    expect(second?.isLeft).toBe(true);
});
