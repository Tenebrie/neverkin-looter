// What strikes sound like, by what happens and by what strikes. Of all this, the simulation only goes by what weapons
// strike with, see `SkillDef.needs`. Which sounds there are is known only to the client.

/** What someone can hear of a strike that reaches its target: an ordinary hit, or something heavy. */
export const LANDINGS = ['hit', 'slam'] as const;
export type Landing = (typeof LANDINGS)[number];

/** Everything that can be heard of a strike. The swing is there also when it hits nothing. */
export const STRIKE_MOMENTS = ['swing', ...LANDINGS] as const;
export type StrikeMoment = (typeof STRIKE_MOMENTS)[number];

/** What strikes. */
export const STRIKE_MATERIALS = ['blade', 'point', 'blunt', 'hoof', 'shot', 'magic'] as const;
export type StrikeMaterial = (typeof STRIKE_MATERIALS)[number];

/** How a skill strikes, if not as the weapon in use does. */
export type SkillStrike =
    | { material: StrikeMaterial; lands?: Landing }
    /** With the weapon, but heavier. */
    | { lands: Landing };
