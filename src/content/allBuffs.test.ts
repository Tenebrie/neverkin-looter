import { expect, it } from 'vitest';
import { buffs } from './allBuffs.ts';

it('gives every buff that players see an icon, unless it shows as a bar', () => {
    const withoutIcon = Object.entries(buffs).flatMap(([name, def]) =>
        'name' in def && !('icon' in def) && !('tile' in def && def.tile === 'gauge') ? [name] : [],
    );
    expect(withoutIcon).toEqual([]);
});
