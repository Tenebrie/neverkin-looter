import type { Actor, ActorDef, BuffDef, ClassBodyDef, Gender } from '../../sim/api.ts';
import { chase } from '../../sim/api.ts';
import { bodies } from '../allBodies.ts';
import { defineActor } from '../defineActor.ts';

/** How long one stands there, unless somebody is quicker. */
export const FOOL_SECONDS = 2;
const HEALTH = 60;

/** By the body and the gender of whoever leaves one behind, as it looks like them. */
const FOOL_KINDS = {
    human: { female: 'foolWoman', male: 'foolMan', nonbinary: 'foolEnby' },
    cervitaur: { female: 'foolDeerWoman', male: 'foolDeerMan', nonbinary: 'foolDeerEnby' },
    avian: { female: 'foolBirdWoman', male: 'foolBirdMan', nonbinary: 'foolBirdEnby' },
} as const satisfies Record<keyof typeof bodies, Record<Gender, string>>;
type Kinds = (typeof FOOL_KINDS)[keyof typeof FOOL_KINDS];

/** What someone leaves behind. */
export const getFoolKind = ({ body, gender = 'female' }: Pick<Actor, 'body' | 'gender'>) => {
    const kinds: Readonly<Record<string, Kinds>> = FOOL_KINDS;
    return (kinds[body ?? ''] ?? FOOL_KINDS.human)[gender];
};

/** A picture of a Hexdealer on a dying screen. It only stands there and is hit, see `theFool`. */
function defineFool({ height, models }: ClassBodyDef, gender: Gender): ActorDef {
    const looks = models?.['hexdealer'];
    if (!looks) throw new Error('A Hexdealer has no model in one of the bodies');
    return defineActor({
        name: 'The Fool',
        model: { name: looks[gender] ?? looks.female, color: 0xa868ff, height },
        team: 'players',
        unplayed: true,
        radius: 0.4,
        fixed: true,
        moveSpeed: 0,
        acceleration: 0,
        maxHealth: HEALTH,
        skills: [],
        // Only to look at whoever is closest.
        think: chase,
    });
}

export const fools = Object.fromEntries(
    Object.entries(FOOL_KINDS).flatMap(([body, kinds]) =>
        Object.entries(kinds).map(([gender, kind]) => [
            kind,
            defineFool(bodies[body as keyof typeof bodies], gender as Gender),
        ]),
    ),
) as Record<Kinds[keyof Kinds], ActorDef>;

export const foolBuffs = {
    /** It has this from the start, and is gone once it has taken all its health. */
    fading: {
        theme: { hot: 0xffffff, main: 0xb48cff, deep: 0x2c1170 },
        vfx: { glows: true, tints: true, mark: 'static' },
        wear: HEALTH / FOOL_SECONDS,
    },
} satisfies Record<string, BuffDef>;
