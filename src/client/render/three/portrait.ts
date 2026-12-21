import * as THREE from 'three/webgpu';
import { materialColor, materialEmissive } from 'three/tsl';
import type { Content } from '../../../sim/content.ts';
import type { ActorView, Portrait } from '../renderer.ts';
import type { BuiltActor } from './actorModels.ts';
import { createActorModel, disposeActorModel, placeBody } from './actorModels.ts';
import type { BuiltWorn } from './wornModels.ts';
import { dressActor } from './wornModels.ts';

/** How much of the picture's height the model fills. */
const FILL = 0.78;

/**
 * One actor alone, lit as on a stage, on its own small canvas. The renderer starts the first time
 * there is something to show, and draws only while there is.
 */
export function createPortrait(host: HTMLElement, content: Content, usesWebGpu: boolean): Portrait {
    const scene = new THREE.Scene();
    // Its own light, rather than that of the place the player stands in.
    const glow = materialColor.mul(0.18).add(materialEmissive);
    scene.add(new THREE.HemisphereLight(0xd8d0ff, 0x302040, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
    key.position.set(2, 4, 5);
    const rim = new THREE.DirectionalLight(0x9c7cff, 2.2);
    rim.position.set(-3, 2.5, -4);
    scene.add(key, rim);
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);

    let renderer: THREE.WebGPURenderer | undefined;
    let isReady = false;
    let model:
        | (BuiltActor & {
              source: ActorView['model'];
              worn: BuiltWorn[];
              wearing: string;
              lit: readonly THREE.MeshStandardNodeMaterial[];
          })
        | undefined;
    let lastTime: number | undefined;
    const createMaterial = (color: number) => {
        const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
        material.emissiveNode = glow;
        return material;
    };

    const start = () => {
        renderer = new THREE.WebGPURenderer({
            antialias: true,
            alpha: true,
            forceWebGL: !usesWebGpu,
        });
        renderer.setClearColor(0x000000, 0);
        host.append(renderer.domElement);
        void renderer.init().then(() => (isReady = true));
    };

    return {
        show(actor, time) {
            if (!actor) {
                lastTime = undefined;
                return;
            }
            if (!renderer) start();
            if (!renderer || !isReady) return;
            const { kind, model: source, worn = [] } = actor;
            if (model && model.source !== source) {
                scene.remove(model.body);
                disposeActorModel(model);
                model = undefined;
            }
            const radius = content.actors[kind]?.radius ?? 0;
            if (!model) {
                model = {
                    ...createActorModel(source, radius, glow),
                    source,
                    worn: [],
                    wearing: '',
                    lit: [],
                };
                scene.add(model.body);
            }
            const wearing = worn.map(({ name, color }) => `${name}:${color}`).join();
            if (wearing !== model.wearing || model.lit.length === 0) {
                model.wearing = wearing;
                dressActor(model, worn, createMaterial);
            }
            placeBody(model, { x: 0, y: 0 }, actor.facing, radius, undefined);
            const step = lastTime === undefined ? 0 : Math.min(0.1, time - lastTime);
            lastTime = time;
            model.sway?.(time, step, 0, undefined);

            const { clientWidth: width, clientHeight: height } = host;
            if (width === 0 || height === 0) return;
            const ratio = Math.min(window.devicePixelRatio, 2);
            const canvas = renderer.domElement;
            if (
                canvas.width !== Math.round(width * ratio) ||
                canvas.height !== Math.round(height * ratio)
            ) {
                renderer.setPixelRatio(ratio);
                renderer.setSize(width, height, false);
            }
            // Framed from a little above, so that hats and backs show.
            const tall = model.height / FILL;
            const distance = tall / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            camera.aspect = width / height;
            camera.position.set(0, model.height * 0.55 + distance * 0.12, distance);
            camera.lookAt(0, model.height * 0.48, 0);
            camera.updateProjectionMatrix();
            renderer.render(scene, camera);
        },
    };
}
