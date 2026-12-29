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
      // Vertical lanes (right-hand drive offset +-3.4m)
      { axis: 'v', x: 3.4, dir: -1, min: -210, max: 210, variant: 'sedan' },
      { axis: 'v', x: -3.4, dir: 1, min: -210, max: 210, variant: 'suv' },
      { axis: 'v', x: 3.4, dir: -1, min: -210, max: 210, variant: 'police', startOffset: 110 },
      { axis: 'v', x: -100 + 3.4, dir: -1, min: -210, max: 210, variant: 'sedan' },
      { axis: 'v', x: -100 - 3.4, dir: 1, min: -210, max: 210, variant: 'hatchback' },
      { axis: 'v', x: 100 + 3.4, dir: -1, min: -210, max: 210, variant: 'ambulance' },
      { axis: 'v', x: 100 - 3.4, dir: 1, min: -210, max: 210, variant: 'sedan' },
      // Horizontal lanes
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
        yaw = lane.dir === -1 ? 0 : Math.PI; // -Z is forward in model space
      } else {
        model.root.position.set(startPos, 0, lane.z);
        yaw = lane.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      }
      model.root.rotation.y = yaw;
      this.scene.add(model.root);

      const obb = makeOBB(
        model.root.position.x,
        model.root.position.z,
        model.width * 0.5,
        model.length * 0.5,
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
    // 22 pooled pedestrians patrolling sidewalks across Old Town & Northview City
    const routes = [
      { axis: 'v', fixed: -ROAD_HALF - 2.2, min: -165, max: 165 },
      { axis: 'v', fixed: ROAD_HALF + 2.2, min: -165, max: 165 },
      { axis: 'v', fixed: -100 + ROAD_HALF + 2.2, min: -155, max: 155 },
      { axis: 'v', fixed: 100 - ROAD_HALF - 2.2, min: -155, max: 155 },
      { axis: 'h', fixed: 90 - ROAD_HALF - 2.2, min: -145, max: 145 },
      { axis: 'h', fixed: -90 + ROAD_HALF + 2.2, min: -145, max: 145 },
    ];

    for (let i = 0; i < 22; i++) {
      const route = routes[i % routes.length];
      const human = createHumanModel(this.textures);
      const t = route.min + ((i * 39) % (route.max - route.min));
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
        fleeDir: new THREE.Vector3(),
      });
    }
  }

  alertGunshot(originPos, radius = 34) {
    let panicked = false;
    for (const ped of this.pedestrians) {
      if (ped.human.ragdoll) continue;
      const dx = ped.human.root.position.x - originPos.x;
      const dz = ped.human.root.position.z - originPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        ped.state = 'flee';
        ped.stateTimer = 7.0;
        ped.fleeDir.set(dx, 0, dz).normalize();
        panicked = true;
      }
    }
    if (panicked && this.onSubtitle) {
      const line = FLEE_LINES[Math.floor(Math.random() * FLEE_LINES.length)];
      this.onSubtitle('Bystander', line, 'panic');
    }
  }

  update(dt, playerPos, scooterPos, scooterSpeed, parkedVehicles, elapsed) {
    if (this.dialogueCooldown > 0) this.dialogueCooldown -= dt;

    // Animate flashing emergency beacons on parked Police & Ambulance
    const flash = Math.floor(elapsed * 7) % 2 === 0;
    for (const pv of parkedVehicles) {
      if (pv.lightBarRed) pv.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (pv.lightBarBlue) pv.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;
    }

    // 1. Update AI Traffic Cars with look-ahead braking
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const pos = car.model.root.position;
      const fx = -Math.sin(car.yaw);
      const fz = -Math.cos(car.yaw);

      // Emergency lightbars
      if (car.model.lightBarRed) car.model.lightBarRed.material.emissiveIntensity = flash ? 2.6 : 0.2;
      if (car.model.lightBarBlue) car.model.lightBarBlue.material.emissiveIntensity = flash ? 0.2 : 2.6;

      // Look-ahead check against player, scooter, and other traffic cars
      let blocked = false;
      const checkObstacle = (ox, oz, checkDist = 11.5) => {
        const rx = ox - pos.x;
        const rz = oz - pos.z;
        const ahead = rx * fx + rz * fz;
        const lateral = Math.abs(rx * fz - rz * fx);
        return ahead > 1.8 && ahead < checkDist && lateral < 2.6;
      };

      if (checkObstacle(playerPos.x, playerPos.z, 12.0)) blocked = true;
      if (checkObstacle(scooterPos.x, scooterPos.z, 12.5)) blocked = true;

      if (!blocked) {
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const other = this.cars[j].model.root.position;
          if (checkObstacle(other.x, other.z, 13.0)) {
            blocked = true;
            break;
          }
        }
      }

      car.braking = blocked;
      if (blocked) {
        car.speed = Math.max(0, car.speed - 18.0 * dt);
      } else {
        car.speed = Math.min(car.maxSpeed, car.speed + 6.5 * dt);
      }

      if (car.model.tailMat) {
        car.model.tailMat.emissiveIntensity = blocked ? 2.6 : 0.9;
      }

      pos.x += fx * car.speed * dt;
      pos.z += fz * car.speed * dt;

      // Wrap around city perimeter cleanly
      if (car.lane.axis === 'v') {
        if (pos.z < car.lane.min) pos.z = car.lane.max;
        if (pos.z > car.lane.max) pos.z = car.lane.min;
      } else {
        if (pos.x < car.lane.min) pos.x = car.lane.max;
        if (pos.x > car.lane.max) pos.x = car.lane.min;
      }

      // Spin wheels
      const wheelRot = (car.speed * dt) / 0.35;
      for (const w of car.model.wheels) w.rotation.x -= wheelRot;

      // Sync OBB collider
      car.obb.cx = pos.x;
      car.obb.cz = pos.z;
      car.obb.yaw = car.yaw;
    }

    // 2. Update Interactive Pedestrians (with distance LOD culling for mobile FPS)
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      const pos = ped.human.root.position;
      const distPlayer = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);

      // Distance LOD: hide distant pedestrians > 130m to preserve OPPO A79 5G frame rate
      ped.human.root.visible = distPlayer < 130;
      if (!ped.human.root.visible && !ped.human.ragdoll) continue;

      if (ped.human.ragdoll) {
        animateHuman(ped.human, dt, 'ragdoll');
        continue;
      }

      // Check close approach or scooter near-miss
      const distScooter = Math.hypot(pos.x - scooterPos.x, pos.z - scooterPos.z);
      const nearMiss = (distScooter < 4.0 && scooterSpeed > 4.5) || distPlayer < 1.9;

      if (nearMiss && ped.state !== 'flee' && ped.state !== 'dodge') {
        ped.state = 'dodge';
        ped.stateTimer = 1.6;
        const awayX = pos.x - (distScooter < distPlayer ? scooterPos.x : playerPos.x);
        const awayZ = pos.z - (distScooter < distPlayer ? scooterPos.z : playerPos.z);
        ped.fleeDir.set(awayX, 0, awayZ).normalize();
        ped.human.root.rotation.y = Math.atan2(-awayX, -awayZ);

        if (this.dialogueCooldown <= 0 && this.onSubtitle) {
          this.dialogueCooldown = 3.8;
          const line = DODGE_LINES[Math.floor(Math.random() * DODGE_LINES.length)];
          this.onSubtitle('Pedestrian', line, 'angry');
        }
      }

      if (ped.state === 'flee') {
        ped.stateTimer -= dt;
        pos.x += ped.fleeDir.x * 4.8 * dt;
        pos.z += ped.fleeDir.z * 4.8 * dt;
        ped.human.root.rotation.y = Math.atan2(ped.fleeDir.x, ped.fleeDir.z);
        if (ped.stateTimer <= 0) ped.state = 'walk';
      } else if (ped.state === 'dodge') {
        ped.stateTimer -= dt;
        pos.x += ped.fleeDir.x * 1.4 * dt;
        pos.z += ped.fleeDir.z * 1.4 * dt;
        if (ped.stateTimer <= 0) ped.state = 'walk';
      } else {
        // Patrol sidewalk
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

      animateHuman(ped.human, dt, ped.state);
    }
  }
}
