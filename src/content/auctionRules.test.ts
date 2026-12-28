import { describe, expect, it } from 'vitest';
import { listMonsterSkills, tryAttack } from '../../tests/support/tryAttack.ts';
import { auction, TYPICAL_HEALTH } from './auctionRules.ts';
import { content as game } from './gameContent.ts';

describe('the price of an attack', () => {
    it.each(listMonsterSkills(game))(
        'is what $skill of a $kind really deals, or a share of it with a warning',
        async ({ kind, skill }) => {
            const { price, dealt, hasMarks } = await tryAttack(game, kind, skill);
            const paid = game.skills[skill as 'claw'].isWarned ? auction.warnedCost : 1;
            expect(price * TYPICAL_HEALTH).toBeCloseTo(dealt * paid, 5);
            // Whatever is free does nothing to players at all.
            if (price === 0) expect(hasMarks).toBe(false);
        },
    );

    it('counts what makes someone special, but not their level, as players grow too', async () => {
        const plain = await tryAttack(game, 'grunt', 'claw');
        const magic = await tryAttack(game, 'grunt', 'claw', { magic: 1 });
        const deep = await tryAttack(game, 'grunt', 'claw', { riftborn: 10 });
        expect(magic.price).toBeGreaterThan(plain.price);
        expect(magic.price * TYPICAL_HEALTH).toBeCloseTo(magic.dealt, 5);
        expect(deep.dealt).toBeCloseTo(plain.dealt * 2, 5);
        expect(deep.price).toBeCloseTo(plain.price, 5);
    });
});
