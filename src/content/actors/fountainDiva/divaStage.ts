import type { Actor, SkillContext, Vec2 } from '../../../sim/api.ts';

// Where everything is on the Fountain Diva's stage, in metres from where she stands at first. The fountain is behind her,
// towards -y, and everyone else in front of her.

/** Fields of the fountain: every other one is round, and the rest are stars. */
export type FieldKind = 'round' | 'star';

/** How far apart the middles of two fields are, how far each reaches, and how many there are to each side in every row. Between four of them, water of both
 * kinds reaches whoever stands there, so that nobody can stay in one place. */
const FIELD_GAP = 4;
export const FIELD_RADIUS = 2.4;
const ROWS = [4, 4, 3, 2] as const;

export const FIELDS: readonly { kind: FieldKind; x: number; y: number }[] = ROWS.flatMap(
    (aside, row) =>
        Array.from({ length: aside * 2 + 1 }, (_, index) => index - aside)
            // She stands on the one in the middle of the first row.
            .filter((column) => row > 0 || column !== 0)
            .map((column) => ({
                kind: (column + row) % 2 === 0 ? ('round' as const) : ('star' as const),
                x: column * FIELD_GAP,
                y: row * FIELD_GAP,
            })),
);

/** Each loudspeaker sings to a third of the stage. */
export const VOICES = ['left', 'middle', 'right'] as const;
export type Voice = (typeof VOICES)[number];
const THIRD = Math.PI / 3;
/** How far she can be heard. */
export const EARSHOT = 19;
/** How much further back the outer two reach, to whoever hides beside the fountain. */
const BESIDE = Math.PI / 4;
/** What each fills. Down the screen is +y, so the left of the screen is behind the other two, as angles go. */
export const CONES: Readonly<Record<Voice, { facing: number; arc: number }>> = {
    right: { facing: (THIRD - BESIDE) / 2, arc: THIRD + BESIDE },
    middle: { facing: Math.PI / 2, arc: THIRD },
    left: { facing: Math.PI - (THIRD - BESIDE) / 2, arc: THIRD + BESIDE },
};
/** Which way from her each stands. */
const SPEAKER_ANGLES: Readonly<Record<Voice, number>> = {
    right: THIRD / 2,
    middle: THIRD * 1.5,
    left: THIRD * 2.5,
};
/** How far from her they stand. */
const SPEAKERS_AT = 3.4;

/** Where those come in who are late for the show, by the doors on both sides. */
export const LATECOMERS: readonly Vec2[] = [-1, 1].flatMap((side) =>
    [3.5, 5, 6.5].map((y) => ({ x: side * 15.5, y })),
);

/** What she remembers. */
export interface DivaMemory {
    home?: Vec2;
    /** Whom the light was on last, by id. */
    star?: number;
}

/** Where the middle of the stage is, wherever she has danced to. */
export const getHome = ({ position, memory }: Pick<Actor, 'position' | 'memory'>): Vec2 =>
    (memory as DivaMemory | undefined)?.home ?? position;

export function getSpeakerSpot(home: Vec2, voice: Voice): Vec2 {
    const facing = SPEAKER_ANGLES[voice];
    return {
        x: home.x + Math.cos(facing) * SPEAKERS_AT,
        y: home.y + Math.sin(facing) * SPEAKERS_AT,
    };
}

/** Which loudspeakers of those around her are gone. She doesn't walk while they matter. */
export const listBroken = (diva: Readonly<Actor>, everyone: readonly Readonly<Actor>[]): Voice[] =>
    VOICES.filter((voice) => {
        const spot = getSpeakerSpot(diva.position, voice);
        return !everyone.some(
            ({ kind, health, position }) =>
                kind === 'loudspeaker' &&
                health > 0 &&
                Math.hypot(position.x - spot.x, position.y - spot.y) < 1,
        );
    });

/** All fields of a kind warn for this long, and then water shoots out of them. */
export async function playFields(
    ctx: Pick<SkillContext, 'user' | 'telegraph' | 'explode'>,
    kind: FieldKind,
    seconds: number,
    damage: number,
): Promise<void> {
    const home = getHome(ctx.user);
    const spots = FIELDS.filter((field) => field.kind === kind).map(({ x, y }) => ({
        x: home.x + x,
        y: home.y + y,
    }));
    const how = { variant: kind };
    await Promise.all(spots.map((spot) => ctx.telegraph(spot, FIELD_RADIUS, seconds, how)));
    for (const spot of spots) ctx.explode(spot, FIELD_RADIUS, damage, how);
}
