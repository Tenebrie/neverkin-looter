import * as THREE from 'three/webgpu';

/** Changing the number of lights makes three.js rebuild every lit material, so it stays the same. */
const COUNT = 6;

interface Flash {
    x: number;
    y: number;
    z: number;
    color: number;
    intensity: number;
    range: number;
    start: number;
    life: number;
}

/** Short-lived lights. If there are too many, the brightest ones win. */
export function createFlashes(scene: THREE.Scene) {
    const lights = Array.from({ length: COUNT }, () => {
        const light = new THREE.PointLight(0xffffff, 0, 10);
        scene.add(light);
        return light;
    });
    let flashes: Flash[] = [];

    return {
        /** Fades out over `life` seconds. With 0, it lasts for one frame. */
        add: (flash: Flash) => flashes.push(flash),
        advance(now: number): void {
            const brightest = flashes
                .map((flash) => {
                    const left =
                        flash.life > 0 ? Math.max(0, 1 - (now - flash.start) / flash.life) : 1;
                    return { flash, intensity: flash.intensity * left ** 2 };
                })
                .sort((a, b) => b.intensity - a.intensity);
            for (const [i, light] of lights.entries()) {
                const next = brightest[i];
                light.intensity = next?.intensity ?? 0;
                if (!next) continue;
                const { x, y, z, color, range } = next.flash;
                light.position.set(x, y, z);
                light.color.set(color);
                light.distance = range;
            }
            flashes = flashes.filter(({ start, life }) => now - start < life);
        },
    };
}
