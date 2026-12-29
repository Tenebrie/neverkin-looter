import type { Content } from '../sim/content.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { isOnLowHealth } from '../sim/stats.ts';
import type { Actor } from '../sim/world.ts';
import { create } from './elements.ts';

const STORED_AS = 'entailorment-health-edge';
/** In percent, until the player chooses. */
const USUAL = 60;
/** How much of it shows as low health begins, and from which part of that on all of it does. */
const DEPTH = { first: 0.4, all: 0.3 };
/** Within about so many seconds it comes and goes, as anything sudden at the edge of the screen draws the eye away. */
const FOLLOWS = 0.5;
/** Less than this can't be seen. */
const TINY = 0.004;

/** How much of the glow someone's health asks for, from 0 to 1: more the lower it is, and none for the dead. */
export function getHealthEdge(content: Content, player: Actor): number {
    const { words } = content;
    if (!words || player.health <= 0 || !isOnLowHealth(content, player)) return 0;
    const left = player.health / getMaxHealth(content, player) / words.lowHealth;
    const deep = Math.min(1, Math.max(0, (1 - left) / (1 - DEPTH.all)));
    return DEPTH.first + (1 - DEPTH.first) * deep;
}

/** Goes towards what is asked for, never at once, and only up or down, so that it doesn't pulse. */
export const followEdge = (shown: number, asked: number, seconds: number): number => {
    const next = asked + (shown - asked) * Math.exp(-seconds / FOLLOWS);
    return next < TINY && asked === 0 ? 0 : next;
};

/** How strong the player wants the glow, in percent. Kept in this browser. */
export interface HealthEdgeSetting {
    strength: number;
}

/**
 * A steady red glow at the edges of the screen while our own character is on low health. It is only about them, never about
 * enemies or hits, and never moves.
 */
export function createHealthEdge(
    host: HTMLElement,
    content: Content,
): HealthEdgeSetting & { show(player: Actor, seconds: number): void } {
    const stored = localStorage.getItem(STORED_AS);
    const kept = stored === null ? NaN : Number(stored);
    let strength = kept >= 0 && kept <= 100 ? kept : USUAL;
    let shown = 0;
    const edge = create('', host);
    edge.id = 'health-edge';
    edge.hidden = true;
    return {
        get strength() {
            return strength;
        },
        set strength(percent) {
            strength = percent;
            localStorage.setItem(STORED_AS, `${percent}`);
        },
        show(player, seconds) {
            shown = followEdge(shown, getHealthEdge(content, player), seconds);
            const opacity = (shown * strength) / 100;
            const isHidden = opacity < TINY;
            if (edge.hidden !== isHidden) edge.hidden = isHidden;
            const text = opacity.toFixed(3);
            if (!isHidden && edge.style.opacity !== text) edge.style.opacity = text;
        },
    };
}
