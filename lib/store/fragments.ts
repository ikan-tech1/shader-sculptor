"use client";

import { create } from "zustand";
import * as THREE from "three";

export type FragmentTransform = {
  id: string;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  originalPosition: THREE.Vector3;
  originalRotation: THREE.Euler;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
};

export type RipplePulse = {
  x: number;
  y: number;
  startTime: number;
  strength: number;
};

export type VortexState = {
  active: boolean;
  center: THREE.Vector2;
  angle: number;
  strength: number;
  accumulatedAngle: number;
};

export type RecallState = {
  phase: "idle" | "recalling" | "complete";
  startTime: number;
  shockwaveOrigin: THREE.Vector3;
  shockwaveStrength: number;
};

export type SliceLineState = {
  normal: THREE.Vector3;
  startTime: number;
  strength: number;
};

export type SculptPhase = "pristine" | "sliced" | "vortexed" | "rippling" | "recalling";

type FragmentStore = {
  phase: SculptPhase;
  fragments: FragmentTransform[];
  sliceCount: number;
  ripple: RipplePulse | null;
  vortex: VortexState;
  recall: RecallState;
  sliceFlash: number;
  sliceLine: SliceLineState | null;

  setPhase: (phase: SculptPhase) => void;
  setFragments: (fragments: FragmentTransform[]) => void;
  updateFragment: (id: string, patch: Partial<FragmentTransform>) => void;
  incrementSliceCount: () => void;
  triggerRipple: (x: number, y: number) => void;
  clearRipple: () => void;
  setVortex: (patch: Partial<VortexState>) => void;
  resetVortex: () => void;
  startRecall: (origin: THREE.Vector3) => void;
  setRecallPhase: (phase: RecallState["phase"]) => void;
  triggerSliceFlash: (normal: THREE.Vector3) => void;
  tickSliceLine: () => void;
  reset: () => void;
};

const defaultVortex = (): VortexState => ({
  active: false,
  center: new THREE.Vector2(0.5, 0.5),
  angle: 0,
  strength: 0,
  accumulatedAngle: 0,
});

const defaultRecall = (): RecallState => ({
  phase: "idle",
  startTime: 0,
  shockwaveOrigin: new THREE.Vector3(),
  shockwaveStrength: 0,
});

export const useFragmentStore = create<FragmentStore>((set, get) => ({
  phase: "pristine",
  fragments: [],
  sliceCount: 0,
  ripple: null,
  vortex: defaultVortex(),
  recall: defaultRecall(),
  sliceFlash: 0,
  sliceLine: null,

  setPhase: (phase) => set({ phase }),

  setFragments: (fragments) => set({ fragments }),

  updateFragment: (id, patch) =>
    set((state) => ({
      fragments: state.fragments.map((f) =>
        f.id === id
          ? {
              ...f,
              ...patch,
              position: patch.position ?? f.position,
              rotation: patch.rotation ?? f.rotation,
              velocity: patch.velocity ?? f.velocity,
              angularVelocity: patch.angularVelocity ?? f.angularVelocity,
            }
          : f,
      ),
    })),

  incrementSliceCount: () => set((s) => ({ sliceCount: s.sliceCount + 1 })),

  triggerRipple: (x, y) =>
    set({
      ripple: { x, y, startTime: performance.now(), strength: 1.15 },
      phase: "rippling",
    }),

  clearRipple: () => set({ ripple: null }),

  setVortex: (patch) =>
    set((state) => {
      const next = { ...state.vortex, ...patch };
      if (patch.active && patch.angle !== undefined) {
        next.accumulatedAngle = state.vortex.accumulatedAngle + (patch.angle - state.vortex.angle) * 0.15;
      }
      return {
        vortex: next,
        phase: patch.active ? "vortexed" : state.phase,
      };
    }),

  resetVortex: () => set({ vortex: defaultVortex() }),

  startRecall: (origin) =>
    set({
      recall: {
        phase: "recalling",
        startTime: performance.now(),
        shockwaveOrigin: origin.clone(),
        shockwaveStrength: 1.65,
      },
      phase: "recalling",
    }),

  setRecallPhase: (phase) =>
    set((state) => ({
      recall: { ...state.recall, phase },
      phase: phase === "complete" ? "pristine" : state.phase,
    })),

  triggerSliceFlash: (normal) =>
    set({
      sliceFlash: performance.now(),
      sliceLine: {
        normal: normal.clone().normalize(),
        startTime: performance.now(),
        strength: 1,
      },
    }),

  tickSliceLine: () => {
    const line = get().sliceLine;
    if (!line) return;
    const elapsed = (performance.now() - line.startTime) / 1000;
    if (elapsed > 0.85) {
      set({ sliceLine: null });
      return;
    }
    set({
      sliceLine: {
        ...line,
        strength: Math.exp(-elapsed * 3.5),
      },
    });
  },

  reset: () =>
    set({
      phase: "pristine",
      fragments: [],
      sliceCount: 0,
      ripple: null,
      vortex: defaultVortex(),
      recall: defaultRecall(),
      sliceFlash: 0,
      sliceLine: null,
    }),
}));

export function cloneFragmentTransform(
  id: string,
  position: THREE.Vector3,
  rotation: THREE.Euler,
  originalPosition?: THREE.Vector3,
): FragmentTransform {
  const origin = originalPosition ?? position;
  return {
    id,
    position: position.clone(),
    rotation: rotation.clone(),
    originalPosition: origin.clone(),
    originalRotation: rotation.clone(),
    velocity: new THREE.Vector3(),
    angularVelocity: new THREE.Vector3(),
  };
}
