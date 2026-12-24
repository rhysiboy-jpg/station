// The Illustrated look's backdrop drawn (#267): what backdropOf says, in
// screen space under the grid and the station.
//
// Earth is NASA's Blue Marble by day and Black Marble by night, with cloud
// and a water mask, laid on a globe by one shader: each pixel follows its
// line of sight from the station to the ground, or past the limb into the air
// and space. In low Earth orbit the station looks out sideways from its
// orbit, 51.6 degrees inclined, with the limb near the top of the view; in
// geostationary orbit Earth is a whole, smaller disc.
//
// The cloud is a real cloud map (#285), with the world's real patterns,
// drifting with the prevailing winds, lit and shaded from the sun's side. A
// launch held for weather has a thunderstorm over its site, with lightning (#286).
//
// It must cost a frame next to nothing, on slow machines too: the globe is
// drawn into a texture, at the screen's pixel density or at half size as the
// Earth detail setting says (#288), only when the clock has moved it, and
// that texture is shown. Paused, it costs one sprite.
import { Assets, Container, Geometry, Mesh, RenderTexture, Shader, Sprite, Texture, type Renderer } from "pixi.js";
import dayUrl from "../assets/earth/day.jpg";
import dayLowUrl from "../assets/earth/day-low.jpg";
import nightUrl from "../assets/earth/night.jpg";
import cloudsUrl from "../assets/earth/clouds.jpg";
import cloudsLowUrl from "../assets/earth/clouds-low.jpg";
import waterUrl from "../assets/earth/water.png";
import { ALTITUDE, GEO_LONGITUDE, orbitFrame, pitchFor, skyFrame, TAN_HALF, type Backdrop } from "./backdrop";
import { GALACTIC_CENTRE, GALACTIC_POLE, starsInView } from "./sky";
import { backdropColours as colours } from "./palette";
import { TICKS_PER_ORBIT } from "../sim";
import { DRIFT_ORBITS, WIND } from "./weather";

/** How finely Earth is drawn (#288), and which of its pictures are used (#319). */
export type EarthDetail = "high" | "low";

export interface BackdropView {
  layer: Container;
  /** Shows the backdrop for this moment on a screen this size. */
  /**
   * `steady`: reduced motion, so lightning glows steadily instead of flashing.
   * `detail`: high draws at the screen's pixel density, low at half size (#288).
   */
  update(backdrop: Backdrop, width: number, height: number, steady?: boolean, detail?: EarthDetail): void;
  /** Earth's pictures have loaded and it has been drawn: until then nothing is drawn behind the station. */
  ready(): boolean;
}

/**
 * At high Earth detail the globe is drawn at the screen's own pixel density
 * (#288), up to this; at low, at this share of the screen's size, then
 * stretched, for slower graphics.
 */
const DENSITY = { high: 2, low: 0.5 } as const;
/** At most this many storms over launch sites at once: one a site. */
const MAX_SITE_STORMS = 4;
/** A thunderstorm cluster's reach, in radians of arc: about 2.3 degrees. */
const STORM_RADIUS = 0.04;

const vertex = `
in vec2 aPosition;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aPosition;
}`;

const fragment = `
precision highp float;
in vec2 vUV;
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform sampler2D uWater;
uniform vec2 uSize;
uniform float uMode;
uniform float uDim;
uniform float uNightShare;
uniform float uPitch;
uniform vec3 uUp;
uniform vec3 uAlong;
uniform vec3 uCross;
uniform vec3 uDisc;
uniform float uSunAngle;
uniform vec3 uSpace;
uniform vec3 uAir;
uniform vec3 uCity;
uniform float uOrbits;
uniform vec4 uStorms[${MAX_SITE_STORMS}];
uniform float uStormCount;
uniform float uFlashes;
uniform float uSteady;
uniform float uStarlight;
uniform vec3 uSkyUp;
uniform vec3 uSkyAlong;
uniform vec3 uSkyCross;
uniform vec3 uGalacticPole;
uniform vec3 uGalacticCentre;

const float PI = 3.14159265;
// How far towards the sun a cloud's shade is looked for, in radii of the Earth: about 25 km.
const float CLOUD_SHADOW = 0.004;
const float ALTITUDE = ${ALTITUDE.toFixed(4)};
const float TAN_HALF = ${TAN_HALF.toFixed(5)};
const float GEO_LONGITUDE = ${GEO_LONGITUDE.toFixed(5)};

vec2 mapAt(vec3 w) {
  float lat = asin(clamp(w.z, -1.0, 1.0));
  float lon = atan(w.y, w.x);
  return vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// The prevailing wind at a latitude in degrees, in degrees of longitude an orbit: weather.ts's windAt.
float windAt(float lat) {
  float l = abs(lat);
  float t = lat / 18.0;
  float m = (l - 48.0) / 12.0;
  float p = (l - 75.0) / 8.0;
  return ${WIND.trades.toFixed(3)} * exp(-t * t) + ${WIND.westerlies.toFixed(3)} * exp(-m * m) + ${WIND.polar.toFixed(3)} * exp(-p * p);
}

// Soft value noise, for what the pictures don't have: the storms' lumpy tops and the Milky Way's dust.
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float lumps(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.3 + 7.1) * 0.3 + noise(p * 5.1 + 3.7) * 0.15;
}

// How thick the cloud is here: the cloud map drawn twice, each copy drifting
// with the wind while it fades in and out, back home when it shows most.
float cloudAt(vec2 uv) {
  float drift = windAt(90.0 - uv.y * 180.0) * ${DRIFT_ORBITS.toFixed(1)} / 360.0;
  float a = fract(uOrbits / ${DRIFT_ORBITS.toFixed(1)});
  float b = fract(a + 0.5);
  float wa = 1.0 - abs(2.0 * a - 1.0);
  float wb = 1.0 - wa;
  return wa * texture2D(uClouds, vec2(uv.x - drift * (a - 0.5), uv.y)).r + wb * texture2D(uClouds, vec2(uv.x - drift * (b - 0.5), uv.y)).r;
}

// Thunderstorms over launch sites (#286): towering cloud in a ragged cluster a
// few degrees across, read from the real cloud map at a finer scale so it has
// its texture, lumpy tops with shadow between them so it stands out even over
// cloud, and lightning lighting one part of it and then another. Most of the
// globe is far from any, and skipped at the first test.
float siteStorms(vec3 w, vec2 uv, out float shade, out float flash) {
  float c = 0.0;
  shade = 1.0;
  flash = 0.0;
  for (int i = 0; i < ${MAX_SITE_STORMS}; i++) {
    if (float(i) >= uStormCount) break;
    vec4 s = uStorms[i];
    float d = dot(w, s.xyz);
    if (d < ${Math.cos(STORM_RADIUS * 1.6).toFixed(6)}) continue;
    float r = acos(min(d, 1.0)) / ${STORM_RADIUS.toFixed(4)};
    // Measured in degrees, so the lumps are the same size wherever the site is.
    vec2 deg = uv * vec2(360.0, 180.0) + float(i) * 13.0;
    float towers = lumps(deg * 0.9);
    float tops = lumps(deg * 3.0 + 5.0);
    float body = smoothstep(1.4, 0.4, r + (0.5 - towers) * 0.8);
    float here = clamp(s.w * body * (0.9 + 0.4 * towers), 0.0, 1.0);
    if (here > c) {
      c = here;
      shade = mix(0.6, 1.05, smoothstep(0.2, 0.8, tops * 0.6 + towers * 0.4));
    }
    // Now and then a part of it lights up, never on a pattern.
    vec2 g = uv * vec2(360.0, 180.0) / 0.7;
    vec2 cell = floor(g) + vec2(uFlashes, float(i) * 7.0);
    vec2 spot = 0.5 + (vec2(hash(cell + 3.1), hash(cell + 5.7)) - 0.5) * 0.5;
    float on = uSteady > 0.5 ? 0.3 : step(0.88, hash(cell));
    float glow = uSteady > 0.5 ? 1.0 : smoothstep(0.55, 0.0, length(fract(g) - spot));
    flash = max(flash, on * glow * here * smoothstep(0.6, 1.0, s.w));
  }
  return c;
}

// The Milky Way (#290), faint along the galactic plane and brightest towards
// the galaxy's centre, lumpy with dust: in direction s against the sky.
vec3 milkyWay(vec3 s) {
  float b = dot(s, uGalacticPole);
  float centre = dot(s, uGalacticCentre) * 0.5 + 0.5;
  float band = exp(-b * b / (0.012 + 0.03 * centre * centre));
  vec2 at = vec2(atan(s.y, s.x), asin(clamp(s.z, -1.0, 1.0))) * 40.0;
  float dust = 0.55 + 0.45 * lumps(at) - 0.35 * smoothstep(0.55, 0.8, lumps(at * 0.5 + 9.0)) * exp(-b * b / 0.002);
  return vec3(0.75, 0.8, 0.95) * band * (0.35 + 0.65 * centre * centre) * max(dust, 0.0) * 0.07;
}

// The ground at world point w, with its normal n, the way back to the eye and
// the way to the sun in the view's frame: day and night pictures, cloud, sun
// glint on water, haze near the limb, and city lights where it's night.
vec3 ground(vec3 w, vec3 n, vec3 eye, vec3 sun, vec3 sunward, float lit) {
  vec2 uv = mapAt(w);
  vec3 day = texture2D(uDay, uv).rgb;
  vec3 night = texture2D(uNight, uv).rgb;
  float thick = cloudAt(uv);
  // Thin haze thinned, thick cloud kept: the ground shows through as it does from orbit.
  float cloud = smoothstep(0.06, 0.8, thick) * 0.96;
  // Cloud a little way towards the sun: it shades the tops behind it, and the ground.
  float before = cloudAt(mapAt(normalize(w + sunward * CLOUD_SHADOW)));
  float tops = clamp(0.7 + 0.3 * thick + (thick - before) * 0.9, 0.5, 1.08);
  float storm = 0.0;
  float shade = 1.0;
  float flash = 0.0;
  if (uStormCount > 0.0) storm = siteStorms(w, uv, shade, flash);
  cloud = max(cloud, storm);
  float water = texture2D(uWater, uv).r;
  vec3 c = mix(day * (1.0 - 0.45 * smoothstep(0.1, 0.8, before)), vec3(0.93, 0.95, 0.97) * tops, cloud);
  c = mix(c, vec3(0.93, 0.95, 0.97) * shade, storm);
  float sunlight = max(dot(n, sun), 0.0);
  vec3 halfway = normalize(sun + eye);
  float glint = pow(max(dot(n, halfway), 0.0), 400.0) * water * (1.0 - cloud) * 0.22;
  c = c * (0.6 + 0.4 * sunlight) + glint;
  float graze = 1.0 - max(dot(n, eye), 0.0);
  c = mix(c, uAir, pow(graze, 3.0) * 0.8);
  vec3 byDay = c * (1.0 - uDim);
  // The night picture's cities are grey-white; the land around them is blue, with next to no red.
  float lights = smoothstep(0.1, 0.4, night.r) * (1.0 - cloud * 0.8);
  // By night: the ground and cloud faint and blue under moonlight, and the cities lit.
  vec3 moonlit = mix(day, vec3(0.8) * tops, cloud) * vec3(0.35, 0.45, 0.7) * 0.22;
  vec3 byNight = moonlit * (1.0 - uDim * 0.5) + uCity * lights;
  // Lightning: bright in the dark, all but lost against sunlit cloud.
  return mix(byNight, byDay, lit) + vec3(0.85, 0.9, 1.0) * flash * mix(2.0, 0.08, lit);
}

// Low Earth orbit: how much this part of the view is day. The line between
// day and night is a wide twilight, leaning a little, that has wholly crossed
// the view when backdropOf says it's all night.
const float TWILIGHT = 0.12;
float litAt(vec2 at) {
  if (uNightShare <= 0.0) return 1.0;
  if (uNightShare >= 1.0) return 0.0;
  float edge = uNightShare * (1.0 + 2.0 * TWILIGHT) - TWILIGHT;
  return smoothstep(edge - TWILIGHT, edge + TWILIGHT, at.x + (at.y - 0.5) * 0.08);
}

vec3 fills(vec2 px) {
  vec2 p = vec2((vUV.x * 2.0 - 1.0) * uSize.x / uSize.y, vUV.y * 2.0 - 1.0);
  vec3 forward = vec3(0.0, cos(uPitch), -sin(uPitch));
  vec3 down = vec3(0.0, -sin(uPitch), -cos(uPitch));
  vec3 d = normalize(forward + vec3(1.0, 0.0, 0.0) * p.x * TAN_HALF + down * p.y * TAN_HALF);
  vec3 eyeAt = vec3(0.0, 0.0, 1.0 + ALTITUDE);
  float b = dot(eyeAt, d);
  float near = b * b - (dot(eyeAt, eyeAt) - 1.0);
  float lit = litAt(vUV);
  // The sun ahead and high, so the glint shows on the sea.
  vec3 sun = normalize(vec3(-0.3, 0.7, 0.55));
  // Past the limb: the thin blue air, then space and stars. By night only a faint glow of air.
  float closest = length(eyeAt + d * max(-b, 0.0)) - 1.0;
  float air = exp(-max(closest, 0.0) / 0.018) * (0.35 + 0.65 * lit);
  vec3 sky = uSpace * (1.0 - uDim);
  // The Milky Way only where the sky shows, and only at night: it costs.
  float dark = uStarlight * (1.0 - lit) * (1.0 - clamp(air * 3.0, 0.0, 1.0));
  if (dark > 0.0 && near < 0.003) sky += milkyWay(d.x * uSkyAlong + d.y * uSkyCross + d.z * uSkyUp) * dark * (1.0 - uDim * 0.5);
  sky = mix(sky, uAir * mix(0.45, 1.3 * (1.0 - uDim), lit), clamp(air, 0.0, 1.0));
  // Airglow: a thin green line of glowing air, about 100 km up, over the night side.
  float glow = (closest - 0.0155) / 0.0016;
  sky += vec3(0.25, 0.75, 0.35) * 0.22 * exp(-glow * glow) * (1.0 - lit) * (1.0 - uDim * 0.5);
  if (near <= 0.0 || -b - sqrt(near) <= 0.0) return sky;
  vec3 hit = eyeAt + d * (-b - sqrt(near));
  vec3 w = hit.x * uAlong + hit.y * uCross + hit.z * uUp;
  vec3 c = ground(w, hit, -d, sun, sun.x * uAlong + sun.y * uCross + sun.z * uUp, lit);
  // Warm light where day turns to night.
  float dusk = lit * (1.0 - lit) * 4.0;
  c *= mix(vec3(1.0), vec3(1.15, 0.85, 0.65), dusk * 0.6);
  // The limb's edge softened into the air, so it doesn't step.
  return mix(sky, c, smoothstep(0.0, 0.003, near));
}

vec3 disc(vec2 px) {
  vec2 q = (px - uDisc.xy) / uDisc.z;
  float r2 = dot(q, q);
  vec3 sun = normalize(vec3(cos(uSunAngle), -sin(uSunAngle), 0.12));
  if (r2 < 1.0) {
    vec3 n = vec3(q.x, -q.y, sqrt(1.0 - r2));
    vec3 w = vec3(cos(GEO_LONGITUDE) * n.z - sin(GEO_LONGITUDE) * n.x, sin(GEO_LONGITUDE) * n.z + cos(GEO_LONGITUDE) * n.x, n.y);
    float lit = smoothstep(-0.06, 0.1, dot(n, sun));
    return ground(w, n, vec3(0.0, 0.0, 1.0), sun, vec3(cos(GEO_LONGITUDE) * sun.z - sin(GEO_LONGITUDE) * sun.x, sin(GEO_LONGITUDE) * sun.z + cos(GEO_LONGITUDE) * sun.x, sun.y), lit);
  }
  float rim = sqrt(r2) - 1.0;
  vec2 outward = q / sqrt(r2);
  float sunward = smoothstep(-0.3, 0.4, dot(vec2(outward.x, -outward.y), sun.xy));
  float air = exp(-rim / 0.02) * sunward;
  return mix(uSpace, uAir * 1.3, clamp(air, 0.0, 1.0)) * (1.0 - uDim);
}

void main() {
  vec2 px = vUV * uSize;
  vec3 c = uMode < 0.5 ? fills(px) : disc(px);
  gl_FragColor = vec4(c, 1.0);
}`;

/** A star's soft dot, this many pixels across, drawn once. */
const STAR_DOT = 16;
let dot: Texture | null = null;
function starDot(): Texture {
  if (dot) return dot;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = STAR_DOT;
  const g = canvas.getContext("2d")!;
  const glow = g.createRadialGradient(STAR_DOT / 2, STAR_DOT / 2, 0, STAR_DOT / 2, STAR_DOT / 2, STAR_DOT / 2);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(0.35, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, STAR_DOT, STAR_DOT);
  dot = Texture.from(canvas);
  return dot;
}

const rgb = (hex: number): Float32Array => new Float32Array([((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255]);

/** `loaded` is called once Earth's pictures have loaded, so the view can be drawn again. */
/**
 * The storms over launch sites that can be seen now, as the shader takes
 * them (centre on the unit globe, strength): one a site, the strongest, and
 * none whose site is round the far side, so nothing is worked out for them.
 */
function stormsInView(b: Backdrop): [number, number, number, number][] {
  const toward =
    b.earth.kind === "fills" ? orbitFrame(b.orbits).up : ([Math.cos(GEO_LONGITUDE), Math.sin(GEO_LONGITUDE), 0] as const);
  // From low Earth orbit the ground is seen to about 34 degrees from straight down; from geostationary, a hemisphere.
  const near = b.earth.kind === "fills" ? Math.cos((40 * Math.PI) / 180) : 0;
  const bySite = new Map<string, [number, number, number, number]>();
  for (const s of b.storms) {
    if (s.strength <= 0) continue;
    const lat = (s.latitude * Math.PI) / 180;
    const lon = (s.longitude * Math.PI) / 180;
    const at: [number, number, number, number] = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat), s.strength];
    if (at[0] * toward[0] + at[1] * toward[1] + at[2] * toward[2] < near) continue;
    const key = `${s.latitude},${s.longitude}`;
    if ((bySite.get(key)?.[3] ?? 0) < s.strength) bySite.set(key, at);
  }
  return [...bySite.values()].slice(0, MAX_SITE_STORMS);
}

/** What stands in for a picture that wouldn't load (#316): open ocean for the day's; no lights, cloud or glint for the others. */
const OCEAN = [12, 34, 66];
const NOTHING = [0, 0, 0];
const plain = ([r, g, b]: number[]): Texture => Texture.from({ resource: new Uint8Array([r!, g!, b!, 255]), width: 1, height: 1 });

/** Earth's pictures at this level: Low has the two big ones at half the size, a quarter of the pixels. */
function mapsAt(detail: EarthDetail) {
  const low = detail === "low";
  const day = low ? dayLowUrl : dayUrl;
  const clouds = low ? cloudsLowUrl : cloudsUrl;
  return [
    { slot: "uDay", src: day, from: day, without: OCEAN },
    { slot: "uNight", src: nightUrl, from: nightUrl, without: NOTHING },
    // The cloud map is grey: kept as one channel, a quarter of the graphics memory.
    { slot: "uClouds", src: clouds, from: { src: clouds, data: { format: "r8unorm" } }, without: NOTHING },
    { slot: "uWater", src: waterUrl, from: waterUrl, without: NOTHING },
  ];
}

/** Lets go of these pictures, but not any that this level uses. */
function letGo(pictures: string[], using: EarthDetail | null): void {
  const kept = using ? mapsAt(using).map((m) => m.src) : [];
  for (const src of pictures) if (!kept.includes(src) && Assets.cache.has(src)) void Assets.unload(src);
}

/** How long after a picture fails to load to try it once more. */
const RETRY_MS = 1000;

/** One of Earth's pictures, tried twice; null if it won't load, so the rest are still drawn. */
async function picture(from: string | { src: string; data: object }): Promise<Texture | null> {
  for (let tries = 0; tries < 2; tries++) {
    if (tries > 0) await new Promise((again) => setTimeout(again, RETRY_MS));
    try {
      return await Assets.load<Texture>(from);
    } catch (error) {
      console.warn("One of Earth's pictures didn't load.", error);
    }
  }
  return null;
}

export function createBackdropView(renderer: Renderer, loaded: () => void): BackdropView {
  const layer = new Container();
  layer.label = "backdrop";
  const shader = Shader.from({
    gl: { vertex, fragment, name: "earth" },
    resources: {
      uDay: Texture.WHITE.source,
      uNight: Texture.WHITE.source,
      uClouds: Texture.WHITE.source,
      uWater: Texture.WHITE.source,
      earth: {
        uSize: { value: new Float32Array([1, 1]), type: "vec2<f32>" },
        uMode: { value: 0, type: "f32" },
        uDim: { value: 0, type: "f32" },
        uNightShare: { value: 0, type: "f32" },
        uPitch: { value: 0, type: "f32" },
        uUp: { value: new Float32Array(3), type: "vec3<f32>" },
        uAlong: { value: new Float32Array(3), type: "vec3<f32>" },
        uCross: { value: new Float32Array(3), type: "vec3<f32>" },
        uDisc: { value: new Float32Array(3), type: "vec3<f32>" },
        uSunAngle: { value: 0, type: "f32" },
        uSpace: { value: rgb(colours.space), type: "vec3<f32>" },
        uAir: { value: rgb(colours.limb), type: "vec3<f32>" },
        uCity: { value: rgb(colours.city), type: "vec3<f32>" },
        uOrbits: { value: 0, type: "f32" },
        uStorms: { value: new Float32Array(4 * MAX_SITE_STORMS), type: "vec4<f32>", size: MAX_SITE_STORMS },
        uStormCount: { value: 0, type: "f32" },
        uFlashes: { value: 0, type: "f32" },
        uSteady: { value: 0, type: "f32" },
        uStarlight: { value: 0, type: "f32" },
        uSkyUp: { value: new Float32Array(3), type: "vec3<f32>" },
        uSkyAlong: { value: new Float32Array(3), type: "vec3<f32>" },
        uSkyCross: { value: new Float32Array(3), type: "vec3<f32>" },
        uGalacticPole: { value: new Float32Array(GALACTIC_POLE), type: "vec3<f32>" },
        uGalacticCentre: { value: new Float32Array(GALACTIC_CENTRE), type: "vec3<f32>" },
      },
    },
  });
  const geometry = new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
  const globe = new Mesh({ geometry, shader });
  const shown = new Sprite();
  layer.addChild(shown);
  const starLayer = new Container();
  const starSprites: Sprite[] = [];
  let target: RenderTexture | null = null;
  /** The level of detail whose pictures are asked for, and the one whose pictures are on the globe. */
  let wanted: EarthDetail | null = null;
  let showing: EarthDetail | null = null;
  let drawnKey = "";

  /**
   * Loads this level's pictures and puts them on the globe (#319): only once Earth is about to show. Until they
   * come, the ones there stay; then those are let go, for the graphics memory.
   */
  async function show(detail: EarthDetail): Promise<void> {
    wanted = detail;
    const pictures = await Promise.all(mapsAt(detail).map(async (map) => ({ ...map, texture: await picture(map.from) })));
    const mine = pictures.filter((p) => p.texture).map((p) => p.src);
    // The player has changed the setting again since.
    if (wanted !== detail) return letGo(mine, showing);
    for (const { slot, without, texture } of pictures) {
      if (texture) {
        texture.source.addressMode = "repeat";
        // Mipmaps, so the pictures shrink cleanly onto the small geostationary disc and towards the limb.
        texture.source.autoGenerateMipmaps = true;
        texture.source.style.mipmapFilter = "linear";
        texture.source.updateMipmaps();
      }
      shader.resources[slot] = (texture ?? plain(without)).source;
    }
    const before = showing;
    showing = detail;
    if (before) letGo(mapsAt(before).map((m) => m.src), detail);
    loaded();
  }

  return {
    layer,
    ready: () => drawnKey !== "",
    update(b, width, height, steady = false, detail = "high") {
      if (wanted !== detail) void show(detail);
      if (!showing) return;
      const density = Math.min(renderer.resolution, DENSITY[detail]);
      const w = Math.max(1, Math.round(width * density));
      const h = Math.max(1, Math.round(height * density));
      // Redrawn only when Earth has moved by about a pixel, the light has changed, or the screen.
      const turn = Math.round(b.orbits * 20000);
      const storms = stormsInView(b);
      const key = `${showing}:${w}x${h}:${b.earth.kind}:${turn}:${Math.round(b.night * 1000)}:${Math.round(b.dim * 1000)}:${storms.map((x) => Math.round(x[3]! * 1000)).join(",")}:${steady}:${Math.round(b.starlight * 100)}`;
      if (key === drawnKey) return;
      if (!target || target.width !== w || target.height !== h) {
        target?.destroy(true);
        target = RenderTexture.create({ width: w, height: h, resolution: 1 });
        shown.texture = target;
      }
      const u = shader.resources.earth.uniforms as Record<string, number | Float32Array>;
      (u.uSize as Float32Array).set([width, height]);
      u.uDim = b.dim;
      u.uNightShare = b.night;
      u.uOrbits = b.orbits;
      const packed = u.uStorms as Float32Array;
      packed.fill(0);
      storms.forEach((x, i) => packed.set(x, i * 4));
      u.uStormCount = storms.length;
      // A new pattern of flashes every other tick.
      u.uFlashes = Math.floor(b.orbits * (TICKS_PER_ORBIT / 2)) % 1000;
      u.uSteady = steady ? 1 : 0;
      u.uStarlight = b.starlight;
      if (b.earth.kind === "fills") {
        u.uMode = 0;
        // Looking down just far enough that the limb sits where backdropOf puts it.
        u.uPitch = pitchFor(b.earth.limb);
        const frame = orbitFrame(b.orbits);
        (u.uUp as Float32Array).set(frame.up);
        (u.uAlong as Float32Array).set(frame.along);
        (u.uCross as Float32Array).set(frame.cross);
        const sky = skyFrame(b.orbits);
        (u.uSkyUp as Float32Array).set(sky.up);
        (u.uSkyAlong as Float32Array).set(sky.along);
        (u.uSkyCross as Float32Array).set(sky.cross);
      } else {
        u.uMode = 1;
        (u.uDisc as Float32Array).set([b.earth.x * width, b.earth.y * height, b.earth.radius * Math.min(width, height)]);
        u.uSunAngle = b.earth.sunAngle;
      }
      globe.scale.set(w, h);
      renderer.render({ container: globe, target, clear: true });
      // The stars over it, as soft points.
      const shownStars = starsInView(b, width, height);
      while (starSprites.length < shownStars.length) {
        const sprite = new Sprite(starDot());
        sprite.anchor.set(0.5);
        sprite.blendMode = "add";
        starSprites.push(sprite);
        starLayer.addChild(sprite);
      }
      starSprites.forEach((sprite, i) => {
        const star = shownStars[i];
        sprite.visible = star !== undefined;
        if (!star) return;
        const dim = 1 - b.dim * 0.3;
        sprite.position.set(star.x * (w / width), star.y * (h / height));
        // Points: brighter stars a little bigger, all of them a pixel or two across.
        sprite.scale.set(((1.3 + 1.6 * Math.sqrt(Math.min(star.brightness, 1.5))) * (w / width)) / STAR_DOT);
        sprite.tint = (Math.round(star.colour[0] * 255) << 16) | (Math.round(star.colour[1] * 255) << 8) | Math.round(star.colour[2] * 255);
        sprite.alpha = Math.min(1, star.brightness * 6) * dim;
      });
      if (shownStars.length > 0) renderer.render({ container: starLayer, target, clear: false });
      shown.scale.set(width / w, height / h);
      drawnKey = key;
    },
  };
}
