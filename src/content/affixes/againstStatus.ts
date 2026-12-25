import type { AffixDef, StatName } from '../../sim/api.ts';
import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';
import type { ItemTag } from '../itemTags.ts';

// Against a status: a stat that only counts against enemies who have it. Every stat is a family, so that an
// item can have several against the same status, and a theme is something to look for. Those that attack are
// on gloves and weapons, on which a type's status asks for that type. Those that defend are on armor.

/** What a stat rolls at level 1, against a status that anyone can keep up. */
const OFFENCE = {
    might: { min: 4, max: 6 },
    precision: { min: 3, max: 4 },
    ferocity: { min: 8, max: 12 },
} as const satisfies Partial<Record<StatName, object>>;
const DEFENCE = {
    armor: { min: 6, max: 9 },
    thorns: { min: 5, max: 8 },
} as const satisfies Partial<Record<StatName, object>>;

type Offence = keyof typeof OFFENCE;
type Defence = keyof typeof DEFENCE;

/** How many times as much it is against someone who has lost control, which is short and takes work. */
const HELPLESS = 2;

interface Status {
    /** How texts call it, and the buff that it is. */
    word: string;
    buff: string;
    /** The type that leaves it, which weapons have to deal. Any weapon will do for one that skills cause. */
    type?: ItemTag;
    offence: Record<Offence, string>;
    /** Nobody helpless attacks, so there is nothing to defend against. */
    defence: Record<Defence, string> | 'helpless';
}

const STATUSES: readonly Status[] = [
    {
        ...{ word: 'Burning', buff: 'burning', type: 'fire' },
        offence: { might: 'of the Stoker', precision: 'of the Moth', ferocity: 'of the Bonfire' },
        defence: { armor: 'of the Oven Mitt', thorns: 'of the Hot Stove' },
    },
    {
        ...{ word: 'Shocked', buff: 'shocked', type: 'static' },
        offence: { might: 'of the Grid', precision: 'of the Lineworker', ferocity: 'of the Storm' },
        defence: { armor: 'of Rubber Soles', thorns: 'of the Loose Wire' },
    },
    {
        ...{ word: 'Chilled', buff: 'chilled', type: 'cold' },
        offence: {
            might: 'of the Cold Snap',
            precision: 'of the Icicle',
            ferocity: 'of Midwinter',
        },
        defence: { armor: 'of Thick Socks', thorns: 'of the Frosted Hedge' },
    },
    {
        ...{ word: 'Poisoned', buff: 'poisoned', type: 'nature' },
        offence: {
            might: 'of the Apothecary',
            precision: 'of the Mushroom Picker',
            ferocity: 'of the Viper',
        },
        defence: { armor: 'of the Herbalist', thorns: 'of the Nettle' },
    },
    {
        ...{ word: 'Bleeding', buff: 'wounded', type: 'physical' },
        offence: { might: 'of the Butcher', precision: 'of the Shark', ferocity: 'of the Surgeon' },
        defence: { armor: 'of the Bandage', thorns: 'of Rubbed-in Salt' },
    },
    {
        ...{ word: 'Frozen', buff: 'frozen', type: 'cold' },
        offence: {
            might: 'of the Ice Pick',
            precision: 'of the Sculptor',
            ferocity: 'of Shattering',
        },
        defence: 'helpless',
    },
    {
        ...{ word: 'Dazed', buff: 'dazed', type: 'kinetic' },
        offence: {
            might: 'of the Second Punch',
            precision: 'of the Cheap Shot',
            ferocity: 'of Ringing Ears',
        },
        defence: 'helpless',
    },
    {
        ...{ word: 'Stunned', buff: 'stunned' },
        offence: {
            might: 'of the Bell',
            precision: 'of the Sitting Duck',
            ferocity: 'of the Rude Awakening',
        },
        defence: 'helpless',
    },
    {
        ...{ word: 'Airborne', buff: 'airborne' },
        offence: {
            might: 'of the Volley',
            precision: 'of Clay Pigeons',
            ferocity: 'of the Juggler',
        },
        defence: 'helpless',
    },
];

const ON_ARMOR = { head: 'any', torso: 'any', legs: 'any', back: 'any', waist: 'any' } as const;

function defineAgainst(
    { word, buff, defence }: Status,
    stat: Offence | Defence,
    name: string,
    rollsOn: NonNullable<AffixFamily['rollsOn']>,
): [id: string, AffixDef] {
    const { min, max } = { ...OFFENCE, ...DEFENCE }[stat];
    const times = defence === 'helpless' ? HELPLESS : 1;
    const def = defineAffix({
        name,
        kind: 'suffix',
        family: `${stat}Against`,
        rollsOn,
        tiers: [{ level: 1, min: min * times, max: max * times }],
        grows: true,
        against: {
            text: `{stat} against [[${word}]] enemies`,
            holds: (target) => target.has(buff),
            stats: (value) => ({ [stat]: value }),
        },
    });
    // By the buff, so that items keep their affixes when its name changes.
    return [`${stat}Against${buff.charAt(0).toUpperCase()}${buff.slice(1)}`, def];
}

const entriesOf = <Name extends string>(names: Readonly<Record<Name, string>>) =>
    Object.entries(names) as [Name, string][];

/** All of them, by ids such as `mightAgainstBurning`. */
export const againstStatus: Readonly<Record<string, AffixDef>> = Object.fromEntries(
    STATUSES.flatMap((status) => {
        const { type, offence, defence } = status;
        const weapon = type === undefined ? 'any' : ([type] as const);
        return [
            ...entriesOf(offence).map(([stat, name]) =>
                defineAgainst(status, stat, name, { weapon, hands: 'any' }),
            ),
            ...(defence === 'helpless'
                ? []
                : entriesOf(defence).map(([stat, name]) =>
                      defineAgainst(status, stat, name, ON_ARMOR),
                  )),
        ];
    }),
);
