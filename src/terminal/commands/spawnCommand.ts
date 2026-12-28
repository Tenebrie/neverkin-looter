import type { UnitRankDef } from '../../sim/units.ts';
import { rollUnitSize } from '../../sim/units.ts';
import { getRandomInt } from '../../sim/rng.ts';
import { getActorDefOfKind, isPlayer } from '../../sim/content.ts';
import type { Rng } from '../../sim/rng.ts';
import { modifier, monster, number, unitRank } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, many, optional } from '../defineCommand.ts';

const MOST_UNITS = 30;
/** Of everyone at once, beyond which the game slows down rather than shows anything. */
const MOST_MONSTERS = 300;
/** How far apart units appear. */
const UNIT_GAP = 3;

/** Some of the modifiers that suit a unit of this size, as many as its rank has. */
function rollModifiers(rng: Rng, { modifiers, count, fits }: UnitRankDef, size: number): string[] {
    const left = modifiers.filter((name) => fits(name, size));
    const wanted = typeof count === 'number' ? count : getRandomInt(rng, ...count);
    return Array.from({ length: Math.min(wanted, left.length) }, () =>
        left.splice(getRandomInt(rng, 0, left.length - 1), 1),
    ).flat();
}

/** Whether units of a rank can have all of these at once. */
const canHave = (rank: UnitRankDef | undefined, chosen: readonly string[]): boolean =>
    rank !== undefined &&
    chosen.length <= Math.max(...[rank.count].flat()) &&
    chosen.every((one) => rank.modifiers.includes(one));

export const spawnCommand = defineWorldCommand({
    name: 'spawn',
    help: 'Adds whole units of a monster where you point, awake',
    details: [
        'With modifiers, it has exactly those. Without, a magic or rare unit rolls its own.',
        'Modifiers alone make the unit of the first rank that can have them all',
        'The level and difficulty are those of the rift you are in, or level 1 and the usual one',
    ],
    examples: ['spawn swarmRat rare', 'spawn brute --count 3 --modifier volatile --level 3'],
    args: { kind: monster, rank: optional(unitRank) },
    flags: {
        count: number({ label: 'units', least: 1, most: MOST_UNITS, isWhole: true }),
        modifier: many(modifier),
        level: number({ label: 'level', least: 1, most: 100, isWhole: true }),
    },
    run(
        { content, world, player, aim, simulation: { interventions } },
        { kind, rank: named, count = 1, modifier: chosen, level },
    ) {
        const ranks = content.unitRanks ?? {};
        const rank =
            named ??
            (chosen.length > 0
                ? Object.keys(ranks).find((name) => canHave(ranks[name], chosen))
                : undefined);
        if (chosen.length > 0 && rank === undefined)
            throw new CommandError(
                `No rank has all of these at once: ${chosen.join(', ')}. Name one to have them all the same`,
            );
        const def = getActorDefOfKind(content, kind);
        const rift = interventions.isInRift(player) ? world.rift : null;
        const strength = level ?? rift?.level ?? 1;
        const players = world.actors.filter((actor) => isPlayer(content, actor)).length;
        const crowd = content.rift?.getCrowdBuffs?.(players, strength, rift?.difficulty) ?? {};

        const sizes = Array.from({ length: count }, () => rollUnitSize(world.rng, def));
        const total = sizes.reduce((sum, size) => sum + size, 0);
        if (total > MOST_MONSTERS)
            throw new CommandError(
                `That would be ${total} monsters, and ${MOST_MONSTERS} is the most`,
            );
        return sizes.map((size, index) => {
            const special = rank === undefined ? undefined : ranks[rank];
            const modifiers =
                chosen.length > 0 ? chosen : special ? rollModifiers(world.rng, special, size) : [];
            const label = special?.createName?.(world.rng);
            const buffs = {
                ...(rank !== undefined && { [rank]: 1 }),
                ...Object.fromEntries(modifiers.map((name) => [name, 1])),
                ...crowd,
            };
            const angle = index * 2.4;
            const distance = UNIT_GAP * Math.sqrt(index);
            const at = {
                x: aim.x + Math.cos(angle) * distance,
                y: aim.y + Math.sin(angle) * distance,
            };
            interventions.spawnUnit(kind, size, at, player, {
                buffs,
                ...(label !== undefined && { label }),
            });
            const what = [rank, kind].filter(Boolean).join(' ');
            const traits = [label, ...modifiers].filter(Boolean).join(', ');
            return `Spawned ${size} ${what} at level ${strength}${traits && `: ${traits}`}`;
        });
    },
});
