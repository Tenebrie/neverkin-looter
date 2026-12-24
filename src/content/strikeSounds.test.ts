import { expect, it } from 'vitest';
import { content } from './gameContent.ts';

it('strikes with hooves wherever the hooves strike, and hardest with the hind ones', () => {
    const { hoofboxing, hoofboop, stampede, hindKick } = content.skills;
    for (const { vfx } of [hoofboxing, hoofboop, stampede])
        expect(vfx.strike).toEqual({ material: 'hoof' });
    expect(hindKick.vfx.strike).toEqual({ material: 'hoof', lands: 'slam' });
});
