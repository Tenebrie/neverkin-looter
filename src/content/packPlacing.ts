import type { Dungeon, PlacedMonster, Placement, Prop, PropDef, Rng } from '../sim/api.ts';
import { getFacing, getNextFloat, hasStraightWay } from '../sim/api.ts';
import { props } from './allProps.ts';
import type { PlaceDef } from './definePlace.ts';
import { getDifficultyBuff } from './difficulties.ts';
import type { Pack } from './monsterPacks.ts';
import { pick } from './randomPicks.ts';
import { countGoingEasy } from './warnedAttacks.ts';

// How packs become monsters that stand somewhere, wherever that is.

/** The length of a cell's side. */
export const CELL = 2;

export type Spot = Placement['position'];

export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** How far from a chest monsters stand at least, so that none stands in it. */
const AROUND_CHEST = 2;

/** The members of a unit, where they stand. */
export type PlacedUnit = PlacedMonster[];

/** How large the bodies are that need a straight way back to the middle of their pack. */
export const BODY = 0.5;
/** How wide the place of a pack is at most, however many they are. */
const WIDEST = 12;
/** How many places are tried for each monster, before it stands in the middle of its pack. */
const TRIES = 12;

/** How far everyone stands from the middle of what falls over at a touch, in metres. */
const CLEAR = 0.85;
const isFragile = (kind: string): boolean => {
    const all: Readonly<Record<string, PropDef>> = props;
    return all[kind]?.topples !== undefined;
};
/** How far from what it is taken for someone stands, at least and at most. Far enough for both to have room. */
const BESIDE = [1.2, 2.6] as const;

/** Where a pack goes. */
interface Camp {
    dungeon: Dungeon;
    spot: Spot;
    /** Some things to stay away from. */
    chests: readonly Spot[];
    /** What stands in the room. */
    props: readonly Prop[];
    /** See `Newcomer.standsAmong`. */
    newcomers: PlaceDef['monsters'];
}

/** What stands in reach of a camp that this kind is easily taken for. */
function listLookalikes(
    { dungeon, spot, props, newcomers }: Camp,
    kind: string | undefined,
): Prop[] {
    const { standsAmong = [] } = newcomers.flat().find((one) => one.kind === kind) ?? {};
    return props.filter(
        (prop) =>
            standsAmong.includes(prop.kind) &&
            distance(prop.position, spot) < WIDEST &&
            hasStraightWay(dungeon, spot, prop.position, BODY),
    );
}

/** Puts a pack around a spot, where nothing is between it and that, so that no corner splits it. */
export function gather(rng: Rng, pack: Pack, camp: Camp): PlacedUnit[] {
    const { dungeon, spot, chests } = camp;
    // One can stand where these are, but would knock them over.
    const fragile = camp.props.filter(({ kind }) => isFragile(kind));
    const spread = Math.min(WIDEST, 1.5 + pack.flat().length);
    const aside = () => (getNextFloat(rng) - 0.5) * spread;
    const besides = ({ x, y }: Spot): Spot => {
        const [angle, away] = [getNextFloat(rng) * Math.PI * 2, getNextFloat(rng)];
        const far = BESIDE[0] + (BESIDE[1] - BESIDE[0]) * away;
        return { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far };
    };
    /** Those who stand beside something, which keep apart so that each looks like one more of it. */
    const beside: Spot[] = [];
    const findPlace = (lookalike?: Prop): Spot => {
        for (let i = 0; i < TRIES; i++) {
            const near = lookalike
                ? besides(lookalike.position)
                : { x: spot.x + aside(), y: spot.y + aside() };
            const isAway = chests.every((chest) => distance(near, chest) >= AROUND_CHEST);
            const isFree =
                fragile.every(({ position }) => distance(near, position) >= CLEAR) &&
                (!lookalike || beside.every((one) => distance(near, one) >= BESIDE[0]));
            if (!isAway || !isFree || !hasStraightWay(dungeon, spot, near, BODY)) continue;
            if (lookalike) beside.push(near);
            return near;
        }
        // Where there is no room beside it, somewhere else around the spot.
        return lookalike ? findPlace() : spot;
    };
    return pack.map((unit) => {
        const [first, ...others] = listLookalikes(camp, unit[0]?.kind);
        // The whole unit beside the same one, so that it wakes together.
        const lookalike = first && pick(rng, [first, ...others]);
        const { turn } = lookalike ?? {};
        return unit.map((monster) => ({
            ...monster,
            position: findPlace(lookalike),
            ...(turn !== undefined && { facing: getFacing(turn) }),
        }));
    });
}

/** More players have more to do, and it stays the same fight. Deeper and harder rifts are stronger. */
export const getCrowdBuffs = (players: number, level: number, difficulty?: string) => ({
    crowded: players - 1,
    riftborn: level - 1,
    goingEasy: countGoingEasy(level),
    ...getDifficultyBuff(level, difficulty),
});

/** Everyone in these units, who know each other from now on. */
export const joinUnits = (
    units: readonly PlacedUnit[],
    crowd: Readonly<Record<string, number>>,
): PlacedMonster[] =>
    units.flatMap((unit, id) =>
        unit.map((monster) => ({
            ...monster,
            buffs: { ...monster.buffs, ...crowd },
            unit: { id, size: unit.length },
        })),
    );
