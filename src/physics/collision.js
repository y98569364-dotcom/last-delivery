import * as THREE from 'three';

/**
 * Exact-fit AABB & OBB collision solver with sub-stepped swept movement
 * and Minimum Translation Vector (MTV) push-out so neither player nor
 * scooter ever ghosts/tunnels through walls, cars, counters, or poles.
 */

export function makeAABB(minX, maxX, minZ, maxZ, tag = 'solid', active = true) {
  return { type: 'aabb', minX, maxX, minZ, maxZ, tag, active };
}

export function makeOBB(cx, cz, halfW, halfL, yaw, tag = 'vehicle', active = true) {
  return { type: 'obb', cx, cz, halfW, halfL, yaw, tag, active };
}

function resolveCircleAABB(pos, radius, box) {
  const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return null;

  let nx = 0;
  let nz = 0;
  let pen = 0;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
    pen = radius - dist;
  } else {
    // Center is inside AABB: push out along nearest face
    const left = Math.abs(pos.x - box.minX);
    const right = Math.abs(box.maxX - pos.x);
    const top = Math.abs(pos.z - box.minZ);
    const bottom = Math.abs(box.maxZ - pos.z);
    const m = Math.min(left, right, top, bottom);
    if (m === left) { nx = -1; pen = left + radius; }
    else if (m === right) { nx = 1; pen = right + radius; }
    else if (m === top) { nz = -1; pen = top + radius; }
    else { nz = 1; pen = bottom + radius; }
  }

  return { nx, nz, pen, tag: box.tag };
}

function resolveCircleOBB(pos, radius, obb) {
  const cos = Math.cos(-obb.yaw);
  const sin = Math.sin(-obb.yaw);
  const relX = pos.x - obb.cx;
  const relZ = pos.z - obb.cz;

  // Transform circle center into OBB local space
  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  const closestX = Math.max(-obb.halfW, Math.min(localX, obb.halfW));
  const closestZ = Math.max(-obb.halfL, Math.min(localZ, obb.halfL));
  const dx = localX - closestX;
  const dz = localZ - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return null;

  let lnx = 0;
  let lnz = 0;
  let pen = 0;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    lnx = dx / dist;
    lnz = dz / dist;
    pen = radius - dist;
  } else {
    const dxPen = obb.halfW - Math.abs(localX);
    const dzPen = obb.halfL - Math.abs(localZ);
    if (dxPen < dzPen) {
      lnx = localX >= 0 ? 1 : -1;
      pen = dxPen + radius;
    } else {
      lnz = localZ >= 0 ? 1 : -1;
      pen = dzPen + radius;
    }
  }

  // Rotate normal back to world space
  const wCos = Math.cos(obb.yaw);
  const wSin = Math.sin(obb.yaw);
  const nx = lnx * wCos - lnz * wSin;
  const nz = lnx * wSin + lnz * wCos;

  return { nx, nz, pen, tag: obb.tag };
}

/**
 * Moves a circular body from `pos` by `displacement` using sub-stepped swept collision.
 * Resolves overlaps with MTV push-out and removes only the inward velocity component.
 */
export function moveWithSweptCollision(pos, vel, displacement, radius, colliders, bounce = 0.08) {
  const dist = Math.hypot(displacement.x, displacement.z);
  const maxStep = Math.max(0.18, radius * 0.42);
  const steps = Math.max(1, Math.min(12, Math.ceil(dist / maxStep)));
  const stepX = displacement.x / steps;
  const stepZ = displacement.z / steps;

  let maxImpact = 0;
  let hitTag = null;
  const hitNormal = new THREE.Vector2(0, 0);

  for (let s = 0; s < steps; s++) {
    pos.x += stepX;
    pos.z += stepZ;

    // Two solver passes per sub-step for clean corner sliding
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c || c.active === false) continue;

        const hit = c.type === 'obb'
          ? resolveCircleOBB(pos, radius, c)
          : resolveCircleAABB(pos, radius, c);

        if (hit) {
          pos.x += hit.nx * hit.pen;
          pos.z += hit.nz * hit.pen;

          const vn = vel.x * hit.nx + vel.z * hit.nz;
          if (vn < 0) {
            const impact = -vn;
            if (impact > maxImpact) {
              maxImpact = impact;
              hitTag = hit.tag;
              hitNormal.set(hit.nx, hit.nz);
            }
            // Zero inward component (+ subtle speed-scaled restitution)
            const rest = impact > 3.5 ? bounce : 0;
            vel.x -= (1 + rest) * vn * hit.nx;
            vel.z -= (1 + rest) * vn * hit.nz;
          }
        }
      }
    }
  }

  return { collided: maxImpact > 0.1, maxImpact, hitTag, hitNormal };
}

/**
 * Updates small knockback-reactive props (traffic cones, cardboard boxes, trash bins)
 * when bumped by the player or scooter.
 */
export function updateKnockbackProps(props, dt, moverPos, moverVel, moverRadius, onHit) {
  const moverSpeed = Math.hypot(moverVel.x, moverVel.z);
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const dx = p.mesh.position.x - moverPos.x;
    const dz = p.mesh.position.z - moverPos.z;
    const minDist = moverRadius + p.radius;
    const dSq = dx * dx + dz * dz;

    if (dSq < minDist * minDist && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const nx = dx / d;
      const nz = dz / d;
      const push = minDist - d;
      p.mesh.position.x += nx * push;
      p.mesh.position.z += nz * push;

      const kick = Math.max(2.4, moverSpeed * 1.15);
      p.vel.x = nx * kick + moverVel.x * 0.35;
      p.vel.z = nz * kick + moverVel.z * 0.35;
      p.vel.y = Math.min(4.2, 1.4 + moverSpeed * 0.16);
      p.angVel.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
      p.active = true;
      if (onHit && moverSpeed > 2.0) onHit(moverSpeed * 0.5);
    }

    if (p.active) {
      p.vel.y -= 14.5 * dt;
      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;

      p.mesh.rotation.x += p.angVel.x * dt;
      p.mesh.rotation.y += p.angVel.y * dt;
      p.mesh.rotation.z += p.angVel.z * dt;

      if (p.mesh.position.y <= p.baseY) {
        p.mesh.position.y = p.baseY;
        p.vel.y = Math.abs(p.vel.y) > 1.2 ? -p.vel.y * 0.32 : 0;
        p.vel.x *= Math.exp(-5.2 * dt);
        p.vel.z *= Math.exp(-5.2 * dt);
        p.angVel.multiplyScalar(Math.exp(-5.5 * dt));

        if (p.vel.lengthSq() < 0.02 && p.angVel.lengthSq() < 0.04) {
          p.active = false;
        }
      }
    }
  }
}
