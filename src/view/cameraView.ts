// Camera mode's picture (#342): the station in 3D above Earth, drawn with Three.js from a plan of it
// (cameraPlan.ts). Only this and what it imports use Three.js (ADR 0011), and the game downloads it the first
// time Camera mode opens (ui/cameraMode.ts), so nothing else may import it.
import * as THREE from "three";
import type { OrbitType } from "../sim";
import { buildEarth } from "./cameraEarth";
import type { CameraPlan } from "./cameraPlan";
import type { CameraScene } from "./cameraScene";
import { buildStation } from "./cameraShapes";
import type { EarthDetail } from "./earthPictures";
import { earthBelow, eyeOf, FIELD_OF_VIEW, type Viewpoint } from "./viewpoint";

export interface CameraView {
  /** Shows the station from here, in this scene. Nothing is drawn between calls. */
  show(from: Viewpoint, scene: CameraScene): void;
  /** Fits the picture to the canvas's size on the page. */
  resize(): void;
  /** Resolves once Earth can be seen. */
  earth: Promise<void>;
  /** Gives back all its graphics memory. */
  close(): void;
}

/** Where the sun is until the player can move it (#345): over the camera's first shoulder, with long enough shadows to show shape. */
const SUN = new THREE.Vector3(0.62, 0.62, 0.48).normalize();

/** Throws if the browser can't draw in 3D. */
export function openCameraView(canvas: HTMLCanvasElement, plan: CameraPlan, orbit: OrbitType, detail: EarthDetail): CameraView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const earth = buildEarth(earthBelow(plan), SUN, orbit, detail);
  scene.add(earth.group);
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, earth.reach * 1.5);

  const sun = new THREE.DirectionalLight(0xffffff, 4);
  const reach = plan.radius + 2;
  sun.position.copy(SUN).multiplyScalar(reach * 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach, far: reach * 5 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  // Earth lights the station from underneath, and a little light finds the shade.
  scene.add(sun, new THREE.HemisphereLight(0x2a3a52, 0x5d86c4, 1.3));

  scene.add(buildStation(plan));

  let closed = false;
  let last: [Viewpoint, CameraScene] | null = null;
  // Nothing in the picture moves, so its shadows are worked out once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const view: CameraView = {
    show(from, now) {
      if (closed) return;
      last = [from, now];
      earth.turn(now);
      const eye = eyeOf(from);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.up.set(0, 1, 0);
      camera.lookAt(from.target.x, from.target.y, from.target.z);
      camera.rotateZ(-from.tilt);
      renderer.render(scene, camera);
    },
    resize() {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (closed || w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (last) view.show(...last);
    },
    earth: earth.loaded.then(() => {
      // Closed while they were on their way: let them go too.
      if (closed) letGo(scene);
      else if (last) view.show(...last);
    }),
    close() {
      closed = true;
      letGo(scene);
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  view.resize();
  return view;
}

/** Frees every shape, material and picture in the scene. */
function letGo(scene: THREE.Scene): void {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const material of [o.material].flat() as THREE.Material[]) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      if (material instanceof THREE.ShaderMaterial) for (const u of Object.values(material.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
      material.dispose();
    }
  });
}
