import type { Actor, SelfContext, SkillContext, SkillDef, Vec2 } from '../sim/api.ts';
import type { AttackDef, AttackStyle, WeaponAttacks } from './attacks/weaponAttacks.ts';
import { bareHands, HEAVY, weaponAttacks } from './attacks/weaponAttacks.ts';
import { CAST_PACE, definePlayerSkill } from './defineSkill.ts';
import type { WeaponKind } from './weaponKinds.ts';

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

/** `damage` is the share that a light attack deals. A heavy one deals `HEAVY.damage` times as much. */
type Values = Record<string, number> & { damage: number };

/** What a weapon skill is with any weapon. The rest comes from the attacks of the weapon, see `weaponAttacks.ts`. */
export interface WeaponSkillDef<Own extends Values>
    extends
        Required<Pick<SkillDef<Own>, 'name' | 'icon' | 'theme' | 'category' | 'values'>>,
        Pick<SkillDef<Own>, 'scales' | 'adds'> {
    /** What it is called and looks like with weapons that attack in another way than its main one. */
    styles?: Partial<Record<AttackStyle, Partial<Pick<SkillDef, 'name' | 'icon'>>>>;
    /** Stands after what the attacks do. */
    description: (values: Own, style: AttackStyle) => string;
    /** On top of what each attack shows. */
    vfx?: Pick<NonNullable<SkillDef['vfx']>, 'withBuff' | 'variants'>;
    /** Seconds that a light attack winds up and recovers. */
    pace: Pick<SkillDef, 'windup' | 'recovery'>;
    /** So many light attacks, and then a heavy one. The buff counts them, and forgets them after a while. */
    combo: { lights: number; buff: string };
    /**
     * How its heavy attacks use two weapons: as two attacks at once, each in full, which goes without saying, or as
     * one attack of the main hand with the damage and the types of both.
     */
    twoWeapons?: 'double' | 'combined';
    onHit: (ctx: SkillContext<Own>, hit: AttackHit) => void;
}

type Suffix = '' | 'BareHands' | Capitalize<WeaponKind>;
export type WeaponSkillName<Name extends string> = `${Name}${Suffix}` | `${Name}${Suffix}Heavy`;

const ORDINALS: Readonly<Record<number, string>> = { 2: 'second', 3: 'third', 4: 'fourth' };
const toPercent = (share: number) => `${Math.round(share * 100)}%`;
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Tells of everyone only once in each use, so that more shots or weapons are never worth more than what they deal. */
function oncePerEnemy(
    { met }: Pick<SkillContext, 'met'>,
    attack: Pick<AttackHit, 'isHeavy' | 'isShot' | 'facing'>,
    onHit: (hit: AttackHit) => void,
): Parameters<AttackDef['strike']>[2] {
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
 * Defines a skill that attacks with whatever is in hand: a light and a heavy version for every kind of weapon and for
 * bare hands, by their names. Classes list `name`, which is the one for `main`, and the weapon picks the others.
 */
export function defineWeaponSkill<Name extends string, Own extends Values>(
    name: Name,
    main: WeaponKind,
    def: WeaponSkillDef<Own>,
): Record<WeaponSkillName<Name>, SkillDef> {
    const {
        combo,
        pace,
        onHit,
        vfx,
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
        { style, isHeavy }: { style: AttackStyle; isHeavy: boolean },
    ) => {
        const { area, fan } = attack;
        const isShot = style === 'shot';
        return {
            ...rest,
            ...styles[style],
            twoWeapons: isHeavy ? twoWeapons : ('inTurn' as const),
            vfx: { ...attack.vfx, ...vfx },
            needs,
            windup: pace.windup * (isHeavy ? HEAVY.windup : 1),
            recovery: pace.recovery * (isHeavy ? HEAVY.recovery : 1),
            moveFactor: CAST_PACE,
            area,
            values,
            ...(isShot && { outlivesUser: true }),
            ...(fan &&
                ({ fanBy: (_values, _self, weapon) => fan(weapon) } satisfies Pick<
                    SkillDef,
                    'fanBy'
                >)),
            changeSelf(self: SelfContext) {
                if (isHeavy) self.take(combo.buff);
                else self.give(combo.buff);
            },
            execute(ctx: SkillContext<Own>) {
                const damage = ctx.values.damage * (isHeavy ? HEAVY.damage : 1);
                const { facing } = ctx.user;
                const tell = oncePerEnemy(ctx, { isHeavy, isShot, facing }, (hit) =>
                    onHit(ctx, hit),
                );
                return attack.strike(ctx, damage, tell);
            },
        };
    };
    const buildBoth = (
        own: string,
        needs: WeaponKind | 'melee',
        { style, light, heavy }: WeaponAttacks,
        variations?: readonly string[],
    ): [string, SkillDef][] => {
        const every = ORDINALS[combo.lights + 1] ?? `${combo.lights + 1}th`;
        const lightDef = definePlayerSkill<Own>({
            ...build(light, needs, { style, isHeavy: false }),
            description: (shown) =>
                `${light.words} for ${shown.damage} damage. Every ${every} is a [[Heavy Attack]]: ${lowerFirst(heavy.words)} for ${toPercent(HEAVY.damage)} of that.\n${description(shown, style)}`,
            followUp: { skill: `${own}Heavy`, buff: combo.buff, stacks: combo.lights },
            ...(variations && { variations }),
        });
        const heavyDef = definePlayerSkill<Own>({
            ...build(heavy, needs, { style, isHeavy: true }),
            description: (shown) =>
                `${heavy.words} for ${toPercent(HEAVY.damage)} of ${shown.damage} damage.\n${description(shown, style)}`,
        });
        return [
            [own, lightDef],
            [`${own}Heavy`, heavyDef],
        ];
    };

    // Bare hands come last, as every melee weapon would do for them.
    const variations = [...others.map(nameFor), nameFor('bareHands')];
    return Object.fromEntries([
        ...buildBoth(name, main, weaponAttacks[main], variations),
        ...others.flatMap((kind) => buildBoth(nameFor(kind), kind, weaponAttacks[kind])),
        ...buildBoth(nameFor('bareHands'), 'melee', bareHands),
    ]) as Record<WeaponSkillName<Name>, SkillDef>;
}
