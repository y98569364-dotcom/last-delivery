import * as THREE from 'three';
import { createCarModel, createHumanModel, animateHuman } from '../core/models.js';
import { makeOBB } from '../physics/collision.js';
import { V_ROADS, H_ROADS, ROAD_HALF, FOOTPATH_Y } from './cityBuilder.js';

const DODGE_LINES = [
  "Watch where you're going!",
  'Are you crazy?!',
  'Easy there, delivery boy!',
  'Move it!',
  'Hey! Sidewalk is for walking!',
];

const FLEE_LINES = [
  'He has a gun! Run!',
  'Somebody call the police!',
  'Get away from me!',
  'Help! Shots fired!',
];

const LANE_OFF = 3.4;
const STOP_OFFSET = ROAD_HALF + 2.2; // Stop line 9.2m before intersection center

// Direction constants: 0=North(-Z), 1=East(+X), 2=South(+Z), 3=West(-X)
const DIR_VEC = [
  { dx: 0, dz: -1, yaw: 0 },
  { dx: 1, dz: 0, yaw: -Math.PI / 2 },
  { dx: 0, dz: 1, yaw: Math.PI },
  { dx: -1, dz: 0, yaw: Math.PI / 2 },
];

function lanePoint(ix, iz, dir, distFromCenter) {
  // Right-hand driving: offset right of travel direction by LANE_OFF
  // dir 0 (-Z): right is +X; dir 1 (+X): right is +Z; dir 2 (+Z): right is -X; dir 3 (-X): right is -Z
  const dv = DIR_VEC[dir];
  const rx = -dv.dz;
  const rz = dv.dx;
  return {
    x: ix + dv.dx * distFromCenter + rx * LANE_OFF,
    z: iz + dv.dz * distFromCenter + rz * LANE_OFF,
  };
}

function getValidNextDirs(ix, iz, curDir) {
  const opts = [];
  const xIdx = V_ROADS.indexOf(ix);
  const zIdx = H_ROADS.indexOf(iz);
  const opposite = (curDir + 2) % 4;
  for (let d = 0; d < 4; d++) {
    if (d === opposite) continue; // Avoid sudden U-turns in middle of intersections unless dead end
    if (d === 0 && zIdx > 0) opts.push(d);
    if (d === 2 && zIdx < H_ROADS.length - 1) opts.push(d);
    if (d === 1 && xIdx < V_ROADS.length - 1) opts.push(d);
    if (d === 3 && xIdx > 0) opts.push(d);
  }
  if (opts.length === 0) opts.push(opposite);
  return opts;
}

/**
 * V3 Human-Like Turning Traffic AI, Working 3-Color Traffic Lights,
 * Strict Off-Screen Spawning (90m-145m ring outside camera frustum),
 * and Bustling 42-NPC Pedestrian Crowd!
 */
export class TrafficAndCrowd {
  constructor(scene, textures, dynamicColliders, onSubtitle, audio = null, trafficLightMats = null) {
    this.scene = scene;
    this.textures = textures;
    this.dynamicColliders = dynamicColliders;
    this.onSubtitle = onSubtitle;
    this.audio = audio;
    this.trafficLightMats = trafficLightMats;

    this.cars = [];
    this.pedestrians = [];
    this.dialogueCooldown = 0;

    // 3-Color Traffic Light Cycle (NS Green 12s -> Yellow 2.5s -> All-Red 1s -> EW Green 12s -> Yellow 2.5s -> All-Red 1s)
    this.signalClock = 0;
    this.nsState = 'green';
    this.ewState = 'red';

    this._spawnTraffic();
    this._spawnPedestrians();
  }

  _updateTrafficLights(dt) {
    this.signalClock = (this.signalClock + dt) % 31.0;
    const t = this.signalClock;
    if (t < 12.0) {
      this.nsState = 'green';
      this.ewState = 'red';
    } else if (t < 14.5) {
      this.nsState = 'yellow';
      this.ewState = 'red';
    } else if (t < 15.5) {
      this.nsState = 'red';
      this.ewState = 'red';
    } else if (t < 27.5) {
      this.nsState = 'red';
      this.ewState = 'green';
    } else if (t < 30.0) {
      this.nsState = 'red';
      this.ewState = 'yellow';
    } else {
      this.nsState = 'red';
      this.ewState = 'red';
    }

    const m = this.trafficLightMats;
    if (m) {
      m.nsRed.emissiveIntensity = this.nsState === 'red' ? 2.6 : 0.08;
      m.nsYellow.emissiveIntensity = this.nsState === 'yellow' ? 2.6 : 0.08;
      m.nsGreen.emissiveIntensity = this.nsState === 'green' ? 2.6 : 0.08;
      m.ewRed.emissiveIntensity = this.ewState === 'red' ? 2.6 : 0.08;
      m.ewYellow.emissiveIntensity = this.ewState === 'yellow' ? 2.6 : 0.08;
      m.ewGreen.emissiveIntensity = this.ewState === 'green' ? 2.6 : 0.08;
    }
  }

  /**
   * STRICT OFF-SCREEN SPAWN GUARD:
   * Returns true ONLY if (x, z) is at least minDist (90m) from player AND outside the camera's forward cone!
   */
  _isSafeOffscreenSpawn(x, z, playerPos, camForwardX, camForwardZ, minDist = 90, maxDist = 148) {
    const dx = x - playerPos.x;
    const dz = z - playerPos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist || dSq > maxDist * maxDist) return false;
    const dist = Math.sqrt(dSq);
    const dot = (dx * camForwardX + dz * camForwardZ) / dist;
    // Reject anything inside the forward ~130-degree camera frustum cone
    return dot < 0.15;
  }

  _spawnTraffic() {
    const variants = [
      'sedan', 'suv', 'hatchback', 'taxi', 'van', 'police', 'sedan', 'suv',
      'taxi', 'hatchback', 'ambulance', 'sedan', 'van', 'suv', 'taxi', 'sedan',
      'hatchback', 'police', 'sedan', 'suv', 'van', 'taxi',
    ];

    // Build initial road segments across the 3x5 grid
    const segments = [];
    for (let xi = 0; xi < V_ROADS.length; xi++) {
      for (let zi = 0; zi < H_ROADS.length - 1; zi++) {
        segments.push({ ix: V_ROADS[xi], iz: H_ROADS[zi], dir: 2, nextIx: V_ROADS[xi], nextIz: H_ROADS[zi + 1] });
        segments.push({ ix: V_ROADS[xi], iz: H_ROADS[zi + 1], dir: 0, nextIx: V_ROADS[xi], nextIz: H_ROADS[zi] });
      }
    }
    for (let zi = 0; zi < H_ROADS.length; zi++) {
      for (let xi = 0; xi < V_ROADS.length - 1; xi++) {
        segments.push({ ix: V_ROADS[xi], iz: H_ROADS[zi], dir: 1, nextIx: V_ROADS[xi + 1], nextIz: H_ROADS[zi] });
        segments.push({ ix: V_ROADS[xi + 1], iz: H_ROADS[zi], dir: 3, nextIx: V_ROADS[xi], nextIz: H_ROADS[zi] });
      }
    }

    for (let i = 0; i < variants.length; i++) {
      const seg = segments[(i * 3) % segments.length];
      const model = createCarModel(this.textures, variants[i]);
      const distAlong = 22 + ((i * 23) % 44);
      const pt = lanePoint(seg.ix, seg.iz, seg.dir, distAlong);
      const yaw = DIR_VEC[seg.dir].yaw;
      model.root.position.set(pt.x, 0, pt.z);
      model.root.rotation.y = yaw;
      this.scene.add(model.root);

      const obb = makeOBB(pt.x, pt.z, model.width * 0.52, model.length * 0.51, yaw, 'traffic_car', true);
      this.dynamicColliders.push(obb);

      this.cars.push({
        model,
        mode: 'straight', // 'straight' | 'turning'
        fromIx: seg.ix,
        fromIz: seg.iz,
        toIx: seg.nextIx,
        toIz: seg.nextIz,
        dir: seg.dir,
        plannedNextDir: seg.dir,
        turnIntent: 0, // -1 left, 0 straight, +1 right
        turnT: 0,
        turnDuration: 1.6,
        p0x: 0, p0z: 0, p1x: 0, p1z: 0, p2x: 0, p2z: 0,
        yaw,
        steerVisual: 0,
        bodyRoll: 0,
        speed: 9.8 + (i % 4) * 1.35,
        maxSpeed: 10.8 + (i % 4) * 1.5,
        obb,
        braking: false,
        honkTimer: 0,
        whooshPlayed: false,
      });
      this._planNextTurn(this.cars[this.cars.length - 1]);
    }
  }

  _planNextTurn(car) {
    const opts = getValidNextDirs(car.toIx, car.toIz, car.dir);
    // Favor going straight 50%, turning left/right 50% for lively realistic city intersections
    const straightAvail = opts.includes(car.dir);
    if (straightAvail && Math.random() < 0.48) {
      car.plannedNextDir = car.dir;
    } else {
      car.plannedNextDir = opts[Math.floor(Math.random() * opts.length)];
    }
    const diff = (car.plannedNextDir - car.dir + 4) % 4;
    car.turnIntent = diff === 1 ? 1 : diff === 3 ? -1 : 0;
  }

  _beginIntersectionTurn(car) {
    const nextDir = car.plannedNextDir;
    const p0 = lanePoint(car.toIx, car.toIz, car.dir, -STOP_OFFSET);
    const p2 = lanePoint(car.toIx, car.toIz, nextDir, STOP_OFFSET);

    // Control point P1 is the smooth intersection of the incoming and outgoing lane lines
    let p1x = car.toIx;
    let p1z = car.toIz;
    if (car.dir === 0 || car.dir === 2) {
      p1x = p0.x;
      p1z = p2.z;
    } else {
      p1x = p2.x;
      p1z = p0.z;
    }
    if (nextDir === car.dir) {
      p1x = (p0.x + p2.x) * 0.5;
      p1z = (p0.z + p2.z) * 0.5;
    }

    car.p0x = p0.x; car.p0z = p0.z;
    car.p1x = p1x;  car.p1z = p1z;
    car.p2x = p2.x; car.p2z = p2.z;
    car.turnT = 0;
    const approxArc = Math.hypot(p1x - p0.x, p1z - p0.z) + Math.hypot(p2.x - p1x, p2.z - p1z);
    car.turnLen = Math.max(8.0, approxArc * 0.88);
    car.mode = 'turning';
  }

  _finishIntersectionTurn(car) {
    car.fromIx = car.toIx;
    car.fromIz = car.toIz;
    car.dir = car.plannedNextDir;
    const xIdx = V_ROADS.indexOf(car.fromIx);
    const zIdx = H_ROADS.indexOf(car.fromIz);
    if (car.dir === 0) car.toIz = H_ROADS[Math.max(0, zIdx - 1)];
    if (car.dir === 2) car.toIz = H_ROADS[Math.min(H_ROADS.length - 1, zIdx + 1)];
    if (car.dir === 1) car.toIx = V_ROADS[Math.min(V_ROADS.length - 1, xIdx + 1)];
    if (car.dir === 3) car.toIx = V_ROADS[Math.max(0, xIdx - 1)];
    car.mode = 'straight';
    car.yaw = DIR_VEC[car.dir].yaw;
    this._planNextTurn(car);
  }

  _tryRecycleCarOffscreen(car, playerPos, camFwdX, camFwdZ) {
    // Only recycle cars that are very far away (> 165m) into a safe off-screen ring (95m-145m behind camera)
    const xi = Math.floor(Math.random() * V_ROADS.length);
    const zi = Math.floor(Math.random() * H_ROADS.length);
    const ix = V_ROADS[xi];
    const iz = H_ROADS[zi];
    const dirs = getValidNextDirs(ix, iz, 0);
    const dir = dirs[Math.floor(Math.random() * dirs.length)];
    const pt = lanePoint(ix, iz, dir, 26);

    if (!this._isSafeOffscreenSpawn(pt.x, pt.z, playerPos, camFwdX, camFwdZ, 92, 146)) return;

    car.fromIx = ix;
    car.fromIz = iz;
    car.dir = dir;
    car.toIx = ix;
    car.toIz = iz;
    if (dir === 0) car.toIz = H_ROADS[Math.max(0, zi - 1)];
    if (dir === 2) car.toIz = H_ROADS[Math.min(H_ROADS.length - 1, zi + 1)];
    if (dir === 1) car.toIx = V_ROADS[Math.min(V_ROADS.length - 1, xi + 1)];
    if (dir === 3) car.toIx = V_ROADS[Math.max(0, xi - 1)];
    car.mode = 'straight';
    car.yaw = DIR_VEC[dir].yaw;
    car.model.root.position.set(pt.x, 0, pt.z);
    car.model.root.rotation.y = car.yaw;
    car.speed = car.maxSpeed * 0.7;
    this._planNextTurn(car);
  }

  _spawnPedestrians() {
    const routes = [
      { axis: 'v', fixed: -ROAD_HALF - 2.3, min: -165, max: 165 },
      { axis: 'v', fixed: ROAD_HALF + 2.3, min: -165, max: 165 },
      { axis: 'v', fixed: -100 + ROAD_HALF + 2.3, min: -155, max: 155 },
      { axis: 'v', fixed: -100 - ROAD_HALF - 2.3, min: -155, max: 155 },
      { axis: 'v', fixed: 100 - ROAD_HALF - 2.3, min: -155, max: 155 },
      { axis: 'v', fixed: 100 + ROAD_HALF + 2.3, min: -155, max: 155 },
      { axis: 'h', fixed: 90 - ROAD_HALF - 2.3, min: -145, max: 145 },
      { axis: 'h', fixed: 90 + ROAD_HALF + 2.3, min: -145, max: 145 },
      { axis: 'h', fixed: -90 + ROAD_HALF + 2.3, min: -145, max: 145 },
      { axis: 'h', fixed: -90 - ROAD_HALF - 2.3, min: -145, max: 145 },
      { axis: 'h', fixed: -ROAD_HALF - 2.3, min: -145, max: 145 },
      { axis: 'h', fixed: ROAD_HALF + 2.3, min: -145, max: 145 },
    ];

    // 42 pooled bustling pedestrians across sidewalks, pizza shop exterior & fuel station
    for (let i = 0; i < 42; i++) {
      const route = routes[i % routes.length];
      const human = createHumanModel(this.textures, {
        skinIdx: i % 5,
        clothIdx: i % 5,
        hairStyle: i % 4,
        hasBackpack: i % 3 === 0,
      });
      const t = route.min + ((i * 29) % (route.max - route.min));
      const dir = i % 2 === 0 ? 1 : -1;
      if (route.axis === 'v') {
        human.root.position.set(route.fixed, FOOTPATH_Y, t);
        human.root.rotation.y = dir > 0 ? 0 : Math.PI;
      } else {
        human.root.position.set(t, FOOTPATH_Y, route.fixed);
        human.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      this.scene.add(human.root);

      this.pedestrians.push({
        human,
        route,
        dir,
        speed: 1.28 + (i % 4) * 0.20,
        state: 'walk',
        stateTimer: 0,
        fleeDirX: 0,
        fleeDirZ: 1,
      });
    }
  }

  alertGunshot(originPos, radius = 36) {
    let panicked = false;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      if (ped.human.ragdoll) continue;
      const dx = ped.human.root.position.x - originPos.x;
      const dz = ped.human.root.position.z - originPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0.01) {
        ped.state = 'flee';
        ped.stateTimer = 7.0;
        ped.fleeDirX = dx / dist;
        ped.fleeDirZ = dz / dist;
        panicked = true;
      }
    }
    if (panicked && this.onSubtitle) {
      const line = FLEE_LINES[Math.floor(Math.random() * FLEE_LINES.length)];
      this.onSubtitle('Bystander', line, 'panic');
    }
  }

  update(dt, playerPos, scooterPos, scooterSpeed, parkedVehicles, elapsed, staticColliders, cameraYaw = 0) {
    if (this.dialogueCooldown > 0) this.dialogueCooldown -= dt;
    this._updateTrafficLights(dt);

    const camFwdX = -Math.sin(cameraYaw);
    const camFwdZ = -Math.cos(cameraYaw);
    const flash = Math.floor(elapsed * 7) % 2 === 0;
    const blinkOn = Math.floor(elapsed * 3.2) % 2 === 0;

    for (let i = 0; i < parkedVehicles.length; i++) {
      const pv = parkedVehicles[i];
      if (pv.lightBarRed) pv.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (pv.lightBarBlue) pv.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;
    }

    // 1. Update Turning AI Traffic Cars with Traffic Lights, Front-Wheel Steering, Body Roll & Turn Signals
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const pos = car.model.root.position;
      if (car.honkTimer > 0) car.honkTimer -= dt;

      if (car.model.lightBarRed) car.model.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (car.model.lightBarBlue) car.model.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;

      const fx = -Math.sin(car.yaw);
      const fz = -Math.cos(car.yaw);

      // Check distance to player & scooter for look-ahead braking & Doppler whoosh
      const rxP = playerPos.x - pos.x;
      const rzP = playerPos.z - pos.z;
      const dCarSq = rxP * rxP + rzP * rzP;

      // Off-screen recycling if car wandered far (> 168m)
      if (dCarSq > 28224) {
        this._tryRecycleCarOffscreen(car, playerPos, camFwdX, camFwdZ);
      }

      // Trigger Doppler traffic whoosh when passing close at speed
      if (dCarSq < 64 && car.speed > 7.5 && !car.whooshPlayed) {
        car.whooshPlayed = true;
        if (this.audio) this.audio.playTrafficWhoosh(Math.sqrt(dCarSq), car.speed + scooterSpeed);
      } else if (dCarSq > 196) {
        car.whooshPlayed = false;
      }

      let blocked = false;
      let blockedByPlayer = false;

      const aheadP = rxP * fx + rzP * fz;
      if (aheadP > 1.8 && aheadP < 12.5 && Math.abs(rxP * fz - rzP * fx) < 2.6) {
        blocked = true;
        blockedByPlayer = true;
      }

      if (!blocked) {
        const rxS = scooterPos.x - pos.x;
        const rzS = scooterPos.z - pos.z;
        const aheadS = rxS * fx + rzS * fz;
        if (aheadS > 1.8 && aheadS < 13.0 && Math.abs(rxS * fz - rzS * fx) < 2.6) {
          blocked = true;
          blockedByPlayer = true;
        }
      }

      // Safe following distance behind other AI cars
      if (!blocked) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const other = this.cars[j].model.root.position;
          const rxO = other.x - pos.x;
          const rzO = other.z - pos.z;
          const aheadO = rxO * fx + rzO * fz;
          if (aheadO > 1.8 && aheadO < 13.2 && Math.abs(rxO * fz - rzO * fx) < 2.6) {
            blocked = true;
            break;
          }
        }
      }

      // Check 3-color traffic light when approaching stop line on straight segment
      let distToStop = 999;
      if (car.mode === 'straight') {
        const dv = DIR_VEC[car.dir];
        distToStop = (car.toIx - pos.x) * dv.dx + (car.toIz - pos.z) * dv.dz - STOP_OFFSET;
        const isMajor = car.toIz === -90 || car.toIz === 0 || car.toIz === 90;
        if (isMajor && distToStop > 0.2 && distToStop < 11.5) {
          const sig = (car.dir === 0 || car.dir === 2) ? this.nsState : this.ewState;
          if (sig === 'red' || (sig === 'yellow' && distToStop > 3.5)) {
            blocked = true;
          }
        }
      }

      // Honk politely if blocked by player
      if (blockedByPlayer && car.speed < 2.0 && car.honkTimer <= 0 && dCarSq < 1600) {
        car.honkTimer = 4.5 + Math.random() * 2.5;
        if (this.audio) this.audio.playCarHorn(Math.sqrt(dCarSq));
      }

      // Slow down slightly while turning curves
      const targetMax = car.mode === 'turning' && car.turnIntent !== 0 ? Math.min(car.maxSpeed, 7.6) : car.maxSpeed;
      car.braking = blocked;
      car.speed = blocked
        ? Math.max(0, car.speed - 17.5 * dt)
        : car.speed < targetMax
          ? Math.min(targetMax, car.speed + 6.2 * dt)
          : Math.max(targetMax, car.speed - 8.0 * dt);

      if (car.model.tailMat) car.model.tailMat.emissiveIntensity = blocked ? 2.8 : 1.15;

      // Turn-signal blinkers (16m before intersection & during turn)
      const signaling = (car.mode === 'turning' || distToStop < 16.0) && car.turnIntent !== 0;
      if (car.model.leftBlinkMat) {
        car.model.leftBlinkMat.emissiveIntensity = signaling && car.turnIntent < 0 && blinkOn ? 2.8 : 0.05;
      }
      if (car.model.rightBlinkMat) {
        car.model.rightBlinkMat.emissiveIntensity = signaling && car.turnIntent > 0 && blinkOn ? 2.8 : 0.05;
      }

      // Advance position along straight lane OR smooth quadratic Bezier intersection arc
      let targetSteer = 0;
      if (car.mode === 'straight') {
        const dv = DIR_VEC[car.dir];
        pos.x += dv.dx * car.speed * dt;
        pos.z += dv.dz * car.speed * dt;
        car.yaw = dv.yaw;
        const rem = (car.toIx - pos.x) * dv.dx + (car.toIz - pos.z) * dv.dz - STOP_OFFSET;
        if (rem <= 0.15) {
          this._beginIntersectionTurn(car);
        }
      } else {
        car.turnT += (car.speed * dt) / car.turnLen;
        if (car.turnT >= 1.0) {
          pos.x = car.p2x;
          pos.z = car.p2z;
          this._finishIntersectionTurn(car);
        } else {
          const t = car.turnT;
          const u = 1.0 - t;
          // Quadratic Bezier position
          pos.x = u * u * car.p0x + 2 * u * t * car.p1x + t * t * car.p2x;
          pos.z = u * u * car.p0z + 2 * u * t * car.p1z + t * t * car.p2z;
          // Quadratic Bezier tangent for smooth continuous rotation
          const tx = 2 * u * (car.p1x - car.p0x) + 2 * t * (car.p2x - car.p1x);
          const tz = 2 * u * (car.p1z - car.p0z) + 2 * t * (car.p2z - car.p1z);
          if (tx * tx + tz * tz > 0.0001) {
            car.yaw = Math.atan2(-tx, -tz);
          }
          targetSteer = -car.turnIntent * 0.42;
        }
      }

      // Smooth front wheel steering & subtle chassis body roll in turns
      car.steerVisual = THREE.MathUtils.lerp(car.steerVisual, targetSteer, Math.min(1, dt * 8.0));
      const targetRoll = -car.steerVisual * Math.min(1, car.speed / 10.0) * 0.11;
      car.bodyRoll = THREE.MathUtils.lerp(car.bodyRoll, targetRoll, Math.min(1, dt * 7.0));

      car.model.root.rotation.y = car.yaw;
      if (car.model.chassisGroup) car.model.chassisGroup.rotation.z = car.bodyRoll;
      if (car.model.frontWheelPivots) {
        car.model.frontWheelPivots[0].rotation.y = car.steerVisual;
        car.model.frontWheelPivots[1].rotation.y = car.steerVisual;
      }

      // Distance culling (> 130m) & wheel spin (< 95m)
      car.model.root.visible = dCarSq < 16900;
      if (dCarSq < 9025) {
        const wheelRot = (car.speed * dt) / 0.34;
        for (let w = 0; w < car.model.wheels.length; w++) {
          car.model.wheels[w].rotation.x -= wheelRot;
        }
      }

      car.obb.cx = pos.x;
      car.obb.cz = pos.z;
      car.obb.yaw = car.yaw;
    }

    // 2. Update 42 Bustling Pedestrians (Crosswalk Signal Awareness + Distance LOD)
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      const pos = ped.human.root.position;
      const dxP = pos.x - playerPos.x;
      const dzP = pos.z - playerPos.z;
      const distSq = dxP * dxP + dzP * dzP;

      ped.human.root.visible = distSq < 11025; // 105m
      if (!ped.human.root.visible && !ped.human.ragdoll) continue;

      if (ped.human.ragdoll) {
        animateHuman(ped.human, dt, 'ragdoll', staticColliders);
        continue;
      }

      const dxS = pos.x - scooterPos.x;
      const dzS = pos.z - scooterPos.z;
      const distScooterSq = dxS * dxS + dzS * dzS;
      const nearMiss = (distScooterSq < 16.0 && scooterSpeed > 4.2) || distSq < 3.4;

      if (nearMiss && ped.state !== 'flee' && ped.state !== 'dodge') {
        ped.state = 'dodge';
        ped.stateTimer = 1.6;
        const ax = distScooterSq < distSq ? dxS : dxP;
        const az = distScooterSq < distSq ? dzS : dzP;
        const alen = Math.hypot(ax, az) || 1;
        ped.fleeDirX = ax / alen;
        ped.fleeDirZ = az / alen;
        ped.human.root.rotation.y = Math.atan2(-ped.fleeDirX, -ped.fleeDirZ);

        if (this.dialogueCooldown <= 0 && this.onSubtitle) {
          this.dialogueCooldown = 3.8;
          this.onSubtitle('Pedestrian', DODGE_LINES[Math.floor(Math.random() * DODGE_LINES.length)], 'angry');
        }
      }

      let waitingAtCrosswalk = false;
      if (ped.state === 'walk') {
        // Wait cleanly at zebra crossing if perpendicular traffic has green light
        if (ped.route.axis === 'v') {
          for (let h = 0; h < H_ROADS.length; h++) {
            const distEdge = (H_ROADS[h] - pos.z) * ped.dir - (ROAD_HALF + 0.8);
            if (distEdge > 0 && distEdge < 1.6 && this.ewState === 'green') {
              waitingAtCrosswalk = true;
              break;
            }
          }
        } else {
          for (let v = 0; v < V_ROADS.length; v++) {
            const distEdge = (V_ROADS[v] - pos.x) * ped.dir - (ROAD_HALF + 0.8);
            if (distEdge > 0 && distEdge < 1.6 && this.nsState === 'green') {
              waitingAtCrosswalk = true;
              break;
            }
          }
        }
      }

      if (ped.state === 'flee') {
        ped.stateTimer -= dt;
        pos.x += ped.fleeDirX * 4.8 * dt;
        pos.z += ped.fleeDirZ * 4.8 * dt;
        ped.human.root.rotation.y = Math.atan2(ped.fleeDirX, ped.fleeDirZ);
        if (ped.stateTimer <= 0) ped.state = 'walk';
      } else if (ped.state === 'dodge') {
        ped.stateTimer -= dt;
        pos.x += ped.fleeDirX * 1.4 * dt;
        pos.z += ped.fleeDirZ * 1.4 * dt;
        if (ped.stateTimer <= 0) ped.state = 'walk';
      } else if (!waitingAtCrosswalk) {
        if (ped.route.axis === 'v') {
          pos.z += ped.dir * ped.speed * dt;
          if (pos.z > ped.route.max) { pos.z = ped.route.max; ped.dir = -1; }
          if (pos.z < ped.route.min) { pos.z = ped.route.min; ped.dir = 1; }
          ped.human.root.rotation.y = ped.dir > 0 ? 0 : Math.PI;
        } else {
          pos.x += ped.dir * ped.speed * dt;
          if (pos.x > ped.route.max) { pos.x = ped.route.max; ped.dir = -1; }
          if (pos.x < ped.route.min) { pos.x = ped.route.min; ped.dir = 1; }
          ped.human.root.rotation.y = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      }

      // Freeze limb animation beyond 48m to keep mobile CPU super smooth
      if (distSq < 2304) {
        animateHuman(ped.human, dt, waitingAtCrosswalk ? 'idle' : ped.state);
      }
    }
  }
}
