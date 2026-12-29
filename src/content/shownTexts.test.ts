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

it('says how many pellets a shotgun fires, and what each deals', () => {
    const texts = Object.fromEntries(listShownTexts(content, { everyWeapon: true }));
    const { count = 0 } = content.items.ballastGun.weapon?.pellets ?? {};
    const share = '\\d+% of \\d+ damage\\.';
    expect(texts['skills.ribbonLashShotgun']).toMatch(
        new RegExp(
            `^Shoot ${count} pellets, each for ${share} Every third attack is a \\[\\[Heavy Attack\\]\\]: shoot ${count * 2} pellets from both barrels at once, each for \\d+% as much\\.`,
        ),
    );
    expect(texts['skills.judgementShotgun']).toMatch(
        new RegExp(`: shoot ${count * 2} pellets from both barrels at once, each for ${share}`),
    );
    expect(texts['skills.pirouetteShotgun']).toMatch(
        new RegExp(`^Shoot \\d+ pellets in all directions, each for ${share}`),
    );
});
