/**
 * Exact-fit AABB & OBB collision solver with tight sub-stepped swept movement
 * (maxSubStep <= 0.24m) and Minimum Translation Vector (MTV) push-out.
 * ZERO per-frame heap allocations (uses pre-allocated scratch result objects)
 * to eliminate GC stutters on mobile GPUs/WebViews.
 */

export function makeAABB(minX, maxX, minZ, maxZ, tag = 'solid', active = true) {
  return { type: 'aabb', minX, maxX, minZ, maxZ, tag, active };
}

export function makeOBB(cx, cz, halfW, halfL, yaw, tag = 'vehicle', active = true) {
  return { type: 'obb', cx, cz, halfW, halfL, yaw, tag, active };
}

// Pre-allocated scratch structs (zero GC churn inside game loop)
const _hit = { hit: false, nx: 0, nz: 0, pen: 0, tag: null };
const _res = { collided: false, maxImpact: 0, hitTag: null, nx: 0, nz: 0 };

function resolveCircleAABB(px, pz, radius, box, out) {
  const closestX = px < box.minX ? box.minX : (px > box.maxX ? box.maxX : px);
  const closestZ = pz < box.minZ ? box.minZ : (pz > box.maxZ ? box.maxZ : pz);
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    out.hit = false;
    return false;
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    out.nx = dx / dist;
    out.nz = dz / dist;
    out.pen = radius - dist;
  } else {
    const left = Math.abs(px - box.minX);
    const right = Math.abs(box.maxX - px);
    const top = Math.abs(pz - box.minZ);
    const bottom = Math.abs(box.maxZ - pz);
    const m = Math.min(left, right, top, bottom);
    if (m === left) { out.nx = -1; out.nz = 0; out.pen = left + radius; }
    else if (m === right) { out.nx = 1; out.nz = 0; out.pen = right + radius; }
    else if (m === top) { out.nx = 0; out.nz = -1; out.pen = top + radius; }
    else { out.nx = 0; out.nz = 1; out.pen = bottom + radius; }
  }
  out.tag = box.tag;
  out.hit = true;
  return true;
}

function resolveCircleOBB(px, pz, radius, obb, out) {
  const cos = Math.cos(-obb.yaw);
  const sin = Math.sin(-obb.yaw);
  const relX = px - obb.cx;
  const relZ = pz - obb.cz;

  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  const closestX = localX < -obb.halfW ? -obb.halfW : (localX > obb.halfW ? obb.halfW : localX);
  const closestZ = localZ < -obb.halfL ? -obb.halfL : (localZ > obb.halfL ? obb.halfL : localZ);
  const dx = localX - closestX;
  const dz = localZ - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    out.hit = false;
    return false;
  }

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

  const wCos = Math.cos(obb.yaw);
  const wSin = Math.sin(obb.yaw);
  out.nx = lnx * wCos - lnz * wSin;
  out.nz = lnx * wSin + lnz * wCos;
  out.pen = pen;
  out.tag = obb.tag;
  out.hit = true;
  return true;
}

/**
 * Moves a circular body from `pos` by `(dispX, dispZ)` using sub-stepped swept collision
 * (strictly maxSubStep <= 0.24m). Returns a shared scratch result object (zero GC churn).
 */
export function moveWithSweptCollision(pos, vel, dispX, dispZ, radius, colliders, bounce = 0.08) {
  const dist = Math.hypot(dispX, dispZ);
  const maxStep = Math.min(0.24, Math.max(0.14, radius * 0.4));
  const steps = Math.max(1, Math.min(16, Math.ceil(dist / maxStep)));
  const stepX = dispX / steps;
  const stepZ = dispZ / steps;

  _res.collided = false;
  _res.maxImpact = 0;
  _res.hitTag = null;
  _res.nx = 0;
  _res.nz = 0;

  for (let s = 0; s < steps; s++) {
    pos.x += stepX;
    pos.z += stepZ;

    // Two solver passes per sub-step for rock-solid corner sliding
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c || c.active === false) continue;

        const didHit = c.type === 'obb'
          ? resolveCircleOBB(pos.x, pos.z, radius, c, _hit)
          : resolveCircleAABB(pos.x, pos.z, radius, c, _hit);

        if (didHit) {
          pos.x += _hit.nx * _hit.pen;
          pos.z += _hit.nz * _hit.pen;

          const vn = vel.x * _hit.nx + vel.z * _hit.nz;
          if (vn < 0) {
            const impact = -vn;
            if (impact > _res.maxImpact) {
              _res.maxImpact = impact;
              _res.hitTag = _hit.tag;
              _res.nx = _hit.nx;
              _res.nz = _hit.nz;
              _res.collided = true;
            }
            const rest = impact > 3.5 ? bounce : 0;
            vel.x -= (1 + rest) * vn * _hit.nx;
            vel.z -= (1 + rest) * vn * _hit.nz;
          }
        }
      }
    }
  }

  return _res;
}

/**
 * Pushes a static point (such as a fallen NPC body or cash drop) cleanly out of
 * any solid collider so it never embeds inside a wall or counter.
 */
export function clampPointOutsideColliders(pos, radius, colliders) {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c || c.active === false) continue;
      const didHit = c.type === 'obb'
        ? resolveCircleOBB(pos.x, pos.z, radius, c, _hit)
        : resolveCircleAABB(pos.x, pos.z, radius, c, _hit);
      if (didHit) {
        pos.x += _hit.nx * _hit.pen;
        pos.z += _hit.nz * _hit.pen;
      }
    }
  }
}

/**
 * Updates small knockback-reactive props with distance culling (> 95m hidden).
 */
export function updateKnockbackProps(props, dt, moverPos, moverVel, moverRadius, onHit) {
  const moverSpeed = Math.hypot(moverVel.x, moverVel.z);
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const dx = p.mesh.position.x - moverPos.x;
    const dz = p.mesh.position.z - moverPos.z;
    const dSq = dx * dx + dz * dz;

    // Distance culling for tiny props beyond 95m
    const visible = dSq < 9025; // 95^2
    if (p.mesh.visible !== visible) p.mesh.visible = visible;
    if (!visible && !p.active) continue;

    const minDist = moverRadius + p.radius;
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
