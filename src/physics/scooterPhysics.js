import * as THREE from 'three';
import { moveWithSweptCollision, makeOBB } from './collision.js';
import { isOnRoad, FOOTPATH_Y } from '../world/cityBuilder.js';

// Pre-allocated scratch objects (zero per-frame GC allocations)
const _localEye = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * V3 Realistic 2-Wheel Scooter Physics & Dynamic Riding Feel:
 * - Zero per-frame heap allocations
 * - Tight sub-stepped swept collision (maxSubStep <= 0.24m)
 * - Solid parked-scooter OBB collider when player is on foot
 * - Dynamic speed-based camera FOV widening (68 -> 78 deg), road-surface micro-bounce,
 *   and unobstructed first-person dashboard speedometer framing!
 */
export class ScooterPhysics {
  constructor(scooterModel, textures, spawnPos, audio) {
    this.model = scooterModel;
    this.textures = textures;
    this.audio = audio;

    this.pos = spawnPos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.speed = 0;

    this.mass = 185;
    this.wheelbase = 1.38;
    this.maxForwardSpeed = 19.2; // ~69 km/h
    this.maxReverseSpeed = -2.5;
    this.maxSteerRad = THREE.MathUtils.degToRad(32);

    this.steerAngle = 0;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.suspY = 0;
    this.suspVel = 0;
    this.wheelRot = 0;
    this.wasOnRoad = false;
    this.reverseHoldTimer = 0;
    this.speedoTimer = 0;
    this.shakeIntensity = 0;
    this.roadBouncePhase = 0;
    this.currentFov = 68;

    this.riderLookYaw = 0;
    this.riderLookPitch = -0.07;

    // Solid on-foot physical bounding collider for the parked scooter
    this.onFootCollider = makeOBB(this.pos.x, this.pos.z, 0.48, 1.08, this.yaw, 'parked_scooter', true);

    this.syncModel();
  }

  reset(spawnPos) {
    this.pos.copy(spawnPos);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.speed = 0;
    this.steerAngle = 0;
    this.leanAngle = 0;
    this.pitchAngle = 0;
    this.suspY = 0;
    this.suspVel = 0;
    this.reverseHoldTimer = 0;
    this.shakeIntensity = 0;
    this.riderLookYaw = 0;
    this.riderLookPitch = -0.07;
    this.currentFov = 68;
    this.onFootCollider.active = true;
    this.syncModel();
  }

  getSpeedKmh() {
    return this.speed * 3.6;
  }

  setPizzaOnRack(visible) {
    this.model.rackPizza.visible = visible;
  }

  update(dt, input, isRiding, colliders, onCrash) {
    this.onFootCollider.active = !isRiding;

    const accelIn = isRiding ? input.throttle : 0;
    const brakeIn = isRiding ? input.brake : 0;
    const steerIn = isRiding ? input.steer : 0;

    const speedNorm = Math.min(1, Math.abs(this.speed) / this.maxForwardSpeed);
    const effMaxSteer = this.maxSteerRad * (1.0 - speedNorm * 0.52);
    const targetSteer = -steerIn * effMaxSteer;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * (isRiding ? 7.5 : 5.0)));

    let accel = 0;
    let isBraking = false;
    let isReversing = false;

    if (accelIn > 0.02) {
      this.reverseHoldTimer = 0;
      if (this.speed < -0.1) {
        accel = 14.0 * accelIn;
        isBraking = true;
      } else {
        const torqueCurve = Math.max(0.18, 1.0 - Math.pow(speedNorm, 1.35));
        accel = 10.8 * torqueCurve * accelIn;
      }
    } else if (brakeIn > 0.02) {
      if (this.speed > 0.25) {
        accel = -15.5 * brakeIn;
        isBraking = true;
        this.reverseHoldTimer = 0;
      } else {
        this.reverseHoldTimer += dt;
        if (this.speed > 0) {
          this.speed = Math.max(0, this.speed - 14.0 * dt);
        } else if (this.reverseHoldTimer > 0.22) {
          accel = -3.4 * brakeIn;
          isReversing = true;
        }
      }
    } else {
      this.reverseHoldTimer = 0;
    }

    const rollingDrag = this.speed !== 0 ? -Math.sign(this.speed) * (isRiding ? 1.12 : 4.5) : 0;
    const airDrag = -0.018 * this.speed * Math.abs(this.speed);

    this.speed += (accel + rollingDrag + airDrag) * dt;
    if (accelIn === 0 && brakeIn === 0 && Math.abs(this.speed) < 0.08) this.speed = 0;
    this.speed = THREE.MathUtils.clamp(this.speed, this.maxReverseSpeed, this.maxForwardSpeed);

    if (Math.abs(this.speed) > 0.04) {
      const yawRate = (this.speed / this.wheelbase) * Math.tan(this.steerAngle);
      this.yaw += yawRate * dt;
    }

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    this.vel.set(fx * this.speed, 0, fz * this.speed);

    const col = moveWithSweptCollision(this.pos, this.vel, this.vel.x * dt, this.vel.z * dt, 0.72, colliders, 0.16);
    if (col.collided) {
      this.speed = this.vel.x * fx + this.vel.z * fz;
      if (col.maxImpact > 2.2) {
        this.shakeIntensity = Math.min(0.20, col.maxImpact * 0.016);
        this.suspVel -= Math.min(2.4, col.maxImpact * 0.2);
        if (this.audio) this.audio.playCrash(col.maxImpact);
        if (onCrash) onCrash(col.maxImpact, col.hitTag);
      }
    }

    const onRoadNow = isOnRoad(this.pos.x, this.pos.z, 0.0);
    const targetGroundY = onRoadNow ? 0.0 : FOOTPATH_Y;
    if (onRoadNow !== this.wasOnRoad && Math.abs(this.speed) > 1.2) {
      this.suspVel += onRoadNow ? -0.9 : 1.1;
    }
    this.wasOnRoad = onRoadNow;
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetGroundY, Math.min(1, dt * 16));

    // Gentle road-surface suspension ripple at speed
    this.roadBouncePhase += Math.abs(this.speed) * dt * 2.1;
    const roadRipple = Math.abs(this.speed) > 2.5 ? Math.sin(this.roadBouncePhase) * 0.008 * speedNorm : 0;

    this.suspVel += (-46 * this.suspY - 9.5 * this.suspVel) * dt;
    this.suspY = THREE.MathUtils.clamp(this.suspY + this.suspVel * dt + roadRipple, -0.09, 0.09);

    const maxLean = THREE.MathUtils.degToRad(20);
    const targetLean = THREE.MathUtils.clamp(this.speed * this.steerAngle * 0.085, -maxLean, maxLean);
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, Math.min(1, dt * 7.2));

    let targetPitch = 0;
    if (isBraking && this.speed > 1.5) targetPitch = -0.075 * brakeIn;
    else if (accelIn > 0.1 && this.speed < 12) targetPitch = 0.045 * accelIn;
    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, Math.min(1, dt * 8.0));

    this.wheelRot -= (this.speed * dt) / 0.27;
    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.45);

    this.model.tailMat.emissiveIntensity = isBraking ? 2.8 : 0.9;

    if (this.audio) {
      this.audio.updateScooterAudio(isRiding, Math.abs(this.speed), accelIn, isBraking, dt);
    }

    this.speedoTimer += dt;
    if (this.speedoTimer >= 0.07) {
      this.speedoTimer = 0;
      this.textures.speedo.update(this.getSpeedKmh(), isReversing || this.speed < -0.1, isBraking);
    }

    this.syncModel();
  }

  syncModel() {
    this.model.root.position.set(this.pos.x, this.pos.y + this.suspY, this.pos.z);
    this.model.root.rotation.y = this.yaw;

    this.model.bodyGroup.rotation.z = this.leanAngle;
    this.model.bodyGroup.rotation.x = this.pitchAngle;
    this.model.steerGroup.rotation.y = this.steerAngle;

    this.model.frontWheel.rotation.x = this.wheelRot;
    this.model.rearWheel.rotation.x = this.wheelRot;

    this.onFootCollider.cx = this.pos.x;
    this.onFootCollider.cz = this.pos.z;
    this.onFootCollider.yaw = this.yaw;
  }

  applyRiderCamera(camera, dt) {
    if (Math.abs(this.speed) > 2.5) {
      this.riderLookYaw = THREE.MathUtils.lerp(this.riderLookYaw, 0, Math.min(1, dt * 1.4));
    }

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    // Raised & centered slightly for 100% crisp, unobstructed view of the digital speedometer & road ahead
    _localEye.set(-Math.sin(this.leanAngle) * 0.50 + shakeX, 1.50 + this.suspY * 0.85 + shakeY, 0.18);
    _localEye.applyAxisAngle(_upAxis, this.yaw);
    camera.position.set(this.pos.x + _localEye.x, this.pos.y + _localEye.y, this.pos.z + _localEye.z);

    _camEuler.set(this.riderLookPitch + this.pitchAngle * 0.45, this.yaw + this.riderLookYaw, this.leanAngle * 0.35, 'YXZ');
    camera.quaternion.setFromEuler(_camEuler);

    // Smooth speed-based dynamic FOV widening (68 deg -> 78 deg at top speed)
    const speedRatio = Math.min(1, Math.abs(this.speed) / this.maxForwardSpeed);
    const targetFov = 68 + speedRatio * 10.0;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 5.0));
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }
}
