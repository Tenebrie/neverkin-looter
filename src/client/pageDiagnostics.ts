import { createMeter } from '../net/meter.ts';
import type { Renderer } from './render/renderer.ts';
import type { Diagnostics, Session } from './session.ts';

/** What the page measures, with facts about it and the computer. */
export function createPageDiagnostics(
    renderer: Pick<Renderer, 'name'>,
    simulatedLag: number,
    getSession: () => Session | undefined,
): Diagnostics {
    return {
        meter: createMeter(),
        describe() {
            const { rift } = getSession()?.world ?? {};
            return {
                renderer: renderer.name,
                window: `${window.innerWidth}x${window.innerHeight}`,
                pixelRatio: window.devicePixelRatio,
                simulatedLag,
                browser: navigator.userAgent,
                // Browsers offer it only over https or on this computer.
                webgpu:
                    'gpu' in navigator ? 'offered' : isSecureContext ? 'missing' : 'needs https',
                // Where frames get slow.
                place: rift ? `rift ${rift.level ?? 1}` : 'town',
            };
        },
    };
}
