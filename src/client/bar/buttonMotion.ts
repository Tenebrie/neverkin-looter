import type { SkillSlot } from '../../sim/world.ts';
import { BUTTONS, MIST_HEIGHT, BAR, ULTIMATE } from './barLayout.ts';
import type { Uniforms } from './glPass.ts';
import { approach, smoothStep } from './motion.ts';
import type { Rgb } from './motion.ts';

/** What a button should show. */
export interface ButtonState {
    icon: string | undefined;
    hue: Rgb;
    /** The colour of its symbol. */
    light: Rgb;
    /** How much of it is dark, from the top. More than 1 is dark without a line where it wakes. */
    asleep: number;
    isCooling: boolean;
    /** Now is a good moment for it. */
    shines: boolean;
    /** Held down, for as long as its skill goes on. */
    isDown: boolean;
}

/** The first skill that starts this soon after its key went down belongs to that push. */
const SAME_PUSH_SECONDS = 0.35;
/** How brightly a button lights the mist when its cooldown is over. */
const AWAKE_LIGHT = 0.35;
/** No light in the mist lasts longer than this. */
const LIGHT_SECONDS = 0.6;

const createButton = () => ({
    pressed: 0,
    shine: 0,
    woke: 0,
    down: 0,
    sincePush: Infinity,
    /** Its key went down, and no skill has answered that yet. */
    isWaiting: false,
    wasAsleep: false,
    wasCooling: false,
    lit: { age: Infinity, power: 0 },
});

/** How the buttons of the bar react, in the order of `BUTTONS`. */
export function createButtonMotion() {
    const buttons = BUTTONS.map(createButton);
    const swish = { age: Infinity, hue: [0, 0, 0] as Rgb };
    let states: readonly ButtonState[] = [];
    const find = (slot: SkillSlot) => BUTTONS.findIndex((place) => place.slot === slot);
    const push = (index: number) => {
        const button = buttons[index];
        if (button) Object.assign(button, { pressed: 1, sincePush: 0 });
    };
    return {
        /** Its key went down. It dips even if its skill can't be used. */
        press(slot: SkillSlot): void {
            const index = find(slot);
            push(index);
            const button = buttons[index];
            if (button) button.isWaiting = true;
        },
        /** Its skill has started, which lights up the mist. The ultimate stirs it instead. */
        use(slot: SkillSlot): void {
            const index = find(slot);
            const button = buttons[index];
            if (!button) return;
            // Every other one is of a held key, however quickly they follow each other.
            if (!button.isWaiting || button.sincePush > SAME_PUSH_SECONDS) push(index);
            button.isWaiting = false;
            if (slot === ULTIMATE)
                Object.assign(swish, { age: 0, hue: states[index]?.hue ?? [1, 1, 1] });
            else button.lit = { age: 0, power: BUTTONS[index]?.light ?? 0 };
        },
        move(now: readonly ButtonState[], seconds: number): void {
            states = now;
            swish.age += seconds;
            for (const [index, button] of buttons.entries()) {
                const state = now[index];
                if (!state) continue;
                const isAsleep = state.asleep > 0;
                button.sincePush += seconds;
                button.lit.age += seconds;
                button.pressed = approach(button.pressed, 0, 14, seconds);
                button.shine = approach(button.shine, state.shines ? 1 : 0, 9, seconds);
                button.down = approach(button.down, state.isDown ? 1 : 0, 20, seconds);
                button.woke = approach(button.woke, 0, 6, seconds);
                if (button.wasAsleep && !isAsleep) {
                    button.woke = 1;
                    if (button.wasCooling) button.lit = { age: 0, power: AWAKE_LIGHT };
                }
                button.wasAsleep = isAsleep;
                button.wasCooling = state.isCooling;
            }
        },
        describe(): Uniforms {
            return {
                uButtons: BUTTONS.flatMap(({ x, y, size, isExtra }, index) => [
                    x,
                    // From the bottom, where the mist begins.
                    MIST_HEIGHT - (y - (BAR.height - MIST_HEIGHT)),
                    isExtra && states[index]?.icon === undefined ? 0 : size / 2,
                    states[index]?.asleep ?? 1,
                ]),
                uMoments: buttons.flatMap(({ pressed, shine, woke, down }) => [
                    pressed,
                    shine,
                    woke,
                    Math.max(pressed, down) * 0.8,
                ]),
                uLit: buttons.map(({ lit: { age, power } }) =>
                    age > LIGHT_SECONDS
                        ? 0
                        : power * smoothStep(0, 0.04, age) * smoothStep(LIGHT_SECONDS, 0.06, age),
                ),
                uHues: BUTTONS.flatMap((_, index) => states[index]?.hue ?? [0, 0, 0]),
                uLights: BUTTONS.flatMap((_, index) => states[index]?.light ?? [0, 0, 0]),
                uSwish: Math.min(9, swish.age),
                uSwishHue: swish.hue,
            };
        },
    };
}
