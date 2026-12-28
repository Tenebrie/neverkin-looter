import { number, oneOf } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import type { KnockRules } from '../../sim/knocks.ts';
import type { SetBackRules } from '../../sim/setBacks.ts';
import type { StepRules } from '../../sim/strikeSteps.ts';
import type { AttackKind } from '../../sim/content.ts';
import type { Argument } from '../defineCommand.ts';
import type { WorldContext } from '../worldContext.ts';

/** Something about the game itself, for everyone in it. */
type GameRule = NumberRule | SwitchRule;

/** Something that is on or off. It is on as usual. */
interface SwitchRule {
    by: 'switch';
    help: string;
    set: (context: WorldContext, isOn: boolean) => void;
}

interface NumberRule {
    by: 'number';
    help: string;
    /** Undefined if everyone has their own. */
    usual: number | undefined;
    least: number;
    most: number;
    /** Without a value, as usual. */
    set: (context: WorldContext, value: number | undefined) => void;
}

/** With a value for this key, or without one. */
const change = <Values extends object, Key extends keyof Values & string>(
    values: Values | undefined,
    key: Key,
    value: Values[Key] | undefined,
): Partial<Values> => {
    const others = Object.entries(values ?? {}).filter(([other]) => other !== key);
    return Object.fromEntries(
        value === undefined ? others : [...others, [key, value]],
    ) as Partial<Values>;
};

const handle = (part: 'acceleration' | 'braking', help: string): GameRule => ({
    by: 'number',
    help: `${help}, in units per second squared, where a run is 7 units per second`,
    ...{ usual: undefined, least: 5, most: 500 },
    set({ world }, value) {
        world.handling = change(world.handling, part, value);
    },
});

const setPace = (kind: AttackKind): GameRule => ({
    by: 'number',
    help: `how fast players walk during a ${kind} attack with a weapon, compared with their usual speed`,
    ...{ usual: undefined, least: 0, most: 1 },
    set({ world }, value) {
        const { attackPace, ...rest } = world.handling ?? {};
        const paces = change(attackPace, kind, value);
        world.handling = {
            ...rest,
            ...(Object.keys(paces).length > 0 && { attackPace: paces }),
        };
    },
});

const setSetBack = (part: keyof SetBackRules, most: number, help: string): GameRule => ({
    by: 'number',
    help,
    ...{ usual: undefined, least: 0, most },
    set({ world }, value) {
        const { setBack, ...rest } = world.handling ?? {};
        const rules = change(setBack, part, value);
        world.handling = { ...rest, ...(Object.keys(rules).length > 0 && { setBack: rules }) };
    },
});

const setKnock = (part: keyof KnockRules, most: number, help: string): GameRule => ({
    by: 'number',
    help,
    ...{ usual: undefined, least: 0, most },
    set({ world }, value) {
        const { knock, ...rest } = world.handling ?? {};
        const rules = change(knock, part, value);
        world.handling = { ...rest, ...(Object.keys(rules).length > 0 && { knock: rules }) };
    },
});

const setStep = (part: keyof StepRules, most: number, help: string): GameRule => ({
    by: 'number',
    help,
    ...{ usual: undefined, least: 0, most },
    set({ world }, value) {
        const { step, ...rest } = world.handling ?? {};
        const rules = change(step, part, value);
        world.handling = { ...rest, ...(Object.keys(rules).length > 0 && { step: rules }) };
    },
});

const RULES = {
    speed: {
        by: 'number',
        help: 'how many times as fast as usual time passes',
        ...{ usual: 1, least: 0.02, most: 3 },
        set: ({ setSpeed }, value = 1) => setSpeed(value),
    },
    acceleration: handle('acceleration', 'how quickly players get going'),
    braking: handle('braking', 'how quickly players stop and turn'),
    lightPace: setPace('light'),
    heavyPace: setPace('heavy'),
    stepLight: setStep(
        'light',
        3,
        'how far players step into each light attack with a melee weapon, in metres',
    ),
    stepHeavy: setStep('heavy', 3, 'the same for a heavy attack'),
    stepLightBack: setStep(
        'lightBack',
        3,
        'how far each light shot pushes players back who stand still, in metres',
    ),
    stepHeavyBack: setStep('heavyBack', 3, 'the same for a heavy shot'),
    stepWalking: setStep(
        'walking',
        1,
        'where to: 0 is towards their aim, and 1 wherever they walk',
    ),
    knockLight: setKnock('light', 3, 'how far a hit of a light attack knocks a monster, in metres'),
    knockHeavy: setKnock('heavy', 3, 'the same for a hit of a heavy attack'),
    knockOnHeavy: setKnock('onHeavy', 1, 'the part of it that heavy monsters and rares feel'),
    setBackLight: setSetBack(
        'light',
        1,
        'seconds that a hit sets back the attack of a monster, for each 10% of its health',
    ),
    setBackHeavy: setSetBack('heavy', 1, 'the same for a hit of a heavy attack'),
    setBackFrom: setSetBack('from', 1, 'the share of its health that takes at least'),
    setBackOnHeavy: setSetBack('onHeavy', 1, 'the part of it that heavy monsters and rares feel'),
    setBackReels: setSetBack(
        'reels',
        3,
        'the longest that a monster reels, in seconds, from a hit that takes half of its health',
    ),
    setBackBreaks: setSetBack(
        'breaks',
        1,
        'the share of its health that breaks off its attack or its dash, or 1 for never',
    ),
    auction: {
        by: 'switch',
        help: 'whether enemies take turns to attack a player, rather than all at once',
        set({ world }, isOn) {
            if (isOn) delete world.auction;
            else world.auction = 'off';
        },
    },
} satisfies Record<string, GameRule>;

type RuleName = keyof typeof RULES;

const SWITCHES = ['on', 'off'] as const;
type Switch = (typeof SWITCHES)[number];
const amount = number();
const isSwitchRule = (name = '') => name in RULES && RULES[name as RuleName].by === 'switch';

/** Which of them a rule takes is up to the rule. */
const setting: Argument<number | Switch> = {
    label: 'value',
    read: (word, known) => SWITCHES.find((one) => one === word) ?? amount.read(word, known),
    suggest: (_, before) =>
        isSwitchRule(before.at(-1)) ? SWITCHES.map((value) => ({ value })) : [],
};

export const gameCommand = defineWorldCommand({
    name: 'game',
    help: 'Changes how the game itself works, for everyone',
    details: [
        ...Object.entries<GameRule>(RULES).map(([name, rule]) =>
            rule.by === 'switch'
                ? `${name}: ${rule.help}, on or off`
                : `${name}: ${rule.help}, from ${rule.least} to ${rule.most}`,
        ),
        'Without a value, it is as usual again',
    ],
    examples: ['game speed 0.2', 'game acceleration 30', 'game acceleration', 'game auction off'],
    args: {
        rule: oneOf<RuleName>('rule', () => Object.keys(RULES).map((value) => ({ value }))),
        value: optional(setting),
    },
    run(context, { rule, value }) {
        const wanted: GameRule = RULES[rule];
        if (wanted.by === 'switch') {
            if (typeof value === 'number') throw new CommandError(`The ${rule} is on or off`);
            wanted.set(context, value !== 'off');
            return `The ${rule} is ${value ?? 'on'}`;
        }
        const { usual, least, most, set } = wanted;
        if (typeof value === 'string' || (value !== undefined && (value < least || value > most)))
            throw new CommandError(`The ${rule} goes from ${least} to ${most}`);
        set(context, value);
        if (value === undefined || value === usual) return `The ${rule} is as usual`;
        return `The ${rule} is ${value}${usual === undefined ? '' : ` instead of ${usual}`}`;
    },
});
