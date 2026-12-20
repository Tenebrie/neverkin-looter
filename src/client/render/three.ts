import * as THREE from 'three/webgpu';
import type { RoomDef } from '../../sim/content.ts';
import type { AreaView, CreateRenderer, Look } from './renderer.ts';

const CAMERA_OFFSET = new THREE.Vector3(0, 20, 13);
const BAR_WIDTH = 1.2;

/** Lit 3D view. Simulation (x, y) maps to three.js (x, z). */
export const createThreeRenderer: CreateRenderer = async (host, { content, looks }) => {
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(createRoom(content.room));

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.copy(CAMERA_OFFSET);
  camera.lookAt(0, 0, 0);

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
  const drawAreas = createAreaPool(scene);
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();

  await renderer.init();
  const usesWebGpu = renderer.backend instanceof THREE.WebGPUBackend;

  return {
    name: usesWebGpu ? 'three, WebGPU' : 'three, WebGL 2',

    render({ focus, actors, areas }) {
      const unused = new Set(models.keys());
      for (const { id, kind, position, facing, health = 1, flash = 0 } of actors) {
        unused.delete(id);
        let model = models.get(id);
        if (!model) {
          const look = looks[kind];
          const def = content.actors[kind];
          if (!look || !def) throw new Error(`No look for actor kind: ${kind}`);
          model = createModel(look, def.radius);
          models.set(id, model);
          scene.add(model.body, model.bar);
        }
        model.body.position.set(position.x, 0, position.y);
        model.body.rotation.y = -facing;
        // Flatten the dead instead of hiding them. Hiding a model that carries a light changes the
        // number of lights, which makes three.js rebuild every lit material.
        model.body.scale.y = health > 0 ? 1 : 0.2;
        model.material.emissive.setScalar(flash);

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
      drawAreas(areas);

      camera.position.set(focus.x, 0, focus.y).add(CAMERA_OFFSET);
      camera.updateMatrixWorld();
      renderer.render(scene, camera);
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
  material: THREE.MeshStandardMaterial;
  height: number;
  bar: THREE.Group;
  barFill: THREE.Mesh;
}

/** A capsule with a wedge pointing where it faces, and a health bar above it. */
function createModel(look: Look, radius: number): Model {
  const body = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.6 });

  const capsule = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, look.height - radius * 2, 8, 24),
    material,
  );
  capsule.position.y = look.height / 2;

  const pointer = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius, 4), material);
  pointer.rotation.z = -Math.PI / 2;
  pointer.position.set(radius * 1.4, look.height / 2, 0);

  for (const mesh of [capsule, pointer]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);
  }

  if (look.light) {
    const { color, intensity, range } = look.light;
    const light = new THREE.PointLight(color, intensity, range);
    light.position.y = look.height + 1.5;
    body.add(light);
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

  return { body, material, height: look.height, bar, barFill };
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

/** Reuses meshes between frames, since areas come and go constantly. */
function createAreaPool(scene: THREE.Scene): (areas: readonly AreaView[]) => void {
  const pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const slices = new Map<number, THREE.BufferGeometry>();

  const sliceOf = (arc: number) => {
    let slice = slices.get(arc);
    if (!slice) {
      slice = new THREE.CircleGeometry(1, 32, -arc / 2, arc).rotateX(-Math.PI / 2);
      slices.set(arc, slice);
    }
    return slice;
  };

  return (areas) => {
    for (const [index, area] of areas.entries()) {
      let mesh = pool[index];
      if (!mesh) {
        mesh = new THREE.Mesh(
          sliceOf(area.arc),
          new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
        );
        pool.push(mesh);
        scene.add(mesh);
      }
      mesh.visible = true;
      mesh.geometry = sliceOf(area.arc);
      mesh.position.set(area.position.x, 0.03, area.position.y);
      mesh.rotation.y = -area.facing;
      mesh.scale.set(area.radius, 1, area.radius);
      mesh.material.color.set(area.color);
      mesh.material.opacity = area.opacity;
    }
    for (const mesh of pool.slice(areas.length)) mesh.visible = false;
  };
}

function createRoom({ width, height }: RoomDef): THREE.Object3D {
  const room = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ color: 0x4a4a5a, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  // Without some floor detail, movement is hard to see.
  const lines: number[] = [];
  for (let x = -width / 2; x <= width / 2; x += 2) {
    lines.push(x, 0.01, -height / 2, x, 0.01, height / 2);
  }
  for (let z = -height / 2; z <= height / 2; z += 2) {
    lines.push(-width / 2, 0.01, z, width / 2, 0.01, z);
  }
  const grid = new THREE.BufferGeometry();
  grid.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  room.add(new THREE.LineSegments(grid, new THREE.LineBasicMaterial({ color: 0x1c1c26 })));

  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2c3a, roughness: 0.9 });
  const wallX = width / 2 + 0.5;
  const wallZ = height / 2 + 0.5;
  for (const [x, z, sizeX, sizeZ] of [
    [0, -wallZ, width + 2, 1],
    [0, wallZ, width + 2, 1],
    [-wallX, 0, 1, height],
    [wallX, 0, 1, height],
  ] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 1.5, sizeZ), wallMaterial);
    wall.position.set(x, 0.75, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    room.add(wall);
  }

  room.add(new THREE.AmbientLight(0x8090ff, 0.3));
  const light = new THREE.PointLight(0xffb070, 400, 40);
  light.position.set(0, 7, 0);
  light.castShadow = true;
  room.add(light);
  return room;
}
