// Camera mode's picture (#342): the station in 3D above Earth, drawn with Three.js from a plan of it
// (cameraPlan.ts). Only this and what it imports use Three.js (ADR 0011), and the game downloads it the first
// time Camera mode opens (ui/cameraMode.ts), so nothing else may import it.
import * as THREE from "three";
import type { OrbitType } from "../sim";
import type { Astronaut } from "./cameraAstronauts";
import { buildEarth } from "./cameraEarth";
import { buildAstronaut } from "./cameraFigures";
import type { CameraPlan } from "./cameraPlan";
import { materials, type Glow } from "./cameraKit";
import { lightAt, sunward, type CameraScene } from "./cameraScene";
import { buildStation } from "./cameraShapes";
import { buildSky } from "./cameraSky";
import type { EarthDetail } from "./earthPictures";
import { hardware } from "./palette";
import { earthBelow, eyeOf, FIELD_OF_VIEW, type Viewpoint } from "./viewpoint";

export interface CameraView {
  /** Shows the station from here, in this scene. Nothing is drawn between calls. */
  show(from: Viewpoint, scene: CameraScene): void;
  /** The same picture as a file: at the screen's full sharpness, and without the mark round an astronaut. */
  picture(from: Viewpoint, scene: CameraScene): Promise<Blob>;
  /** Fits the picture to the canvas's size on the page. */
  resize(): void;
  /** Resolves once Earth can be seen. */
  earth: Promise<void>;
  /** Gives back all its graphics memory. */
  close(): void;
}

/** Sunlight high in the sky, and through as much of Earth's air as it can come. */
const WHITE = new THREE.Color(0xffffff);
const LOW = new THREE.Color(0xff8a48);
/** Light from the sky and from Earth: by day, and by the moon at night, enough to see the station by. */
const DAY_SHINE = [new THREE.Color(0x2a3a52), new THREE.Color(0x5d86c4)] as const;
const NIGHT_SHINE = [new THREE.Color(0x5877a8), new THREE.Color(0x35507c)] as const;

const lookOf = (a: Astronaut): string => `${a.pose}:${a.striped}`;

/** Throws if the browser can't draw in 3D. */
export function openCameraView(canvas: HTMLCanvasElement, plan: CameraPlan, orbit: OrbitType, detail: EarthDetail): CameraView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  /** The way to the sun: what lights the station, Earth and its air all read this one. */
  const towards = new THREE.Vector3(0, 1, 0);
  const earth = buildEarth(earthBelow(plan), towards, orbit, detail);
  scene.add(earth.group);
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, earth.reach * 1.5);
  const sky = buildSky(earth.reach * 1.3, earth);
  scene.add(sky.group);

  const sun = new THREE.DirectionalLight(WHITE, 4);
  const reach = plan.radius + 2;
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach, far: reach * 5 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  // Earth lights the station from underneath, and a little light finds the shade.
  const shine = new THREE.HemisphereLight(DAY_SHINE[0], DAY_SHINE[1], 1.3);
  const moon = new THREE.DirectionalLight(0x9dbcf0, 0);
  moon.position.set(0.5, 0.6, 0.9);
  const built = buildStation(plan);
  scene.add(sun, moon, shine, built);
  const glowing = new Set<THREE.MeshStandardMaterial>();
  const glows = (of: THREE.Object3D) =>
    of.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.userData.glow) glowing.add(o.material);
    });
  glows(built);

  const lines = built.getObjectByName("outlines");
  const suits = materials();
  // The line round an astronaut: another colour round the one the controls are for. Made afresh for each view: a
  // material kept from one to the next would keep the last one's renderer with it.
  const ink = new THREE.MeshBasicMaterial({ color: hardware.ink, side: THREE.BackSide });
  const marked = new THREE.MeshBasicMaterial({ color: 0x4fc3ff, side: THREE.BackSide });
  const figures = new Map<number, { look: string; group: THREE.Group }>();
  let outside: Pick<CameraScene, "astronauts" | "chosen" | "outlines"> | null = null;
  /** Puts the scene's astronauts outside. */
  const people = (now: CameraScene): void => {
    if (outside?.astronauts === now.astronauts && outside.chosen === now.chosen && outside.outlines === now.outlines) return;
    outside = now;
    if (lines) lines.visible = now.outlines;
    for (const [id, { look, group }] of figures) {
      if (now.astronauts.some((a) => a.id === id && lookOf(a) === look)) continue;
      // Their suits' materials are everyone's: only the shapes go.
      group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      scene.remove(group);
      figures.delete(id);
    }
    for (const a of now.astronauts) {
      let figure = figures.get(a.id);
      if (!figure) {
        figure = { look: lookOf(a), group: buildAstronaut(suits, a) };
        figures.set(a.id, figure);
        scene.add(figure.group);
        glows(figure.group);
        // A lamp made since the sun was last set hasn't been told how dark it is.
        lit = null;
      }
      const { group } = figure;
      group.position.set(a.at.x, a.at.y, a.at.z);
      group.rotation.set(-a.lean, a.round, -a.tip, "YXZ");
      const outline = group.getObjectByName("outlines");
      if (outline instanceof THREE.Mesh) {
        outline.material = a.id === now.chosen ? marked : ink;
        outline.visible = now.outlines || a.id === now.chosen;
      }
    }
    renderer.shadowMap.needsUpdate = true;
  };
  /** Sets the sun and everything it lights. */
  let lit: CameraScene["sun"] | null = null;
  const light = (now: CameraScene): void => {
    if (now.sun === lit) return;
    lit = now.sun;
    towards.set(...sunward(now.sun));
    const { sunlight, warmth, dark } = lightAt(now);
    sun.position.copy(towards).multiplyScalar(reach * 3);
    sun.intensity = 4 * sunlight;
    sun.color.lerpColors(WHITE, LOW, warmth * 0.9);
    const faint = dark * (1 - 0.7 * sunlight);
    shine.color.lerpColors(DAY_SHINE[0], NIGHT_SHINE[0], faint);
    shine.groundColor.lerpColors(DAY_SHINE[1], NIGHT_SHINE[1], dark);
    moon.intensity = 0.7 * faint;
    for (const m of glowing) {
      const { day, night } = m.userData.glow as Glow;
      m.emissiveIntensity = day + (night - day) * dark;
    }
    // Nothing in the picture moves but the sun, so shadows are worked out only when it does.
    renderer.shadowMap.needsUpdate = true;
  };

  let closed = false;
  let last: [Viewpoint, CameraScene] | null = null;
  renderer.shadowMap.autoUpdate = false;
  /** Fits the drawing to the canvas on the page, with this many pixels to one of the page's. */
  const fit = (ratio: number): void => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (closed || w === 0 || h === 0) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    sky.sharpen(ratio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const view: CameraView = {
    show(from, now) {
      if (closed) return;
      last = [from, now];
      earth.turn(now);
      people(now);
      light(now);
      const eye = eyeOf(from);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.up.set(0, 1, 0);
      camera.lookAt(from.target.x, from.target.y, from.target.z);
      camera.rotateZ(-from.tilt);
      sky.around(camera, towards, now);
      renderer.render(scene, camera);
    },
    picture(from, now) {
      fit(window.devicePixelRatio || 1);
      view.show(from, { ...now, chosen: null });
      // Asked for before the browser clears what was just drawn.
      const file = new Promise<Blob>((done, failed) => canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("The picture couldn't be made."))), "image/png"));
      view.resize();
      view.show(from, now);
      return file;
    },
    resize() {
      // Twice as sharp as the page is enough to look at while moving; a saved picture has all there is.
      fit(Math.min(window.devicePixelRatio || 1, 2));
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
