import * as THREE from 'three';
import { moveWithSweptCollision } from './collision.js';
import { isOnRoad, FOOTPATH_Y } from '../world/cityBuilder.js';

/**
 * Realistic 2-Wheel Scooter Physics:
 * - Real combined mass (115 kg scooter + 70 kg rider = 185 kg)
 * - True bicycle steering arc around rear wheel (NEVER spins in place like a tank!)
 * - Speed-sensitive front fork steering up to +-32 deg
 * - Dynamic banking / lean proportional to speed * steerAngle (max ~20 deg)
 * - Suspension pitch (nose dive on brake, squat on throttle) + vertical curb bounce
 * - Progressive brake/reverse (reverse engages slowly ~9 km/h ONLY after speed reaches ~0)
 */
export class ScooterPhysics {
  constructor(scooterModel, textures, spawnPos, audio) {
    this.model = scooterModel;
    this.textures = textures;
    this.audio = audio;

    this.pos = spawnPos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = 0; // Facing -Z when yaw = 0
    this.speed = 0; // Signed forward speed (m/s)

    // Physical constants
    this.mass = 185; // kg
    this.wheelbase = 1.38; // meters
    this.maxForwardSpeed = 18.9; // ~68 km/h
    this.maxReverseSpeed = -2.5; // ~9 km/h
    this.maxSteerRad = THREE.MathUtils.degToRad(32);

    // Dynamic state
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

    // Rider camera look offset while riding
    this.riderLookYaw = 0;
    this.riderLookPitch = -0.06;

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
    this.riderLookPitch = -0.06;
    this.syncModel();
  }

  getSpeedKmh() {
    return this.speed * 3.6;
  }

  setPizzaOnRack(visible) {
    this.model.rackPizza.visible = visible;
  }

  update(dt, input, isRiding, colliders, onCrash) {
    const accelIn = isRiding ? input.throttle : 0; // 0..1
    const brakeIn = isRiding ? input.brake : 0;    // 0..1
    const steerIn = isRiding ? input.steer : 0;    // -1 (left) .. +1 (right)

    // 1. Speed-sensitive steering (nimble slow, stable fast)
    const speedNorm = Math.min(1, Math.abs(this.speed) / this.maxForwardSpeed);
    const effMaxSteer = this.maxSteerRad * (1.0 - speedNorm * 0.52);
    const targetSteer = -steerIn * effMaxSteer; // +steerAngle turns left (+yaw)
    const steerRate = isRiding ? 7.5 : 5.0;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * steerRate));

    // 2. Longitudinal forces (punchy city torque, rolling resistance, aerodynamic drag, progressive brake/reverse)
    let accel = 0;
    let isBraking = false;
    let isReversing = false;

    if (accelIn > 0.02) {
      this.reverseHoldTimer = 0;
      if (this.speed < -0.1) {
        accel = 14.0 * accelIn; // Braking out of reverse
        isBraking = true;
      } else {
        // Torque curve: strong city launch, tapering toward 68 km/h
        const torqueCurve = Math.max(0.18, 1.0 - Math.pow(speedNorm, 1.35));
        accel = 10.6 * torqueCurve * accelIn;
      }
    } else if (brakeIn > 0.02) {
      if (this.speed > 0.25) {
        // Progressive braking while moving forward
        accel = -15.5 * brakeIn;
        isBraking = true;
        this.reverseHoldTimer = 0;
      } else {
        // Hold brake at standstill briefly before engaging slow reverse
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

    // Rolling resistance + air drag (coasting naturally when gas is released)
    const rollingDrag = this.speed !== 0 ? -Math.sign(this.speed) * (isRiding ? 1.15 : 4.5) : 0;
    const airDrag = -0.018 * this.speed * Math.abs(this.speed);

    this.speed += (accel + rollingDrag + airDrag) * dt;

    // Prevent drag from oscillating around 0
    if (accelIn === 0 && brakeIn === 0 && Math.abs(this.speed) < 0.08) {
      this.speed = 0;
    }
    this.speed = THREE.MathUtils.clamp(this.speed, this.maxReverseSpeed, this.maxForwardSpeed);

    // 3. Bicycle kinematic turning model (arcs naturally around rear wheel)
    if (Math.abs(this.speed) > 0.04) {
      const yawRate = (this.speed / this.wheelbase) * Math.tan(this.steerAngle);
      this.yaw += yawRate * dt;
    }

    // Forward vector (-Z in local space)
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    this.vel.set(fx * this.speed, 0, fz * this.speed);

    // 4. Swept collision & MTV push-out
    const disp = { x: this.vel.x * dt, z: this.vel.z * dt };
    const col = moveWithSweptCollision(this.pos, this.vel, disp, 0.72, colliders, 0.16);

    if (col.collided) {
      // Project post-collision velocity back onto scooter heading
      this.speed = this.vel.x * fx + this.vel.z * fz;
      if (col.maxImpact > 2.2) {
        this.shakeIntensity = Math.min(0.18, col.maxImpact * 0.015);
        this.suspVel -= Math.min(2.4, col.maxImpact * 0.2);
        if (this.audio) this.audio.playCrash(col.maxImpact);
        if (onCrash) onCrash(col.maxImpact, col.hitTag);
      }
    }

    // 5. Curb height & suspension bounce
    const onRoadNow = isOnRoad(this.pos.x, this.pos.z, 0.0);
    const targetGroundY = onRoadNow ? 0.0 : FOOTPATH_Y;
    if (onRoadNow !== this.wasOnRoad && Math.abs(this.speed) > 1.2) {
      this.suspVel += onRoadNow ? -0.9 : 1.1; // Realistic curb thump
    }
    this.wasOnRoad = onRoadNow;

    this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetGroundY, Math.min(1, dt * 16));

    // Vertical suspension spring-damper
    const kSpring = 46;
    const cDamp = 9.5;
    this.suspVel += (-kSpring * this.suspY - cDamp * this.suspVel) * dt;
    this.suspY += this.suspVel * dt;
    this.suspY = THREE.MathUtils.clamp(this.suspY, -0.09, 0.09);

    // 6. Dynamic lean / banking into turns (max ~20 deg = 0.35 rad)
    const maxLean = THREE.MathUtils.degToRad(20);
    const targetLean = THREE.MathUtils.clamp(this.speed * this.steerAngle * 0.085, -maxLean, maxLean);
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, Math.min(1, dt * 7.2));

    // Weight transfer pitch (nose dive on braking, slight squat on acceleration)
    let targetPitch = 0;
    if (isBraking && this.speed > 1.5) targetPitch = -0.075 * brakeIn;
    else if (accelIn > 0.1 && this.speed < 12) targetPitch = 0.045 * accelIn;
    this.pitchAngle = THREE.MathUtils.lerp(this.pitchAngle, targetPitch, Math.min(1, dt * 8.0));

    // Wheel spin
    this.wheelRot -= (this.speed * dt) / 0.27;
    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.45);

    // Brake light glow
    this.model.tailMat.emissiveIntensity = isBraking ? 2.8 : 0.75;

    // Update audio engine & brake screech
    if (this.audio) {
      this.audio.updateScooterAudio(isRiding, Math.abs(this.speed), accelIn, isBraking);
    }

    // Throttle live speedometer canvas updates (~12 Hz for mobile efficiency)
    this.speedoTimer += dt;
    if (this.speedoTimer >= 0.08) {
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
  }

  /**
   * Positions the first-person riding camera with gentle horizon stabilization,
   * handlebar/dashboard visibility, and crash camera shake.
   */
  applyRiderCamera(camera, dt) {
    // Gently recenter free look while moving fast
    if (Math.abs(this.speed) > 2.5) {
      this.riderLookYaw = THREE.MathUtils.lerp(this.riderLookYaw, 0, Math.min(1, dt * 1.4));
    }

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    // Rider eye position in scooter local space (behind handlebars, above seat)
    const localEye = new THREE.Vector3(
      -Math.sin(this.leanAngle) * 0.52 + shakeX,
      1.46 + this.suspY * 0.85 + shakeY,
      0.16
    );
    localEye.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    camera.position.set(this.pos.x + localEye.x, this.pos.y + localEye.y, this.pos.z + localEye.z);

    // Gentle horizon-stabilized roll (35% of scooter bank angle so riding feels kinetic without nausea)
    const euler = new THREE.Euler(
      this.riderLookPitch + this.pitchAngle * 0.45,
      this.yaw + this.riderLookYaw,
      this.leanAngle * 0.35,
      'YXZ'
    );
    camera.quaternion.setFromEuler(euler);
  }
}
