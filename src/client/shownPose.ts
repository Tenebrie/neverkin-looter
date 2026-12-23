import type { WeaponName } from '../sim/models.ts';
import type { WeaponMove } from '../sim/vfx.ts';
import type { ActorView } from './render/renderer.ts';

/** What our character is shown doing instead of what they do, to look at how it moves. */
export interface ShownPose {
    /** Only holding it, if missing. */
    move?: WeaponMove | undefined;
    weapon?: WeaponName | undefined;
    /** In the left hand. */
    isLeft?: boolean;
    /** From -1, as it begins, over 0, as it hits, to 1. Again and again, slowly, if missing. */
    progress?: number | undefined;
}

/** How long a move takes that is shown again and again, in seconds, with a rest after it. */
const LOOP = { move: 1.6, rest: 0.5 };
/** The colours that weapons are shown in. */
const COLORS: Readonly<Record<WeaponName, number>> = {
    sword: 0xb8bcc4,
    axe: 0xa8adb4,
    cleaver: 0x8f8a88,
    knife: 0xc4c8ce,
    spear: 0x6fca4f,
    handgun: 0xe0703a,
    staff: 0x5a4632,
};

/** For the terminal's `pose`, which sets what is `shown`. Only the picture changes. */
export const createShownPose = () => {
    let shown: ShownPose | undefined;
    return {
        show(pose: ShownPose | undefined): void {
            shown = pose;
        },
        /** An actor as it is shown, at a time in seconds. */
        apply(view: ActorView, time: number): ActorView {
            if (!shown) return view;
            const { move, weapon, isLeft = false, progress } = shown;
            const part = (time % (LOOP.move + LOOP.rest)) / LOOP.move;
            const looped = part < 1 ? part * 2 - 1 : undefined;
            const now = progress ?? looped;
            const { worn = [], ...rest } = view;
            delete rest.pose;
            const others = worn.filter(({ slot }) => slot !== 'mainHand' && slot !== 'offHand');
            return {
                ...rest,
                worn: weapon
                    ? [
                          ...others,
                          {
                              name: weapon,
                              color: COLORS[weapon],
                              slot: isLeft ? 'offHand' : 'mainHand',
                          },
                      ]
                    : worn,
                ...(move && now !== undefined && { pose: { name: move, progress: now, isLeft } }),
            };
        },
    };
};
export const shownPose = createShownPose();
