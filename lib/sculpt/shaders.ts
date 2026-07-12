import * as THREE from "three";

export const iridescentVertexShader = /* glsl */ `
uniform float uTime;
uniform vec3 uVortexCenter;
uniform float uVortexAngle;
uniform float uVortexStrength;
uniform float uRecallWave;
uniform vec3 uShockwaveOrigin;

varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;
varying vec2 vUv;
varying float vRecall;
varying float vDistFromCenter;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}

void main() {
  vUv = uv;
  vec3 pos = position;
  vDistFromCenter = length(pos);

  float cloth = noise(pos * 2.4 + uTime * 0.08) * 0.018;
  pos += normal * cloth;

  if (uVortexStrength != 0.0) {
    vec3 offset = pos - uVortexCenter;
    float radius = max(length(offset.xz), 0.001);
    float pull = uVortexStrength * 0.06 / (radius * 0.35 + 0.12);
    offset.xz *= 1.0 - pull * 0.35;
    float spiral = uVortexAngle * uVortexStrength / (radius * 0.42 + 0.28);
    float c = cos(spiral);
    float s = sin(spiral);
    vec3 twisted = vec3(
      offset.x * c - offset.z * s,
      offset.y + sin(spiral * 0.65) * 0.14 * uVortexStrength,
      offset.x * s + offset.z * c
    );
    pos = uVortexCenter + twisted;
  }

  if (uRecallWave > 0.0) {
    vec3 waveDir = normalize(pos - uShockwaveOrigin + vec3(0.0001));
    float waveMag = uRecallWave * (0.18 + 0.08 * sin(uTime * 22.0));
    pos += waveDir * waveMag;
  }

  vNormal = normalize(normalMatrix * normal);
  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorldPos = world.xyz;
  vViewDir = normalize(cameraPosition - world.xyz);
  vRecall = uRecallWave;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const iridescentFragmentShader = /* glsl */ `
uniform float uTime;
uniform vec2 uRippleCenter;
uniform float uRippleTime;
uniform float uRippleStrength;
uniform float uSliceFlash;
uniform vec3 uSliceLine;
uniform float uSliceLineStrength;

varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vViewDir;
varying vec2 vUv;
varying float vRecall;
varying float vDistFromCenter;

vec3 spectral(float t) {
  vec3 a = vec3(0.52, 0.08, 0.92);
  vec3 b = vec3(0.02, 0.78, 0.98);
  vec3 c = vec3(0.98, 0.38, 0.08);
  vec3 d = vec3(0.18, 0.95, 0.55);
  float s = sin(t * 6.283);
  vec3 ab = mix(a, b, 0.5 + 0.5 * s);
  vec3 cd = mix(c, d, 0.5 + 0.5 * cos(t * 4.2 + 1.1));
  return mix(ab, cd, 0.45 + 0.45 * sin(t * 3.1 + 0.7));
}

vec3 thinFilm(vec3 n, vec3 v, float thickness, float t) {
  float cosTheta = max(dot(n, v), 0.0);
  float phase = thickness * cosTheta * 12.0 + t * 0.22 + vDistFromCenter * 0.35;
  return spectral(phase);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float fabricNoise(vec2 uv, float t) {
  vec2 p = uv * 8.0 + vec2(t * 0.04, -t * 0.03);
  float n = 0.0;
  n += hash(floor(p)) * 0.5;
  n += hash(floor(p * 2.1)) * 0.25;
  n += hash(floor(p * 4.3)) * 0.125;
  return n;
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 viewDir = normalize(vViewDir);
  vec3 reflectDir = reflect(-viewDir, n);

  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2);
  float thickness = 0.65 + fabricNoise(vUv, uTime) * 0.35 + fresnel * 0.25;
  vec3 irid = thinFilm(n, viewDir, thickness, uTime);

  float metalSheen = pow(max(dot(reflectDir, normalize(vec3(0.4, 0.9, 0.3))), 0.0), 24.0);
  vec3 col = irid * (0.55 + fresnel * 0.65);
  col += vec3(0.85, 0.92, 1.0) * metalSheen * 0.7;
  col += vec3(0.15, 0.55, 0.95) * fresnel * 0.45;

  float innerGlow = exp(-vDistFromCenter * 0.55) * 0.12;
  col += vec3(0.4, 0.2, 0.95) * innerGlow;

  float rippleDist = length(vUv - uRippleCenter);
  float rippleActive = 0.0;
  float chromaShift = 0.0;

  if (uRippleTime >= 0.0 && uRippleStrength > 0.0) {
    float elapsed = uTime - uRippleTime;
    float dur = 1.6;
    if (elapsed >= 0.0 && elapsed < dur) {
      float t = elapsed / dur;
      rippleActive = (1.0 - t) * sin(t * 3.14159) * uRippleStrength;
      float radius = t * 1.45;
      float ring = exp(-abs(rippleDist - radius) * 8.0);
      chromaShift = ring * rippleActive;
      col = mix(col, spectral(t * 2.5 + rippleDist * 3.0), chromaShift * 0.75);
      col += vec3(0.2, 0.85, 1.0) * ring * rippleActive * 0.55;
      col += vec3(1.0, 0.25, 0.65) * ring * rippleActive * 0.25;
    }
  }

  if (uSliceLineStrength > 0.0) {
    vec3 sliceN = normalize(uSliceLine);
    float sliceDist = abs(dot(vWorldPos, sliceN));
    float sliceEdge = exp(-sliceDist * 18.0) * uSliceLineStrength;
    col += vec3(0.95, 0.98, 1.0) * sliceEdge * 1.2;
    col += vec3(0.4, 0.75, 1.0) * sliceEdge * 0.6;
  }

  float flash = exp(-max(uTime - uSliceFlash, 0.0) * 14.0);
  col += vec3(1.0, 0.98, 0.92) * flash * 0.55;

  if (vRecall > 0.0) {
    float recallRing = sin(vDistFromCenter * 8.0 - uTime * 16.0) * 0.5 + 0.5;
    col += vec3(0.35, 0.65, 1.0) * recallRing * vRecall * 0.35;
    col += vec3(0.95, 0.5, 0.85) * vRecall * 0.15;
  }

  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 1.8);
  col += vec3(0.55, 0.35, 1.0) * rim * 0.35;
  col += vec3(0.08, 0.95, 0.75) * rim * fresnel * 0.25;

  float spec = pow(max(dot(reflectDir, viewDir), 0.0), 64.0);
  col += vec3(spec * 0.85);

  col = col / (col + vec3(0.35));
  col = pow(col, vec3(0.92));

  gl_FragColor = vec4(col, 0.97);
}
`;

export function createIridescentMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: iridescentVertexShader,
    fragmentShader: iridescentFragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uVortexCenter: { value: new THREE.Vector3() },
      uVortexAngle: { value: 0 },
      uVortexStrength: { value: 0 },
      uRecallWave: { value: 0 },
      uShockwaveOrigin: { value: new THREE.Vector3() },
      uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uRippleTime: { value: -1 },
      uRippleStrength: { value: 0 },
      uSliceFlash: { value: -1 },
      uSliceLine: { value: new THREE.Vector3(0, 1, 0) },
      uSliceLineStrength: { value: 0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
  });
}

export function cloneMaterialUniforms(
  source: THREE.ShaderMaterial,
): THREE.ShaderMaterial {
  const mat = source.clone();
  mat.uniforms = THREE.UniformsUtils.clone(source.uniforms);
  return mat;
}
