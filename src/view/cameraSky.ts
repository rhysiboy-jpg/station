// The sky behind Camera mode's picture: the sun itself (#345).
import * as THREE from "three";

export interface CameraSky {
  group: THREE.Group;
  /** Puts it round this camera, with the sun this way. */
  around(camera: THREE.Camera, sun: THREE.Vector3): void;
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

/** The sky, `far` off: beyond Earth, so that Earth hides what's behind it. */
export function buildSky(far: number): CameraSky {
  const group = new THREE.Group();
  const size = far * 0.34;
  const sunDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.ShaderMaterial({ vertexShader: facingVertex, fragmentShader: sunFragment, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  sunDisc.name = "sun";
  group.add(sunDisc);
  return {
    group,
    around(camera, sun) {
      group.position.copy(camera.position);
      sunDisc.position.copy(sun).multiplyScalar(far);
      sunDisc.lookAt(camera.position);
    },
  };
}
