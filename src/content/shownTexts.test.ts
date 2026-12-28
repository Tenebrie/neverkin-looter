import { expect, it } from 'vitest';
import { listShownTexts } from '../client/shownTexts.ts';
import { content } from './gameContent.ts';

const listIds = (options?: { everyWeapon: boolean }) =>
    listShownTexts(content, options).map(([where]) => where);

it('lists a skill that every weapon changes once, or with every weapon if asked', () => {
    const count = (ids: string[]) => ids.filter((id) => id.startsWith('skills.ribbonLash')).length;
    expect(count(listIds())).toBe(1);
    expect(count(listIds({ everyWeapon: true }))).toBe(
        // Bare hands on top.
        Object.keys(content.weaponKinds).length + 1,
    );
});

it('leaves out skills that no class has, and has what implicits say', () => {
    const ids = listIds({ everyWeapon: true });
    expect(ids).not.toContain('skills.strike');
    expect(ids).toContain('skills.leap');
    expect(ids).toContain('implicits.beekeepersVeil');
});

it('says what each pellet of a shotgun deals', () => {
    const texts = Object.fromEntries(listShownTexts(content, { everyWeapon: true }));
    expect(texts['skills.ribbonLashShotgun']).toMatch(
        /^Shoot a bunch of pellets, each for \d+% of \d+ damage\./,
    );
});
