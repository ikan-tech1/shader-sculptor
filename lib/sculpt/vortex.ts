import * as THREE from "three";

export type VortexInput = {
  centerX: number;
  centerY: number;
  deltaAngle: number;
  pointerCount: number;
  accumulatedAngle?: number;
};

const VORTEX_STRENGTH = 3.2;

export function computeVortexStrength(input: VortexInput): number {
  if (input.pointerCount < 2) return 0;
  const spin = input.deltaAngle * VORTEX_STRENGTH;
  const momentum = (input.accumulatedAngle ?? 0) * 0.08;
  return THREE.MathUtils.clamp(spin + momentum, -4.5, 4.5);
}

export function screenToNdc(x: number, y: number): THREE.Vector2 {
  return new THREE.Vector2(x * 2 - 1, -(y * 2 - 1));
}

export function applyVortexToVertex(
  localPos: THREE.Vector3,
  worldCenter: THREE.Vector3,
  angle: number,
  strength: number,
): THREE.Vector3 {
  if (Math.abs(strength) < 0.001) return localPos;

  const offset = localPos.clone().sub(worldCenter);
  const radius = Math.max(offset.length(), 0.001);
  const pull = strength * 0.05 / (radius * 0.5 + 0.15);
  offset.multiplyScalar(1 - pull * 0.3);

  const spiral = angle * strength * (1 / (radius * 0.55 + 0.35));
  const cos = Math.cos(spiral);
  const sin = Math.sin(spiral);

  const rotated = new THREE.Vector3(
    offset.x * cos - offset.z * sin,
    offset.y + Math.sin(spiral * 0.65) * 0.12 * strength,
    offset.x * sin + offset.z * cos,
  );

  return worldCenter.clone().add(rotated);
}

export const vortexUniforms = {
  uVortexCenter: { value: new THREE.Vector3() },
  uVortexAngle: { value: 0 },
  uVortexStrength: { value: 0 },
};
