import type { Content } from '../../sim/content.ts';
import { getMaxEvasionCharges } from '../../sim/defences.ts';
import type { Actor } from '../../sim/world.ts';
import { css } from '../elements.ts';
import { getEvasionTheme } from '../view/eventEffects.ts';
import { ORB_SIZE } from './barLayout.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** Around the ring of metal that the orb sits in, in CSS pixels from its middle. */
const OUT = 91;
/** Where the middle of them is around the orb, how long each is, and how far apart, in degrees from the top. */
const MIDDLE = 42;
const LONG = 13;
const APART = 18;

/** An arc around the orb, clockwise from one angle to another. */
function describeArc(from: number, to: number): string {
    const place = (degrees: number) => {
        const angle = (degrees * Math.PI) / 180;
        const [x, y] = [Math.sin(angle), -Math.cos(angle)].map((one) => ORB_SIZE / 2 + one * OUT);
        return `${x?.toFixed(2)} ${y?.toFixed(2)}`;
    };
    return `M${place(from)} A${OUT} ${OUT} 0 0 1 ${place(to)}`;
}

/**
 * Our evasion charges, as arcs around the orb of health. They hardly show while all are there. Those that are used go
 * dark at once, and fill up again one after another.
 */
export function createEvasionCharges(orb: HTMLElement, content: Content) {
    const ring = document.createElementNS(SVG, 'svg');
    ring.id = 'evasion';
    ring.setAttribute('viewBox', `0 0 ${ORB_SIZE} ${ORB_SIZE}`);
    const { main } = getEvasionTheme(content);
    ring.style.setProperty('--main', css(main));
    orb.append(ring);
    let charges: { element: SVGElement; state: string; part: string }[] = [];

    const place = (count: number) => {
        ring.replaceChildren();
        charges = Array.from({ length: count }, (_, index) => {
            const element = document.createElementNS(SVG, 'g');
            element.classList.add('charge');
            const middle = MIDDLE + (index - (count - 1) / 2) * APART;
            // A groove with a bright edge, and what is in it.
            for (const name of ['edge', 'groove', 'light']) {
                const path = document.createElementNS(SVG, 'path');
                path.classList.add(name);
                path.setAttribute('d', describeArc(middle - LONG / 2, middle + LONG / 2));
                path.setAttribute('pathLength', '1');
                element.append(path);
            }
            ring.append(element);
            return { element, state: '', part: '' };
        });
    };

    return {
        /** Cheap to call every frame. */
        show(player: Actor): void {
            const count = getMaxEvasionCharges(content, player);
            if (count !== charges.length) place(count);
            const { spent = 0, recovered = 0 } = player.evasion ?? {};
            const left = Math.max(0, count - spent);
            const use = player.health <= 0 ? 'dead' : left < count ? 'used' : 'full';
            if (ring.dataset.state !== use) ring.dataset.state = use;
            for (const [index, charge] of charges.entries()) {
                const state = index < left ? 'there' : index === left ? 'returning' : 'spent';
                if (charge.state !== state) charge.element.dataset.state = charge.state = state;
                const part = { there: 1, returning: recovered, spent: 0 }[state].toFixed(2);
                if (charge.part !== part)
                    charge.element.style.setProperty('--part', (charge.part = part));
            }
        },
    };
}
