import * as THREE from 'three/webgpu';
import { materialColor, materialEmissive } from 'three/tsl';
import type { CreateRenderer, LightLook, Look } from '../renderer.ts';
import { createEffects } from './effects.ts';
import type { PlacedLight } from './lightPool.ts';
import { createLightPool } from './lightPool.ts';
import { createPlaces } from './places.ts';
import { createPost } from './postProcessing.ts';

const CAMERA_OFFSET = new THREE.Vector3(0, 20, 13);
const BAR_WIDTH = 1.2;
/** The longest step effects take at once, if time jumps or the game was stalled. */
const MAX_STEP = 0.1;

/** Lit 3D view. Simulation (x, y) maps to three.js (x, z). */
export const createThreeRenderer: CreateRenderer = async (
  host,
  { content, looks, objectLooks },
) => {
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const places = createPlaces(scene, content.room, objectLooks);
  const lightPool = createLightPool(scene);
  // Shared by all actors. With one each, three.js would prepare the shader anew for every monster.
  const glow = materialColor.mul(places.light.onSurface()).add(materialEmissive);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.copy(CAMERA_OFFSET);
  camera.lookAt(0, 0, 0);
  const straight = camera.quaternion.clone();

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();
  camera.updateMatrixWorld();

  const models = new Map<number, Model>();
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();

  await renderer.init();
  const effects = createEffects(scene, camera);
  const post = createPost(renderer, scene, camera);
  let lastTime = 0;
  let clock = 0;
  const usesWebGpu = renderer.backend instanceof THREE.WebGPUBackend;

  return {
    name: usesWebGpu ? 'three, WebGPU' : 'three, WebGL 2',

    render({ time, focus, rift, isInRift, actors, areas, effects: shown }) {
      clock += Math.min(Math.max(time - lastTime, 0), MAX_STEP);
      lastTime = time;
      places.show({ rift, isInRift, focus }, clock);
      const lights: PlacedLight[] = [];
      const unused = new Set(models.keys());
      for (const { id, kind, position, facing, health = 1, flash = 0 } of actors) {
        unused.delete(id);
        let model = models.get(id);
        if (!model) {
          const look = looks[kind];
          const def = content.actors[kind];
          if (!look || !def) throw new Error(`No look for actor kind: ${kind}`);
          model = createModel(look, def.radius, glow);
          models.set(id, model);
          scene.add(model.body, model.bar);
        }
        model.body.position.set(position.x, 0, position.y);
        model.body.rotation.y = -facing;
        // Flatten the dead.
        model.body.scale.y = health > 0 ? 1 : 0.2;
        model.material.emissive.setScalar(flash * 0.7);

        const { light } = model;
        if (light)
          lights.push({ ...light, x: position.x, height: model.height + 1.5, z: position.y });

        model.bar.visible = health > 0 && health < 1;
        model.bar.position.set(position.x, model.height + 0.5, position.y);
        model.bar.quaternion.copy(camera.quaternion);
        model.barFill.scale.x = Math.max(health, 0.001);
        model.barFill.position.x = ((health - 1) * BAR_WIDTH) / 2;
      }
      for (const id of unused) {
        const model = models.get(id);
        if (model) disposeModel(model);
        models.delete(id);
      }

      lightPool.show(lights, focus);

      camera.position.set(focus.x, 0, focus.y).add(CAMERA_OFFSET);
      camera.updateMatrixWorld();
      const { shake, waves } = effects.show(clock, { focus, areas, effects: shown });

      // Aiming uses the camera too, so put it back right after drawing.
      const sway = (speed: number) => Math.sin(clock * speed) + Math.sin(clock * speed * 1.7 + 2);
      camera.position.x += sway(47) * shake * 0.35;
      camera.position.z += sway(53) * shake * 0.35;
      camera.rotateZ(sway(41) * shake * 0.012);
      camera.updateMatrixWorld();
      post.render(waves, shake);
      camera.position.set(focus.x, 0, focus.y).add(CAMERA_OFFSET);
      camera.quaternion.copy(straight);
      camera.updateMatrixWorld();
    },

    screenToGround({ x, y }) {
      pointer.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
      raycaster.setFromCamera(pointer, camera);
      raycaster.ray.intersectPlane(ground, hit);
      return { x: hit.x, y: hit.z };
    },
  };
};

interface Model {
  body: THREE.Group;
  material: THREE.MeshStandardNodeMaterial;
  height: number;
  light: LightLook | undefined;
  bar: THREE.Group;
  barFill: THREE.Mesh;
}

/** A capsule with a wedge pointing where it faces, and a health bar above it. */
function createModel(look: Look, radius: number, glow: THREE.Node<'vec3'>): Model {
  const body = new THREE.Group();
  const material = new THREE.MeshStandardNodeMaterial({ color: look.color, roughness: 0.6 });
  material.emissiveNode = glow;

  const capsule = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, look.height - radius * 2, 8, 24),
    material,
  );
  capsule.position.y = look.height / 2;

  const pointer = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius, 4), material);
  pointer.rotation.z = -Math.PI / 2;
  pointer.position.set(radius * 1.4, look.height / 2, 0);

  const limbs = [capsule, pointer];
  if (look.arms) {
    for (const side of [-1, 1]) {
      const length = look.height * 0.42;
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.22, length, 4, 10), material);
      // Reaching forwards and outwards.
      arm.rotation.set(Math.PI / 2, 0, -side * 0.75);
      arm.position.set(radius * 0.95, look.height * 0.6, side * radius * 1.15);
      limbs.push(arm);
    }
  }
  for (const mesh of limbs) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);
  }

  const bar = new THREE.Group();
  const barPart = (color: number, renderOrder: number) => {
    const part = new THREE.Mesh(
      new THREE.PlaneGeometry(BAR_WIDTH, 0.14),
      new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
    );
    part.renderOrder = renderOrder;
    bar.add(part);
    return part;
  };
  barPart(0x101018, 1);
  const barFill = barPart(look.color, 2);

  return { body, material, height: look.height, light: look.light, bar, barFill };
}

function disposeModel({ body, bar }: Model) {
  for (const root of [body, bar]) {
    root.removeFromParent();
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
  }
}
