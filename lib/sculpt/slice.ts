import * as THREE from "three";

export type SwipeSample = {
  x: number;
  y: number;
  time: number;
};

export type SlicePlane = {
  normal: THREE.Vector3;
  point: THREE.Vector3;
  swipeDirection: THREE.Vector2;
  speed: number;
};

const SWIPE_VELOCITY_THRESHOLD = 1.55;
const SWIPE_MIN_DISTANCE = 0.05;

export function computeSwipeVelocity(samples: SwipeSample[]): number {
  if (samples.length < 2) return 0;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dt = Math.max(0.001, (last.time - first.time) / 1000);
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  return Math.hypot(dx, dy) / dt;
}

export function detectFastSwipe(samples: SwipeSample[]): SlicePlane | null {
  if (samples.length < 2) return null;

  const first = samples[0];
  const last = samples[samples.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const distance = Math.hypot(dx, dy);

  if (distance < SWIPE_MIN_DISTANCE) return null;

  const velocity = computeSwipeVelocity(samples);
  if (velocity < SWIPE_VELOCITY_THRESHOLD) return null;

  const swipeDir = new THREE.Vector2(dx, dy).normalize();
  const normal = new THREE.Vector3(-swipeDir.y, swipeDir.x, 0.28 + velocity * 0.04).normalize();
  const midX = (first.x + last.x) * 0.5;
  const midY = (first.y + last.y) * 0.5;
  const point = new THREE.Vector3((midX - 0.5) * 3.2, (0.5 - midY) * 3.2, 0);

  return {
    normal,
    point,
    swipeDirection: swipeDir,
    speed: velocity,
  };
}

export function buildGeometryFromPositions(
  positions: Float32Array,
  normals: Float32Array,
  uvs: Float32Array,
  indices: Uint32Array,
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export function splitGeometryByPlane(
  geometry: THREE.BufferGeometry,
  plane: THREE.Plane,
): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const uvAttr = geometry.getAttribute("uv") as THREE.BufferAttribute;
  const index = geometry.getIndex();

  const sideA = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], indices: [] as number[] };
  const sideB = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], indices: [] as number[] };
  const vertexMapA = new Map<number, number>();
  const vertexMapB = new Map<number, number>();

  const getSide = (i: number) => {
    const v = new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
    return plane.distanceToPoint(v) >= 0 ? "A" : "B";
  };

  const addVertex = (side: "A" | "B", vi: number) => {
    const map = side === "A" ? vertexMapA : vertexMapB;
    const bucket = side === "A" ? sideA : sideB;
    if (map.has(vi)) return map.get(vi)!;

    const idx = bucket.positions.length / 3;
    bucket.positions.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
    bucket.normals.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
    bucket.uvs.push(uvAttr.getX(vi), uvAttr.getY(vi));
    map.set(vi, idx);
    return idx;
  };

  const triCount = index ? index.count / 3 : posAttr.count / 3;

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const s0 = getSide(i0);
    const s1 = getSide(i1);
    const s2 = getSide(i2);

    let side: "A" | "B";
    if (s0 === s1 && s1 === s2) {
      side = s0;
    } else {
      const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
      const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
      const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;
      side = plane.distanceToPoint(new THREE.Vector3(cx, cy, cz)) >= 0 ? "A" : "B";
    }

    const a = addVertex(side, i0);
    const b = addVertex(side, i1);
    const c = addVertex(side, i2);
    const bucket = side === "A" ? sideA : sideB;
    bucket.indices.push(a, b, c);
  }

  const toGeo = (bucket: typeof sideA) => {
    if (bucket.positions.length === 0) {
      return new THREE.BufferGeometry();
    }
    return buildGeometryFromPositions(
      new Float32Array(bucket.positions),
      new Float32Array(bucket.normals),
      new Float32Array(bucket.uvs),
      new Uint32Array(bucket.indices),
    );
  };

  return [toGeo(sideA), toGeo(sideB)];
}

export function applySliceImpulse(
  side: "A" | "B",
  plane: SlicePlane,
  speed: number,
): THREE.Vector3 {
  const sign = side === "A" ? 1 : -1;
  const impulse = plane.normal.clone().multiplyScalar(sign * Math.min(speed * 0.12, 0.85));
  impulse.add(
    new THREE.Vector3(
      plane.swipeDirection.x * 0.22,
      -plane.swipeDirection.y * 0.22,
      0.14 + speed * 0.02,
    ),
  );
  return impulse;
}

export function applySliceSpin(
  side: "A" | "B",
  plane: SlicePlane,
  speed: number,
): THREE.Vector3 {
  const sign = side === "A" ? 1 : -1;
  return new THREE.Vector3(
    sign * plane.swipeDirection.y * speed * 0.35,
    sign * plane.swipeDirection.x * speed * 0.55,
    sign * speed * 0.28,
  );
}

export function createSlicePlaneFromGesture(plane: SlicePlane): THREE.Plane {
  return new THREE.Plane().setFromNormalAndCoplanarPoint(plane.normal, plane.point);
}

export function createBaseSculptGeometry(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1.15, 5);
  const pos = ico.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = Math.max(v.length(), 0.001);
    const theta = Math.atan2(v.y, v.x);
    const phi = Math.acos(THREE.MathUtils.clamp(v.z / r, -1, 1));

    const knot = 0.22 * Math.sin(3 * theta + 2 * phi);
    const ring =
      0.28 *
      Math.exp(-Math.pow((Math.hypot(v.x, v.z) - 0.72) / 0.18, 2)) *
      (0.6 + 0.4 * Math.sin(phi * 4));
    const ribbon = 0.14 * Math.sin(phi * 6 + theta * 3 + Math.sin(theta * 2) * 0.5);
    const sphere = 0.18 * Math.exp(-Math.pow((v.length() - 0.35) / 0.22, 2));
    const cloth = 0.06 * Math.sin(theta * 8 + phi * 5);

    const scale = 1.0 + knot + ring + ribbon + sphere + cloth;
    v.normalize().multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  ico.computeVertexNormals();
  ico.computeBoundingSphere();
  return ico;
}
