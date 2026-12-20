import * as THREE from 'three/webgpu';
import type { RoomDef } from '../../sim/content.ts';
import type { CreateRenderer, Look } from './renderer.ts';

const CAMERA_OFFSET = new THREE.Vector3(0, 20, 13);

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

  const models = new Map<number, THREE.Object3D>();
  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();

  await renderer.init();

  return {
    render({ focus, actors }) {
      const unused = new Set(models.keys());
      for (const { id, kind, position, facing } of actors) {
        unused.delete(id);
        let model = models.get(id);
        if (!model) {
          const look = looks[kind];
          const def = content.actors[kind];
          if (!look || !def) throw new Error(`No look for actor kind: ${kind}`);
          model = createModel(look, def.radius);
          models.set(id, model);
          scene.add(model);
        }
        model.position.set(position.x, 0, position.y);
        model.rotation.y = -facing;
      }
      for (const id of unused) {
        const model = models.get(id);
        if (model) disposeModel(model);
        models.delete(id);
      }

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

/** A capsule with a wedge pointing where it faces. */
function createModel(look: Look, radius: number): THREE.Object3D {
  const model = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.6 });

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, look.height - radius * 2, 8, 24),
    material,
  );
  body.position.y = look.height / 2;

  const pointer = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius, 4), material);
  pointer.rotation.z = -Math.PI / 2;
  pointer.position.set(radius * 1.4, look.height / 2, 0);

  for (const mesh of [body, pointer]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
  }

  if (look.light) {
    const { color, intensity, range } = look.light;
    const light = new THREE.PointLight(color, intensity, range);
    light.position.y = look.height + 1.5;
    model.add(light);
  }
  return model;
}

function disposeModel(model: THREE.Object3D) {
  model.removeFromParent();
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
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
