import type { Actor, SelfContext, SkillContext, SkillDef, Vec2, WeaponDef } from '../sim/api.ts';
import type { Struck } from './attacks/attackShapes.ts';
import type { AttackDef, AttackStyle, WeaponAttacks } from './attacks/weaponAttacks.ts';
import { bareHands, HEAVY, turnAround, weaponAttacks } from './attacks/weaponAttacks.ts';
import { CAST_PACE, definePlayerSkill } from './defineSkill.ts';
import type { WeaponKind } from './weaponKinds.ts';
import { weaponKinds } from './weaponKinds.ts';

/** What a weapon skill hears of when its attack hits. It comes once for each enemy, however many shots hit them. */
export interface AttackHit {
    targets: readonly Actor[];
    /** The middle of them. */
    at: Vec2;
    /** Whether nobody was hit by this attack before, with either weapon. What fills a resource goes by this. */
    isFirst: boolean;
    isHeavy: boolean;
    /** Whether it was shot at them, rather than swung. */
    isShot: boolean;
    /** Which way the attack went, for whatever pushes. Its user may have turned since. */
    facing: number;
    /**
     * Of these, those that this attack hasn't reached yet, who then count as hit. For what a hit sets off around it, so
     * that it does the same to nobody twice.
     */
    reach: (others: readonly Actor[]) => Actor[];
}

type OwnVfx = Pick<NonNullable<SkillDef['vfx']>, 'withBuff' | 'variants' | 'isCloth' | 'trail'>;

/** `damage` is the share that each attack deals. A heavy one after light ones deals `HEAVY.damage` times as much. */
type Values = Record<string, number> & { damage: number };

/**
 * Which attacks of the weapon a skill consists of: only light ones, one that goes in every direction at once, a heavy one
 * alone, or so many light ones and then a heavy one, which the buff counts and forgets after a while.
 */
export type WeaponCombo = 'light' | 'allAround' | 'heavy' | { lights: number; buff: string };

/** What a weapon skill is with any weapon. The rest comes from the attacks of the weapon, see `weaponAttacks.ts`. */
export interface WeaponSkillDef<Own extends Values, Combo extends WeaponCombo = WeaponCombo>
    extends
        Required<Pick<SkillDef<Own>, 'name' | 'icon' | 'theme' | 'category' | 'values'>>,
        Pick<
            SkillDef<Own>,
            | 'scales'
            | 'adds'
            | 'isUnfinished'
            | 'canUse'
            | 'getReadiness'
            | 'shines'
            | 'changeSelf'
            | 'outlivesUser'
            | 'growsBy'
            | 'knockback'
        > {
    /** What it is called and looks like with weapons that attack in another way than its main one. */
    styles?: Partial<Record<AttackStyle, Partial<Pick<SkillDef, 'name' | 'icon'>>>>;
    /** Stands after what the attacks do. */
    description: (values: Own, style: AttackStyle) => string;
    /** On top of what each attack shows. */
    vfx?: OwnVfx;
    /** The same for a heavy attack after light ones, if it shows something else. */
    heavyVfx?: Combo extends string ? never : OwnVfx;
    /** Seconds that each attack winds up and recovers. A heavy one after light ones takes longer, see `HEAVY`. */
    pace: Pick<SkillDef, 'windup' | 'recovery'>;
    combo: Combo;
    /** Only for what is a single attack, as all others go on and on. */
    cooldown?: Combo extends 'heavy' | 'allAround' ? NonNullable<SkillDef['cooldown']> : never;
    /**
     * How its heavy attacks use two weapons: as two attacks at once, each in full, which goes without saying, or as
     * one attack of the main hand with the damage and the types of both.
     */
    twoWeapons?: Combo extends 'light' | 'allAround' ? never : 'double' | 'combined';
    /** How far a single shot may go past someone and still meet them, for a skill that has to hit. */
    margin?: number;
    /** As it takes effect, before anyone is hit. Once in each use, however many weapons attack. */
    onStart?: (ctx: SkillContext<Own>) => void;
    /**
     * Where the attack comes down first, whether or not it hits anyone. Once in each use, for that of the main hand. `isSlam`
     * is whether the attack shows by itself that it hit the ground there.
     */
    onLand?: (ctx: SkillContext<Own>, at: Vec2, isSlam: boolean) => void | Promise<void>;
    /** What it returns doesn't matter, but if that is a promise, `onEnd` waits for it. */
    onHit?: (ctx: SkillContext<Own>, hit: AttackHit) => unknown;
    /** Once all that a weapon's attack fired has landed and `onHit` is done, with everyone whom it hit, dead or alive. */
    onEnd?: (ctx: SkillContext<Own>, hit: readonly Actor[]) => void | Promise<void>;
}

type Suffix = '' | 'BareHands' | Capitalize<WeaponKind>;
/** Only a combo of both has a heavy attack beside the light one. */
export type WeaponSkillName<Name extends string, Combo extends WeaponCombo = WeaponCombo> =
    `${Name}${Suffix}` | (Combo extends string ? never : `${Name}${Suffix}Heavy`);

const ORDINALS: Readonly<Record<number, string>> = { 2: 'second', 3: 'third', 4: 'fourth' };
const toPercent = (share: number) => `${Math.round(share * 100)}%`;
/** An attack's words with a weapon, and the share of its damage that each pellet deals, if it fires any. */
function describeShots(
    { words, fan, getPelletShare }: Pick<AttackDef, 'words' | 'fan' | 'getPelletShare'>,
    weapon: WeaponDef | undefined,
): { words: string; each?: number } {
    const tell = (pellets: string) => (typeof words === 'string' ? words : words(pellets));
    if (!fan || !getPelletShare || !weapon?.pellets) return { words: tell('pellets') };
    return { words: tell(`${fan(weapon).shots} pellets`), each: getPelletShare(weapon) };
}
/** How the text of an attack begins: what it does `for 5 damage`, or `for 180% of 5 damage` if it deals so many times as much. */
function describeAttack(attack: AttackDef, amount: string, weapon?: WeaponDef, times = 1): string {
    const { words, each } = describeShots(attack, weapon);
    if (each !== undefined) return `${words}, each for ${toPercent(each * times)} of ${amount}`;
    return `${words} for ${times === 1 ? '' : `${toPercent(times)} of `}${amount}`;
}
/** The same for the heavy attack of a combo, after its light one. Pellets are compared with those. */
function describeLast({ light, heavy }: WeaponAttacks, weapon?: WeaponDef): string {
    const [{ each: before }, { words, each }] = [
        describeShots(light, weapon),
        describeShots(heavy, weapon),
    ];
    return before === undefined || each === undefined
        ? describeAttack(heavy, 'that', weapon, HEAVY.damage)
        : `${words}, each for ${toPercent((each * HEAVY.damage) / before)} as much`;
}
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Tells of everyone only once in each use, so that more shots or weapons are never worth more than what they deal. */
function oncePerEnemy(
    { met }: Pick<SkillContext, 'met'>,
    attack: Pick<AttackHit, 'isHeavy' | 'isShot' | 'facing'>,
    onHit: (hit: AttackHit) => void,
): (struck: Struck) => void {
    const reach = (others: readonly Actor[]) => {
        const fresh = others.filter(({ id }) => !met.has(id));
        for (const { id } of fresh) met.add(id);
        return fresh;
    };
    return ({ targets, at }) => {
        const isFirst = met.size === 0;
        const fresh = reach(targets);
        if (fresh.length > 0) onHit({ ...attack, targets: fresh, at, isFirst, reach });
    };
}

/**
 * Defines a skill that attacks with whatever is in hand: a version for every kind of weapon and for bare hands, by their
 * names, and another one of each for the heavy attack at the end of a combo. Classes list `name`, which is the one for
 * `main`, and the weapon picks the others.
 */
export function defineWeaponSkill<
    Name extends string,
    Own extends Values,
    const Combo extends WeaponCombo,
>(
    name: Name,
    main: WeaponKind,
    def: WeaponSkillDef<Own, Combo>,
): Record<WeaponSkillName<Name, Combo>, SkillDef>;
export function defineWeaponSkill<Own extends Values>(
    name: string,
    main: WeaponKind,
    def: WeaponSkillDef<Own>,
): Record<string, SkillDef> {
    const {
        combo,
        pace,
        cooldown,
        margin,
        onStart,
        onLand,
        onHit,
        onEnd,
        changeSelf,
        vfx,
        heavyVfx = vfx,
        description,
        values,
        styles = {},
        twoWeapons = 'double',
        ...rest
    } = def;
    const others = (Object.keys(weaponAttacks) as WeaponKind[]).filter((kind) => kind !== main);
    const nameFor = (kind: string) => `${name}${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;

    const build = (
        attack: AttackDef,
        needs: WeaponKind | 'melee',
        {
            style,
            isHeavy,
            times = { windup: 1, recovery: 1, damage: 1 },
            count,
            ownVfx = vfx,
        }: {
            style: AttackStyle;
            isHeavy: boolean;
            /** How much longer it takes and more it deals than the skill says. */
            times?: Record<keyof typeof HEAVY, number>;
            /** What it does to the combo that it is a part of. */
            count?: (self: SelfContext) => void;
            ownVfx?: OwnVfx | undefined;
        },
    ) => {
        const { area, carries, fan } = attack;
        const isShot = style === 'shot';
        /** Only a gun pushes back whoever fires it. One leans into what is thrown or cast. */
        const kicks = needs !== 'melee' && weaponKinds[needs].strikes === 'shot';
        const isSlam = attack.vfx.explosion === 'slam';
        return {
            ...rest,
            ...styles[style],
            twoWeapons: isHeavy ? twoWeapons : ('inTurn' as const),
            vfx: { ...attack.vfx, ...ownVfx },
            needs,
            windup: pace.windup * times.windup,
            recovery: pace.recovery * times.recovery,
            ...(cooldown !== undefined && { cooldown }),
            moveFactor: CAST_PACE,
            attack: isHeavy ? ('heavy' as const) : ('light' as const),
            steps: kicks ? ('back' as const) : ('in' as const),
            area,
            ...(carries && { carries }),
            ...((area.arc ?? 0) >= Math.PI * 2 && { hitsAllAround: true }),
            values,
            ...(isShot && { outlivesUser: true }),
            ...(fan &&
                ({ fanBy: (_values, _self, weapon) => fan(weapon) } satisfies Pick<
                    SkillDef,
                    'fanBy'
                >)),
            changeSelf(self: SelfContext) {
                changeSelf?.(self);
                count?.(self);
            },
            async execute(ctx: SkillContext<Own>) {
                const { facing } = ctx.user;
                // With both weapons at once, the main hand speaks for both.
                const leads = ctx.side !== -1;
                if (leads) onStart?.(ctx);
                const hit: Actor[] = [];
                const told: unknown[] = [];
                const onStruck = oncePerEnemy(ctx, { isHeavy, isShot, facing }, (one) => {
                    hit.push(...one.targets);
                    const reach = (more: readonly Actor[]) => {
                        const fresh = one.reach(more);
                        hit.push(...fresh);
                        return fresh;
                    };
                    told.push(onHit?.(ctx, { ...one, reach }));
                });
                const listener = {
                    onStruck,
                    onLand: leads ? (at: Vec2) => told.push(onLand?.(ctx, at, isSlam)) : undefined,
                };
                await attack.strike(ctx, ctx.values.damage * times.damage, listener, margin);
                await Promise.all(told);
                await onEnd?.(ctx, hit);
            },
        };
    };

    const buildAll = (
        own: string,
        needs: WeaponKind | 'melee',
        attacks: WeaponAttacks,
        variations?: readonly string[],
    ): [string, SkillDef][] => {
        const { style, light, heavy } = attacks;
        const listed = variations && { variations };
        if (typeof combo === 'string') {
            const isHeavy = combo === 'heavy';
            const attack = { light, heavy, allAround: turnAround(attacks) }[combo];
            const only = definePlayerSkill<Own>({
                ...build(attack, needs, { style, isHeavy }),
                description: (shown, weapon) => {
                    const words = describeAttack(attack, `${shown.damage} damage`, weapon);
                    return `${isHeavy ? `[[Heavy Attack]]: ${lowerFirst(words)}` : words}.\n${description(shown, style)}`;
                },
                ...listed,
            });
            return [[own, only]];
        }
        const { lights, buff } = combo;
        const every = ORDINALS[lights + 1] ?? `${lights + 1}th`;
        const count = (self: SelfContext) => self.give(buff);
        const lightDef = definePlayerSkill<Own>({
            ...build(light, needs, { style, isHeavy: false, count }),
            description: (shown, weapon) => {
                const words = describeAttack(light, `${shown.damage} damage`, weapon);
                return `${words}. Every ${every} attack is a [[Heavy Attack]]: ${lowerFirst(describeLast(attacks, weapon))}.\n${description(shown, style)}`;
            },
            followUp: { skill: `${own}Heavy`, buff, stacks: lights },
            ...listed,
        });
        const startOver = (self: SelfContext) => self.take(buff);
        const heavyDef = definePlayerSkill<Own>({
            ...build(heavy, needs, {
                style,
                isHeavy: true,
                times: HEAVY,
                count: startOver,
                ownVfx: heavyVfx,
            }),
            description: (shown, weapon) =>
                `${describeAttack(heavy, `${shown.damage} damage`, weapon, HEAVY.damage)}.\n${description(shown, style)}`,
        });
        return [
            [own, lightDef],
            [`${own}Heavy`, heavyDef],
        ];
    };

    // Bare hands come last, as every melee weapon would do for them.
    const variations = [...others.map(nameFor), nameFor('bareHands')];
    return Object.fromEntries([
        ...buildAll(name, main, weaponAttacks[main], variations),
        ...others.flatMap((kind) => buildAll(nameFor(kind), kind, weaponAttacks[kind])),
        ...buildAll(nameFor('bareHands'), 'melee', bareHands),
    ]);
}
