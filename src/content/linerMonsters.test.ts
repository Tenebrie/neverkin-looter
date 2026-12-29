import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import { places } from './allPlaces.ts';

const LINER = ['waiter', 'couple', 'steamerTrunk', 'footsteps'] as const;

describe('the monsters of the liner', () => {
    it.each(LINER)('gets at someone and hurts them: %s', async (kind) => {
        const { spawn, run } = createSmallFight();
        const someone = spawn('bystander', [0, 0]);
        spawn(kind, [9, 3]);
        const { health } = someone;
        expect(await run(12, () => someone.health < health)).toBe(true);
    });

    it('live on the liner, and nowhere else', () => {
        for (const [name, { monsters }] of Object.entries(places)) {
            const living = monsters.flat().map(({ kind }) => kind as string);
            for (const kind of LINER) expect(living.includes(kind)).toBe(name === 'longWaltz');
        }
    });

    it('has a Trunk that passes for luggage until someone is close', async () => {
        const { spawn, run } = createSmallFight();
        const someone = spawn('bystander', [0, 0]);
        const trunk = spawn('steamerTrunk', [8, 0]);
        trunk.asleep = true;
        await run(2);
        expect(trunk.asleep).toBe(true);
        someone.position = { x: 4, y: 0 };
        await run(0.5);
        expect(trunk.asleep).toBe(false);
    });
});
