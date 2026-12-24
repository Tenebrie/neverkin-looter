import type { Content } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { getCharges, getNextSkill, getSkillIn, hasNeeds, isDodge, isInUse } from '../sim/skills.ts';
import type { Actor, SkillSlot } from '../sim/world.ts';

/** Whether a press for this slot waits for the end of what is going on, however long that takes. */
export function mustWait(content: Content, player: Actor, slot: SkillSlot): boolean {
    if (!player.action) return false;
    // One that moving ends may never get to its end, and what was meant for its start is stale by then.
    // Tapping a channel's own key again only keeps it going.
    const { interruptible, channel } = getSkillDef(content, player.action.skill);
    return !interruptible && !(channel && isInUse(content, player, slot));
}

/** Whether holding the key down uses the skill again and again. Nobody wants to go on dodging by accident. */
export function repeatsWhileHeld(content: Content, player: Actor, slot: SkillSlot): boolean {
    const skill = getSkillIn(content, player, slot);
    return slot !== 'recall' && skill !== undefined && !isDodge(content, player, skill);
}

/** Whether a press for this slot would start something now, or as soon as what is going on ends. */
export function isSkillReady(content: Content, player: Actor, slot: SkillSlot): boolean {
    const own = isInUse(content, player, slot) ? player.action?.skill : undefined;
    if (own !== undefined) {
        const { channel, interruptible } = getSkillDef(content, own);
        // Asking for it again is what keeps it going.
        if (channel) return true;
        // Nobody who taps impatiently during a long cast wants it all over again.
        if (interruptible) return false;
    }
    const name = getNextSkill(content, player, slot);
    // It counts down before it is checked, so a tick or less is fine.
    if (name === undefined || getCharges(content, player, name, 1) === 0) return false;
    return hasNeeds(content, player, name);
}
