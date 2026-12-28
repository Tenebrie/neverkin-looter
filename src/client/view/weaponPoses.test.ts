import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { describeEventEffects } from './eventEffects.ts';
import { createRecentHits } from './recentHits.ts';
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
    ['ribbonLashBareHands', [], 'jab'],
    ['ribbonLash', ['silverNeedle'], 'stitch'],
    ['ribbonLashSword', ['harbourCutlass'], 'slash'],
    ['ribbonLashHandgun', ['flarePistol'], 'quickShot'],
    // She spins, whatever goes round with her.
    ['pirouetteSword', ['harbourCutlass'], 'pirouette'],
    ['pirouetteHandgun', ['flarePistol'], 'pirouette'],
    // It is thrown open with the arm, so a pistol doesn't shoot.
    ['fanDance', ['flarePistol'], 'wideLash'],
    ['aerialSlamHandgun', ['flarePistol'], 'quickShot'],
    ['aerialSlam', ['ashSpear'], 'jab'],
    ['aerialSlamSword', ['harbourCutlass'], 'slash'],
    ['fabulousDraw', ['tarotDeck'], 'deal'],
    ['fabulousDrawSpear', ['ashSpear'], 'jab'],
    ['fabulousDrawStaffHeavy', ['lightningStaff'], 'powerShot'],
    // It says what it looks like, whatever is in hand.
    ['stitch', ['harbourCutlass'], 'stitch'],
])('%s with %j looks like %s', (skill, weapons, pose) => {
    const kind = skill.startsWith('fabulousDraw') ? 'hexdealer' : 'dancer';
    expect(getPoseWith(kind, skill, weapons)?.name).toBe(pose);
});

it('does a move with either hand when both attack at once', () => {
    const moves = (...held: string[]) => {
        const kind = held[0] === 'flarePistol' ? 'Handgun' : 'Sword';
        const { name, left, isLeft } =
            getPoseWith('hexdealer', `fabulousDraw${kind}Heavy`, held, 1) ?? {};
        return { name, left, isLeft };
    };
    expect(moves('harbourCutlass', 'harbourCutlass')).toEqual({
        name: 'overhead',
        left: 'overhead',
    });
    expect(moves('harbourCutlass', 'flarePistol')).toEqual({ name: 'overhead', left: 'powerShot' });
    expect(moves('flarePistol', 'harbourCutlass')).toEqual({ name: 'powerShot', left: 'overhead' });
    expect(moves('harbourCutlass').left).toBeUndefined();
});

it('shows both at once side by side, each in the colours of its own weapon', () => {
    const world = createWorld(1);
    const actor = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 });
    const turned = (id: number, affix: string) => ({
        ...{ id, kind: 'nailGun', level: 1 },
        affixes: [{ id: affix, value: 1 }],
    });
    const worn = { mainHand: turned(1, 'kindled'), offHand: turned(2, 'rimebound') };
    actor.inventory = { bag: [], worn };
    const shots = [0, 1].flatMap((hand) =>
        describeEventEffects(
            content,
            {
                ...{ type: 'skill', actor: actor.id, kind: actor.kind, hand },
                ...{ skill: 'fabulousDrawHandgunHeavy', position: { x: 0, y: 0 }, facing: 0 },
            },
            new Map([[actor.id, actor]]),
            createRecentHits(content),
        ),
    );
    expect(shots.map(({ look }) => look)).toEqual(['fire', 'cold']);
    // Facing along x, their right is where y grows.
    expect(shots.map(({ position }) => Math.sign(position.y))).toEqual([1, -1]);
    expect(shots.map(({ isLeft }) => isLeft ?? false)).toEqual([false, true]);
});

it('shoots from the left hand when it is its turn', () => {
    const [first, second] = [0, 1].map((swings) => {
        return getPoseWith('dancer', 'ribbonLashHandgun', ['flarePistol', 'rivetGun'], swings);
    });
    expect(first?.isLeft).toBeUndefined();
    expect(second?.isLeft).toBe(true);
});
