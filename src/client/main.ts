import * as THREE from 'three/webgpu';
import { ROOM_SIZE } from '../sim/config.ts';

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
camera.position.set(0, 30, 22);
camera.lookAt(0, 0, 0);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(ROOM_SIZE, ROOM_SIZE),
  new THREE.MeshStandardMaterial({ color: 0x4a4a5a, roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2c3a, roughness: 0.9 });
const offset = ROOM_SIZE / 2 + 0.5;
for (const [x, z, width, depth] of [
  [0, -offset, ROOM_SIZE + 2, 1],
  [0, offset, ROOM_SIZE + 2, 1],
  [-offset, 0, 1, ROOM_SIZE],
  [offset, 0, 1, ROOM_SIZE],
] as const) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 1.5, depth), wallMaterial);
  wall.position.set(x, 0.75, z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  scene.add(wall);
}

scene.add(new THREE.AmbientLight(0x8090ff, 0.3));
const light = new THREE.PointLight(0xffb070, 400, 40);
light.position.set(0, 7, 0);
light.castShadow = true;
scene.add(light);

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

await renderer.init();
await renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  document.body.dataset.ready = 'true';
});
