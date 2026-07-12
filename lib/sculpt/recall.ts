import * as THREE from "three";
import type { FragmentTransform, RecallState } from "@/lib/store/fragments";

export type SpringConfig = {
  stiffness: number;
  damping: number;
  shockwaveSpeed: number;
  shockwaveDecay: number;
  magneticBoost: number;
};

export const DEFAULT_SPRING: SpringConfig = {
  stiffness: 22,
  damping: 0.78,
  shockwaveSpeed: 5.5,
  shockwaveDecay: 1.8,
  magneticBoost: 1.35,
};

export function stepRecallSpring(
  fragment: FragmentTransform,
  recall: RecallState,
  dt: number,
  config: SpringConfig = DEFAULT_SPRING,
): FragmentTransform {
  const distToOrigin = fragment.position.distanceTo(fragment.originalPosition);
  const magnetic = 1 + config.magneticBoost * Math.exp(-distToOrigin * 1.2);

  const toOrigin = fragment.originalPosition.clone().sub(fragment.position);
  const springForce = toOrigin.multiplyScalar(config.stiffness * magnetic * dt);
  fragment.velocity.add(springForce);

  const rotDiff = new THREE.Vector3(
    fragment.originalRotation.x - fragment.rotation.x,
    fragment.originalRotation.y - fragment.rotation.y,
    fragment.originalRotation.z - fragment.rotation.z,
  );
  fragment.angularVelocity.add(rotDiff.multiplyScalar(config.stiffness * 0.65 * dt));

  if (recall.phase === "recalling") {
    const elapsed = (performance.now() - recall.startTime) / 1000;
    const waveRadius = elapsed * config.shockwaveSpeed;
    const dist = fragment.position.distanceTo(recall.shockwaveOrigin);
    const wave = Math.exp(-Math.abs(dist - waveRadius) * config.shockwaveDecay);
    const push = fragment.position
      .clone()
      .sub(recall.shockwaveOrigin)
      .normalize()
      .multiplyScalar(wave * recall.shockwaveStrength * dt * 3.8);
    fragment.velocity.add(push);

    const snap = Math.exp(-elapsed * 2.5) * 0.4;
    fragment.velocity.add(toOrigin.clone().normalize().multiplyScalar(snap * dt * 4));
  }

  fragment.velocity.multiplyScalar(config.damping);
  fragment.angularVelocity.multiplyScalar(config.damping * 0.96);
  fragment.position.add(fragment.velocity.clone().multiplyScalar(dt));
  fragment.rotation.x += fragment.angularVelocity.x * dt;
  fragment.rotation.y += fragment.angularVelocity.y * dt;
  fragment.rotation.z += fragment.angularVelocity.z * dt;

  return fragment;
}

export function stepFragmentDrift(
  fragment: FragmentTransform,
  dt: number,
  time: number,
): FragmentTransform {
  fragment.velocity.y += Math.sin(time * 1.4 + fragment.position.x * 3) * 0.002;
  fragment.velocity.multiplyScalar(0.992);
  fragment.angularVelocity.multiplyScalar(0.998);

  fragment.position.add(fragment.velocity.clone().multiplyScalar(dt));
  fragment.rotation.x += fragment.angularVelocity.x * dt;
  fragment.rotation.y += fragment.angularVelocity.y * dt;
  fragment.rotation.z += fragment.angularVelocity.z * dt;

  return fragment;
}

export function isRecallComplete(fragments: FragmentTransform[], epsilon = 0.012): boolean {
  return fragments.every(
    (f) =>
      f.position.distanceTo(f.originalPosition) < epsilon &&
      f.velocity.length() < 0.015 &&
      f.angularVelocity.length() < 0.02,
  );
}

export function recallProgress(fragments: FragmentTransform[]): number {
  if (fragments.length === 0) return 1;
  let sum = 0;
  for (const f of fragments) {
    const maxDist = Math.max(f.originalPosition.length() + 0.5, 0.001);
    sum += 1 - THREE.MathUtils.clamp(f.position.distanceTo(f.originalPosition) / maxDist, 0, 1);
  }
  return sum / fragments.length;
}
