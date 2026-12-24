// Earth under the station in Camera mode (#342): a globe with the game's own pictures (earthPictures.ts), its
// cloud, sea glint and city lights, and the thin air round it.
import * as THREE from "three";
import { GEO_LONGITUDE, orbitFrame, type Vec3 } from "./backdrop";
import type { OrbitType } from "../sim";
import { earthPictures, type EarthDetail, type EarthPicture } from "./earthPictures";

/** The globe's size against how far below it is: big enough that the horizon curves gently. */
const SIZE = 9;

const globeVertex = `
varying vec2 at;
varying vec3 out_;
varying vec3 world;
void main() {
  at = uv;
  out_ = normalize(mat3(modelMatrix) * normal);
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const globeFragment = `
uniform sampler2D day;
uniform sampler2D night;
uniform sampler2D clouds;
uniform sampler2D water;
uniform vec3 sun;
varying vec2 at;
varying vec3 out_;
varying vec3 world;
void main() {
  vec3 n = normalize(out_);
  vec3 eye = normalize(cameraPosition - world);
  float height = dot(n, sun);
  float lit = smoothstep(-0.12, 0.2, height);
  float cloud = smoothstep(0.04, 0.85, texture2D(clouds, at).r);
  // The cloud's own shade on the ground, a little way off.
  float shade = smoothstep(0.04, 0.85, texture2D(clouds, at + vec2(-0.0009, 0.0007)).r);
  // Low sun is warm.
  vec3 warm = mix(vec3(1.0, 0.5, 0.26), vec3(1.0), smoothstep(0.0, 0.4, height));
  vec3 c = texture2D(day, at).rgb * 1.25 * (1.0 - 0.5 * shade) * warm * lit * max(0.18, height * 1.2);
  float glint = pow(max(dot(reflect(-sun, n), eye), 0.0), 60.0) * texture2D(water, at).r;
  c += warm * glint * 0.5 * (1.0 - cloud) * lit;
  c = mix(c, warm * max(0.12, height * 1.15) * lit, cloud * 0.92);
  float city = smoothstep(0.1, 0.45, texture2D(night, at).r);
  c += city * vec3(1.0, 0.66, 0.32) * 1.7 * (1.0 - lit) * (1.0 - cloud * 0.75);
  c += vec3(0.004, 0.008, 0.018) * (1.0 - lit);
  // Haze towards the horizon.
  c += vec3(0.25, 0.5, 1.0) * pow(1.0 - max(dot(n, eye), 0.0), 3.0) * 0.9 * smoothstep(-0.2, 0.35, height);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const airVertex = `
varying vec3 world;
void main() {
  world = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const airFragment = `
uniform vec3 sun;
uniform vec3 middle;
uniform float radius;
varying vec3 world;
void main() {
  vec3 d = normalize(world - cameraPosition);
  vec3 q = middle - cameraPosition;
  vec3 nearest = cameraPosition + d * dot(q, d);
  float h = (length(nearest - middle) - radius) / (radius * 0.022);
  float height = dot(normalize(nearest - middle), sun);
  float a = exp(-max(h, 0.0) * 6.5) * (1.0 - smoothstep(0.4, 0.95, h));
  vec3 c = mix(vec3(1.0, 0.42, 0.16), vec3(0.32, 0.62, 1.0), smoothstep(-0.02, 0.3, height + h * 0.12));
  // By night, only the faint green of the airglow.
  c = c * a * smoothstep(-0.22, 0.18, height) * 1.25 + vec3(0.03, 0.16, 0.07) * a * a * 0.12 * (1.0 - smoothstep(-0.2, 0.1, height));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * How the globe is turned so that the station is over its real place, facing its real way: along the orbit to
 * the right of the grid, as in the game's view.
 */
export function overPlace(orbit: OrbitType, orbits: number): THREE.Matrix4 {
  const { up, along, cross } =
    orbit === "GEO"
      ? {
          up: [Math.cos(GEO_LONGITUDE), Math.sin(GEO_LONGITUDE), 0] as Vec3,
          along: [-Math.sin(GEO_LONGITUDE), Math.cos(GEO_LONGITUDE), 0] as Vec3,
          cross: [0, 0, 1] as Vec3,
        }
      : orbitFrame(orbits);
  // The game's Earth has its pole along z; Three.js's sphere has it along y.
  const local = ([x, y, z]: Vec3) => new THREE.Vector3(x, z, -y);
  return new THREE.Matrix4().makeBasis(local(along), local(up), local(cross).negate()).transpose();
}

export interface CameraEarth {
  group: THREE.Group;
  /** Resolves once its pictures have come, or something plain stands in for them. */
  loaded: Promise<void>;
}

/** Earth, its surface `below` the station. `sun` is shared: change it and the globe's light follows. */
export function buildEarth(below: number, sun: THREE.Vector3, turned: THREE.Matrix4, detail: EarthDetail): CameraEarth {
  const radius = below * SIZE;
  const middle = new THREE.Vector3(0, -radius - below, 0);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = { day: { value: blank as THREE.Texture }, night: { value: blank as THREE.Texture }, clouds: { value: blank as THREE.Texture }, water: { value: blank as THREE.Texture }, sun: { value: sun } };
  const globe = new THREE.Mesh(new THREE.SphereGeometry(radius, 256, 160), new THREE.ShaderMaterial({ uniforms, vertexShader: globeVertex, fragmentShader: globeFragment }));
  globe.position.copy(middle);
  globe.quaternion.setFromRotationMatrix(turned);
  globe.visible = false;
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.022, 192, 128),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: { sun: { value: sun }, middle: { value: middle }, radius: { value: radius } },
      vertexShader: airVertex,
      fragmentShader: airFragment,
    }),
  );
  air.position.copy(middle);
  const group = new THREE.Group();
  group.add(globe, air);

  const loader = new THREE.TextureLoader();
  const load = async ({ src, without: [r, g, b] }: EarthPicture, colour: boolean): Promise<THREE.Texture> => {
    let picture: THREE.Texture;
    try {
      picture = await loader.loadAsync(src);
    } catch (error) {
      console.warn("One of Earth's pictures didn't load.", error);
      picture = new THREE.DataTexture(new Uint8Array([r!, g!, b!, 255]), 1, 1);
      picture.needsUpdate = true;
    }
    if (colour) picture.colorSpace = THREE.SRGBColorSpace;
    picture.wrapS = THREE.RepeatWrapping;
    picture.anisotropy = 8;
    return picture;
  };
  const from = earthPictures(detail);
  const loaded = Promise.all([load(from.day, true), load(from.night, false), load(from.clouds, false), load(from.water, false)]).then(([day, night, clouds, water]) => {
    Object.assign(uniforms.day, { value: day });
    Object.assign(uniforms.night, { value: night });
    Object.assign(uniforms.clouds, { value: clouds });
    Object.assign(uniforms.water, { value: water });
    blank.dispose();
    globe.visible = true;
  });
  return { group, loaded };
}
