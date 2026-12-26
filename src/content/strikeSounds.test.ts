import { expect, it } from 'vitest';
import { content } from './gameContent.ts';

it('strikes with hooves wherever the hooves strike, and hardest with all of them or the hind ones', () => {
    const { hoofboxing, hoofboop, stampede, hindKick } = content.skills;
    for (const { vfx } of [hoofboxing, hoofboop]) expect(vfx.strike).toEqual({ material: 'hoof' });
    for (const { vfx } of [stampede, hindKick])
        expect(vfx.strike).toEqual({ material: 'hoof', lands: 'slam' });
});
