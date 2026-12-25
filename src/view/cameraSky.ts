// The sky behind Camera mode's picture: the sun itself (#345), the game's own stars (sky.ts) where they'd really be,
// the Milky Way, and a nebula for whoever wants one (#346).
import * as THREE from "three";
import type { Vec3 } from "./backdrop";
import { globeTurn, type CameraEarth } from "./cameraEarth";
import { starlight, type CameraScene } from "./cameraScene";
import { brightnessOf, catalogueStars, GALACTIC_CENTRE, GALACTIC_POLE } from "./sky";

export interface CameraSky {
  group: THREE.Group;
  /** Fits the stars to a picture with this many of its pixels to one of the page's. */
  sharpen(ratio: number): void;
  /** Puts it round this camera, in this scene, with the sun this way. */
  around(camera: THREE.Camera, sun: THREE.Vector3, scene: CameraScene): void;
}

const facingVertex = `
varying vec2 at;
void main() {
  at = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** A small white disc in a glare that fades out. */
const sunFragment = `
varying vec2 at;
void main() {
  float r = length(at);
  float glare = 0.05 / (r * r * 9.0 + 0.05) * (1.0 - smoothstep(0.35, 1.0, r));
  vec3 c = vec3(1.0, 0.93, 0.8) * glare + vec3(1.0) * (1.0 - smoothstep(0.03, 0.045, r)) * 2.0;
  gl_FragColor = vec4(c, 1.0);
}`;

/** How much of the light from this way gets through Earth's air, and its tint: throughAir in sky.ts. */
const AIR = `
uniform vec3 middle;
uniform float radius;
vec3 throughAir(vec3 d) {
  vec3 q = middle - cameraPosition;
  float along = max(dot(q, d), 0.0);
  float air = exp(-max(length(q - d * along) / radius - 1.0, 0.0) / 0.03);
  return (1.0 - 0.9 * air) * vec3(1.0, 1.0 - 0.35 * air, 1.0 - 0.65 * air);
}`;

const starVertex = `
attribute vec3 colour;
attribute float light;
uniform float bright;
uniform float dot_;
varying vec3 shown;
${AIR}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  float b = light * bright;
  shown = colour * throughAir(normalize(world.xyz - cameraPosition)) * min(1.0, b * 5.0);
  gl_Position = projectionMatrix * viewMatrix * world;
  // Points: brighter stars a little bigger, all of them a pixel or two across.
  gl_PointSize = b < 0.012 ? 0.0 : dot_ * (1.6 + 2.2 * sqrt(min(b, 2.0)) + 1.2 * max(bright - 1.0, 0.0));
}`;
const starFragment = `
varying vec3 shown;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(shown * (1.0 - smoothstep(0.15, 1.0, r)), 1.0);
}`;

const heavensVertex = `
varying vec3 way;
varying vec3 world;
void main() {
  way = position;
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;
// Clouds of noise in space, looked at from the middle: with no edges to join there's no seam, and the noise treats
// x, y and z differently, so that nothing is mirrored.
const heavensFragment = `
uniform float bright;
uniform float nebula;
uniform float hue;
uniform vec3 pole;
uniform vec3 centre;
varying vec3 way;
varying vec3 world;
${AIR}
float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1163, 0.0973));
  p += dot(p, p.zyx + vec3(31.32, 27.17, 35.71));
  return fract((p.x + p.y * 1.37) * p.z);
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
// Each finer layer is turned, so that the grid it's made on never shows.
const mat3 TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float clouds(vec3 p) {
  float sum = 0.0;
  float share = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += share * noise(p);
    p = TURN * p * 2.03 + 7.1;
    share *= 0.5;
  }
  return sum;
}
vec3 colour(float h, float s) {
  vec3 p = abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0);
  return mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), s);
}
void main() {
  vec3 d = normalize(way);
  // Well clear of 0, where the noise's grid starts.
  vec3 p = d + 40.0;
  float across = dot(d, pole);
  float inward = dot(d, centre) * 0.5 + 0.5;
  float fine = clouds(p * 5.3);
  // The Milky Way: faint, brightest towards the galaxy's centre, with dark dust down its middle.
  float band = exp(-across * across * mix(60.0, 26.0, inward));
  float dust = smoothstep(0.42, 0.68, fine) * exp(-across * across * 160.0);
  vec3 c = vec3(0.86, 0.9, 1.0) * band * (0.25 + 0.75 * inward * inward) * (0.4 + fine) * (1.0 - 0.75 * dust) * 0.11 * bright;
  if (nebula > 0.0) {
    float warp = clouds(p * 1.7 + 3.0);
    float broad = clouds(p * 1.5 + warp * 2.4);
    float wisps = clouds(p * 3.1 + vec3(warp, broad, fine) * 2.2);
    float dark = smoothstep(0.5, 0.75, clouds(p * 2.6 + broad * 1.6 + 17.0));
    vec3 glow = colour(hue, 0.8) * pow(smoothstep(0.28, 0.8, broad), 1.7) * 0.85;
    glow += colour(hue + 0.24, 0.72) * pow(smoothstep(0.36, 0.78, wisps), 2.0) * 0.9;
    glow += vec3(1.0, 0.92, 0.95) * pow(smoothstep(0.5, 0.85, broad * 0.5 + wisps * 0.5), 2.0) * 0.6;
    // Its brightest parts level off, rather than burning out to one flat colour.
    c += 1.0 - exp(-1.25 * glow * (1.0 - 0.8 * dark) * nebula);
  }
  // A grain too fine to see, so that the faint parts don't show as steps.
  c += (hash(vec3(gl_FragCoord.xy, 7.0)) - 0.5) / 255.0;
  gl_FragColor = vec4(max(c, 0.0) * throughAir(normalize(world - cameraPosition)), 1.0);
}`;

/** A direction against the stars, as Three.js has it: the pole along y. */
export const local = ([x, y, z]: Vec3) => new THREE.Vector3(x, z, -y);

/** How the sky is turned: against the stars, then with Earth, so that they're the stars over the place below. */
export const skyTurn = (scene: CameraScene): THREE.Matrix4 => globeTurn(scene).multiply(new THREE.Matrix4().makeRotationY(-scene.sky));

/** The sky, `far` off: beyond Earth, so that Earth hides what's behind it. */
export function buildSky(far: number, { middle, radius }: Pick<CameraEarth, "middle" | "radius">): CameraSky {
  const group = new THREE.Group();
  const air = { middle: { value: middle }, radius: { value: radius } };
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
  const size = far * 0.34;
  const sunDisc = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ ...add, vertexShader: facingVertex, fragmentShader: sunFragment }));

  const catalogue = catalogueStars();
  const points = new THREE.BufferGeometry();
  const each = (n: number, from: (i: number) => number[]) => new THREE.Float32BufferAttribute(catalogue.flatMap((_, i) => from(i)), n);
  points.setAttribute("position", each(3, (i) => local(catalogue[i]!.at).multiplyScalar(far).toArray()));
  points.setAttribute("colour", each(3, (i) => catalogue[i]!.colour));
  points.setAttribute("light", each(1, (i) => [brightnessOf(catalogue[i]!.magnitude)]));
  const bright = { value: 0 };
  const dot = { value: 1 };
  const stars = new THREE.Points(points, new THREE.ShaderMaterial({ ...add, uniforms: { ...air, bright, dot_: dot }, vertexShader: starVertex, fragmentShader: starFragment }));
  const nebula = { value: 0 };
  const hue = { value: 0 };
  const heavens = new THREE.Mesh(
    new THREE.SphereGeometry(far, 48, 32),
    new THREE.ShaderMaterial({
      ...add,
      side: THREE.BackSide,
      uniforms: { ...air, bright, nebula, hue, pole: { value: local(GALACTIC_POLE) }, centre: { value: local(GALACTIC_CENTRE) } },
      vertexShader: heavensVertex,
      fragmentShader: heavensFragment,
    }),
  );
  stars.frustumCulled = heavens.frustumCulled = false;
  const turning = new THREE.Group();
  turning.add(heavens, stars);
  group.add(turning, sunDisc);
  return {
    group,
    sharpen: (ratio) => void (dot.value = ratio),
    around(camera, sun, scene) {
      group.position.copy(camera.position);
      sunDisc.position.copy(sun).multiplyScalar(far);
      sunDisc.lookAt(camera.position);
      turning.quaternion.setFromRotationMatrix(skyTurn(scene));
      bright.value = starlight(scene);
      nebula.value = scene.stars.nebula;
      hue.value = scene.stars.hue;
      stars.visible = bright.value > 0;
      heavens.visible = bright.value > 0 || nebula.value > 0;
    },
  };
}
