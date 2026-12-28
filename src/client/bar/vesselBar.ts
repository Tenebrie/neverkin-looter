import { getMaxHealth, getVesselAmount, getVesselSize } from '../../sim/actorStats.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import { getBarrierScale, getSettledBarrier } from '../../sim/defences.ts';
import type { Actor, SkillSlot } from '../../sim/world.ts';
import { createBuffBar } from '../buffBar.ts';
import { getClaimedHealth } from '../buffMeters.ts';
import { create } from '../elements.ts';
import { createExperienceBar } from '../experienceBar.ts';
import { createResistanceGauges } from '../resistanceGauges.ts';
import { createSkillBar } from '../skillBar.ts';
import { LOOKS } from './allLooks.ts';
import { BAR, ORB_SIZE } from './barLayout.ts';
import { createEvasionCharges } from './evasionCharges.ts';
import type { BarPicture } from './barPainter.ts';
import { createBarPainter } from './barPainter.ts';
import { createButtonMotion } from './buttonMotion.ts';
import type { Health } from './healthLook.ts';
import { createHealthMotion } from './healthLook.ts';
import { approach } from './motion.ts';
import type { Held, VesselMotion } from './vesselLook.ts';

export interface VesselBar {
    /** A skill's key went down. */
    press(slot: SkillSlot): void;
    /** A skill has started. */
    use(slot: SkillSlot): void;
    /** Call every frame, with the seconds since the last one. */
    show(player: Actor, seconds: number): void;
}

/** What the orb of health shows. */
export function describeHealth(content: Content, player: Actor): Health {
    const most = getMaxHealth(content, player);
    const isAlive = player.health > 0;
    return {
        health: { now: player.health, most },
        barrier: {
            now: isAlive ? (player.barrier ?? 0) : 0,
            most: getBarrierScale(content, player),
        },
        poison: getClaimedHealth(content, player),
    };
}

/**
 * Health and what the class spends, as orbs at both ends of a bar of mist, with our skills in it. The
 * page has everything that can be read or pointed at, and one canvas under that draws the rest.
 */
export function createVesselBar(host: HTMLElement, content: Content): VesselBar {
    const bar = create('', host);
    bar.id = 'vessel-bar';
    bar.style.width = `${BAR.width}px`;
    bar.style.height = `${BAR.height}px`;
    bar.style.setProperty('--orb', `${ORB_SIZE}px`);
    const canvas = document.createElement('canvas');
    bar.append(canvas);
    const healthOrb = create('vessel', bar);
    healthOrb.id = 'health';
    const healthText = create('amount', healthOrb);
    const evasionCharges = createEvasionCharges(healthOrb, content);
    const resourceOrb = create('vessel', bar);
    resourceOrb.id = 'resource';
    const resourceText = create('amount', resourceOrb);
    const skillBar = createSkillBar(bar, content);
    const experienceBar = createExperienceBar(bar, content);
    // Whatever comes and goes, above the buttons.
    const above = create('above', bar);
    const buffBar = createBuffBar(above, resourceOrb, content);
    const resistanceGauges = createResistanceGauges(above, content);

    /** Shows plain icons and numbers instead of pictures. */
    let isPlain = false;
    const setPlain = (plain: boolean) => {
        isPlain = plain;
        bar.toggleAttribute('data-plain', plain);
    };
    // The browser may take its graphics away, and bring them back, or not.
    let painter = createBarPainter(canvas, (isLost) => setPlain(isLost));
    if (!painter) setPlain(true);
    // The shaders know its width, so in a narrow window all of it gets smaller.
    const fit = () =>
        bar.style.setProperty('--fit', `${Math.min(1, window.innerWidth / BAR.width)}`);
    window.addEventListener('resize', fit);
    fit();
    const draw = (picture: BarPicture, seconds: number) => {
        try {
            painter?.draw(picture, seconds);
        } catch (error) {
            // Without its pictures the game can still be played.
            console.error('The bar can not be drawn:', error);
            painter = undefined;
            canvas.remove();
            setPlain(true);
        }
    };

    let buttons = createButtonMotion();
    let health = createHealthMotion();
    let resource: VesselMotion | undefined;
    let kind: string | undefined;
    /** How much light the orb on the right throws into the mist. */
    let light = 0;

    const setText = (element: HTMLElement, text: string) => {
        if (element.textContent !== text) element.textContent = text;
    };

    return {
        press: (slot) => buttons.press(slot),
        use: (slot) => buttons.use(slot),
        show(player, seconds) {
            const { vessel } = getActorDef(content, player);
            const look = vessel && LOOKS[vessel.style];
            if (kind !== player.kind) {
                ({ kind } = player);
                buttons = createButtonMotion();
                light = 0;
                health = createHealthMotion();
                resource = look?.createMotion();
                resourceOrb.hidden = !vessel;
            }
            const states = skillBar.show(player);
            experienceBar.show(player);
            const inOrder = buffBar.show(player);
            resistanceGauges.show(player);
            evasionCharges.show(player);

            buttons.move(states, seconds);
            health.move(describeHealth(content, player), seconds);
            const barrier = Math.round(player.barrier ?? 0);
            const settled = Math.round(getSettledBarrier(content, player));
            const shield = `\n+${barrier}${barrier < settled ? ` / ${settled}` : ''}`;
            const most = Math.ceil(getMaxHealth(content, player));
            setText(
                healthText,
                `${Math.max(0, Math.ceil(player.health))} / ${most}${settled > 0 || barrier > 0 ? shield : ''}`,
            );
            const full = getVesselSize(content, player);
            if (vessel && resource && full !== undefined) {
                const amount = getVesselAmount(vessel, player);
                const held: Held = {
                    units: inOrder.map((name) => vessel.buffs.indexOf(name)),
                    amount,
                    full,
                };
                resource.move(held, seconds);
                setText(resourceText, look?.showsAmount || isPlain ? `${amount} / ${full}` : '');
            }
            light = approach(light, resource?.power ?? 0, 5, seconds);
            draw(
                {
                    health: health.describe(),
                    resource:
                        look && resource ? { look, uniforms: resource.describe() } : undefined,
                    shared: {
                        ...buttons.describe(),
                        uHealth: health.level,
                        uAmount: light,
                        uHit: health.hit,
                        uMood: resource?.mood ?? [0, 0, 0],
                    },
                    icons: states.map(({ icon }) => icon),
                },
                seconds,
            );
        },
    };
}
