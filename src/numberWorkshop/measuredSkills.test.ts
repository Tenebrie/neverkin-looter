import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import type { GearMeasurements } from './measurements.ts';
import measuredGear from './measuredGear.json';

it('only names skills that the game has, or else it needs to be measured again', () => {
    const { builds } = measuredGear as unknown as GearMeasurements;
    const used = new Set(builds.flatMap(({ skills }) => skills));
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((skill) => !Object.hasOwn(content.skills, skill))).toEqual([]);
});
