import * as THREE from 'three';
import { createCarModel, createHumanModel, animateHuman } from '../core/models.js';
import { makeOBB } from '../physics/collision.js';
import { ROAD_HALF, FOOTPATH_Y } from './cityBuilder.js';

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

export class TrafficAndCrowd {
  constructor(scene, textures, dynamicColliders, onSubtitle) {
    this.scene = scene;
    this.textures = textures;
    this.dynamicColliders = dynamicColliders;
    this.onSubtitle = onSubtitle;

    this.cars = [];
    this.pedestrians = [];
    this.dialogueCooldown = 0;

    this._spawnTraffic();
    this._spawnPedestrians();
  }

  _spawnTraffic() {
    const lanes = [
      { axis: 'v', x: 3.4, dir: -1, min: -210, max: 210, variant: 'sedan' },
      { axis: 'v', x: -3.4, dir: 1, min: -210, max: 210, variant: 'suv' },
      { axis: 'v', x: 3.4, dir: -1, min: -210, max: 210, variant: 'police', startOffset: 110 },
      { axis: 'v', x: -100 + 3.4, dir: -1, min: -210, max: 210, variant: 'sedan' },
      { axis: 'v', x: -100 - 3.4, dir: 1, min: -210, max: 210, variant: 'hatchback' },
      { axis: 'v', x: 100 + 3.4, dir: -1, min: -210, max: 210, variant: 'ambulance' },
      { axis: 'v', x: 100 - 3.4, dir: 1, min: -210, max: 210, variant: 'sedan' },
      { axis: 'h', z: 90 + 3.4, dir: 1, min: -180, max: 180, variant: 'sedan' },
      { axis: 'h', z: 90 - 3.4, dir: -1, min: -180, max: 180, variant: 'suv' },
      { axis: 'h', z: -90 + 3.4, dir: 1, min: -180, max: 180, variant: 'sedan' },
      { axis: 'h', z: -90 - 3.4, dir: -1, min: -180, max: 180, variant: 'hatchback' },
      { axis: 'h', z: 3.4, dir: 1, min: -180, max: 180, variant: 'sedan' },
      { axis: 'h', z: -3.4, dir: -1, min: -180, max: 180, variant: 'suv' },
    ];

    lanes.forEach((lane, idx) => {
      const model = createCarModel(this.textures, lane.variant);
      const startPos = lane.min + ((idx * 57 + (lane.startOffset || 0)) % (lane.max - lane.min));
      let yaw = 0;
      if (lane.axis === 'v') {
        model.root.position.set(lane.x, 0, startPos);
        yaw = lane.dir === -1 ? 0 : Math.PI;
      } else {
        model.root.position.set(startPos, 0, lane.z);
        yaw = lane.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      }
      model.root.rotation.y = yaw;
      this.scene.add(model.root);

      // Tightly matched OBB collider to sculpted car dimensions (zero ghost wheels or clipping noses!)
      const obb = makeOBB(
        model.root.position.x,
        model.root.position.z,
        model.width * 0.52,
        model.length * 0.51,
        yaw,
        'traffic_car',
        true
      );
      this.dynamicColliders.push(obb);

      this.cars.push({
        model,
        lane,
        yaw,
        speed: 9.5 + (idx % 4) * 1.4,
        maxSpeed: 10.5 + (idx % 4) * 1.6,
        obb,
        braking: false,
      });
    });
  }

  _spawnPedestrians() {
    const routes = [
      { axis: 'v', fixed: -ROAD_HALF - 2.2, min: -165, max: 165 },
      { axis: 'v', fixed: ROAD_HALF + 2.2, min: -165, max: 165 },
      { axis: 'v', fixed: -100 + ROAD_HALF + 2.2, min: -155, max: 155 },
      { axis: 'v', fixed: 100 - ROAD_HALF - 2.2, min: -155, max: 155 },
      { axis: 'h', fixed: 90 - ROAD_HALF - 2.2, min: -145, max: 145 },
      { axis: 'h', fixed: -90 + ROAD_HALF + 2.2, min: -145, max: 145 },
    ];

    for (let i = 0; i < 20; i++) {
      const route = routes[i % routes.length];
      const human = createHumanModel(this.textures, {
        skinIdx: i % 5,
        clothIdx: i % 5,
        hairStyle: i % 4,
      });
      const t = route.min + ((i * 41) % (route.max - route.min));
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
        speed: 1.35 + (i % 3) * 0.22,
        state: 'walk',
        stateTimer: 0,
        fleeDirX: 0,
        fleeDirZ: 1,
      });
    }
  }

  alertGunshot(originPos, radius = 34) {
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

  update(dt, playerPos, scooterPos, scooterSpeed, parkedVehicles, elapsed, staticColliders) {
    if (this.dialogueCooldown > 0) this.dialogueCooldown -= dt;

    const flash = Math.floor(elapsed * 7) % 2 === 0;
    for (let i = 0; i < parkedVehicles.length; i++) {
      const pv = parkedVehicles[i];
      if (pv.lightBarRed) pv.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (pv.lightBarBlue) pv.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;
    }

    // 1. Update AI Traffic Cars with look-ahead braking (zero heap allocations)
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const pos = car.model.root.position;
      const fx = -Math.sin(car.yaw);
      const fz = -Math.cos(car.yaw);

      if (car.model.lightBarRed) car.model.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (car.model.lightBarBlue) car.model.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;

      let blocked = false;
      const rxP = playerPos.x - pos.x;
      const rzP = playerPos.z - pos.z;
      const aheadP = rxP * fx + rzP * fz;
      if (aheadP > 1.8 && aheadP < 12.0 && Math.abs(rxP * fz - rzP * fx) < 2.6) blocked = true;

      if (!blocked) {
        const rxS = scooterPos.x - pos.x;
        const rzS = scooterPos.z - pos.z;
        const aheadS = rxS * fx + rzS * fz;
        if (aheadS > 1.8 && aheadS < 12.5 && Math.abs(rxS * fz - rzS * fx) < 2.6) blocked = true;
      }

      if (!blocked) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const other = this.cars[j].model.root.position;
          const rxO = other.x - pos.x;
          const rzO = other.z - pos.z;
          const aheadO = rxO * fx + rzO * fz;
          if (aheadO > 1.8 && aheadO < 13.0 && Math.abs(rxO * fz - rzO * fx) < 2.6) {
            blocked = true;
            break;
          }
        }
      }

      car.braking = blocked;
      car.speed = blocked
        ? Math.max(0, car.speed - 18.0 * dt)
        : Math.min(car.maxSpeed, car.speed + 6.5 * dt);

      if (car.model.tailMat) car.model.tailMat.emissiveIntensity = blocked ? 2.8 : 1.1;

      pos.x += fx * car.speed * dt;
      pos.z += fz * car.speed * dt;

      if (car.lane.axis === 'v') {
        if (pos.z < car.lane.min) pos.z = car.lane.max;
        if (pos.z > car.lane.max) pos.z = car.lane.min;
      } else {
        if (pos.x < car.lane.min) pos.x = car.lane.max;
        if (pos.x > car.lane.max) pos.x = car.lane.min;
      }

      // Only spin wheels on visible cars within 95m
      const dCarSq = rxP * rxP + rzP * rzP;
      car.model.root.visible = dCarSq < 15625; // 125m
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

    // 2. Update Pedestrians with Distance LOD (hide > 95m, freeze limb anim > 45m)
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      const pos = ped.human.root.position;
      const dxP = pos.x - playerPos.x;
      const dzP = pos.z - playerPos.z;
      const distSq = dxP * dxP + dzP * dzP;

      ped.human.root.visible = distSq < 9025; // 95m
      if (!ped.human.root.visible && !ped.human.ragdoll) continue;

      if (ped.human.ragdoll) {
        animateHuman(ped.human, dt, 'ragdoll', staticColliders);
        continue;
      }

      const dxS = pos.x - scooterPos.x;
      const dzS = pos.z - scooterPos.z;
      const distScooterSq = dxS * dxS + dzS * dzS;
      const nearMiss = (distScooterSq < 16.0 && scooterSpeed > 4.5) || distSq < 3.6;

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
      } else {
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

      // Freeze limb animation beyond 45m (2025 m^2) to save mobile CPU
      if (distSq < 2025) {
        animateHuman(ped.human, dt, ped.state);
      }
    }
  }
}
