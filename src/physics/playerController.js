import * as THREE from 'three';
import { moveWithSweptCollision } from './collision.js';
import { isOnRoad, FOOTPATH_Y } from '../world/cityBuilder.js';

/**
 * First-Person Player Controller:
 * - Grounded walking/sprint momentum with capsule wall-sliding and curb step-up
 * - Head-bob synced to realistic shoe-step audio
 * - Sprint FOV kick + auto-hiding stamina bar + pizza carry weight/sway
 * - Responsive swipe-to-look (1.7x base sensitivity * user slider 0.5x..3.0x)
 * - Pistol draw/holster, muzzle flash, recoil kick, and crosshair hitscan
 */
export class PlayerController {
  constructor(camera, pizzaHands, pistolView, audio) {
    this.camera = camera;
    this.pizzaHands = pizzaHands;
    this.pistolView = pistolView;
    this.audio = audio;

    this.pos = new THREE.Vector3(-12.2, FOOTPATH_Y, 48.0);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI / 2;
    this.pitch = 0;

    this.eyeHeight = 1.66;
    this.radius = 0.42;

    this.stamina = 1.0; // 0..1
    this.staminaExhausted = false;
    this.isSprinting = false;
    this.carryingPizza = false;
    this.pistolEquipped = false;

    this.bobPhase = 0;
    this.lastStepSign = 1;
    this.recoil = 0;
    this.muzzleTimer = 0;
    this.fireCooldown = 0;

    // Look sensitivity: 1.7x responsive baseline * user slider (0.5..3.0)
    this.baseSensitivity = 0.0052 * 1.7;
    this.sensitivityMultiplier = 1.0;

    // Attach first-person viewmodels to camera
    this.camera.add(this.pizzaHands);
    this.camera.add(this.pistolView.group);
  }

  reset(spawnPos) {
    this.pos.copy(spawnPos);
    this.vel.set(0, 0, 0);
    this.yaw = Math.PI / 2; // Facing West toward Pizza Shop door
    this.pitch = 0;
    this.stamina = 1.0;
    this.staminaExhausted = false;
    this.carryingPizza = false;
    this.pistolEquipped = false;
    this.recoil = 0;
    this.pizzaHands.visible = false;
    this.pistolView.group.visible = false;
  }

  setLookSensitivity(mult) {
    this.sensitivityMultiplier = THREE.MathUtils.clamp(mult, 0.5, 3.0);
  }

  applyLookDelta(dx, dy, isRiding = false, scooter = null) {
    const sens = this.baseSensitivity * this.sensitivityMultiplier;
    if (isRiding && scooter) {
      scooter.riderLookYaw = THREE.MathUtils.clamp(scooter.riderLookYaw - dx * sens, -1.25, 1.25);
      scooter.riderLookPitch = THREE.MathUtils.clamp(scooter.riderLookPitch - dy * sens, -0.45, 0.55);
    } else {
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.32, 1.32);
    }
  }

  setCarryingPizza(carrying) {
    this.carryingPizza = carrying;
    if (carrying) this.pistolEquipped = false;
    this._syncViewmodels();
  }

  togglePistol() {
    if (this.carryingPizza) return false;
    this.pistolEquipped = !this.pistolEquipped;
    this._syncViewmodels();
    return this.pistolEquipped;
  }

  _syncViewmodels() {
    this.pizzaHands.visible = this.carryingPizza;
    this.pistolView.group.visible = this.pistolEquipped && !this.carryingPizza;
  }

  firePistol(onShotFired) {
    if (!this.pistolEquipped || this.carryingPizza || this.fireCooldown > 0) return false;
    this.fireCooldown = 0.34;
    this.recoil = 1.0;
    this.muzzleTimer = 0.055;
    this.pistolView.muzzleFlash.visible = true;
    this.pitch = Math.min(1.32, this.pitch + 0.045);

    if (this.audio) this.audio.playGunshot();

    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.camera.getWorldDirection(dir);
    if (onShotFired) onShotFired(origin, dir);
    return true;
  }

  update(dt, moveInput, wantSprint, colliders) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.pistolView.muzzleFlash.visible = false;
    }
    this.recoil = THREE.MathUtils.lerp(this.recoil, 0, Math.min(1, dt * 14));

    const mag = Math.min(1, Math.hypot(moveInput.x, moveInput.y));
    const moving = mag > 0.08;

    // Sprint & Stamina logic
    if (wantSprint && moving && !this.staminaExhausted && this.stamina > 0.04) {
      this.isSprinting = true;
      this.stamina = Math.max(0, this.stamina - dt * 0.24);
      if (this.stamina <= 0.01) this.staminaExhausted = true;
    } else {
      this.isSprinting = false;
      this.stamina = Math.min(1, this.stamina + dt * (moving ? 0.14 : 0.26));
      if (this.staminaExhausted && this.stamina > 0.28) this.staminaExhausted = false;
    }

    const walkSpeed = this.carryingPizza ? 3.5 : 4.1;
    const sprintSpeed = this.carryingPizza ? 5.7 : 7.0;
    const targetSpeed = (this.isSprinting ? sprintSpeed : walkSpeed) * mag;

    // Compute world movement vector relative to camera yaw
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const wishX = (forwardX * moveInput.y + rightX * moveInput.x);
    const wishZ = (forwardZ * moveInput.y + rightZ * moveInput.x);
    const wishLen = Math.hypot(wishX, wishZ) || 1;

    const targetVx = moving ? (wishX / wishLen) * targetSpeed : 0;
    const targetVz = moving ? (wishZ / wishLen) * targetSpeed : 0;

    // Smooth grounded acceleration & friction
    const accelRate = moving ? 11.5 : 13.0;
    this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, Math.min(1, dt * accelRate));
    this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, Math.min(1, dt * accelRate));

    const disp = { x: this.vel.x * dt, z: this.vel.z * dt };
    moveWithSweptCollision(this.pos, this.vel, disp, this.radius, colliders, 0.0);

    // Smooth curb step-up
    const onRoadNow = isOnRoad(this.pos.x, this.pos.z, 0.0);
    const groundY = onRoadNow ? 0.0 : FOOTPATH_Y;
    this.pos.y = THREE.MathUtils.lerp(this.pos.y, groundY, Math.min(1, dt * 14));

    // Grounded head-bob synced to shoe footsteps
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    let bobY = 0;
    let bobX = 0;
    if (horizSpeed > 0.45) {
      const freq = this.isSprinting ? 11.8 : 7.8;
      this.bobPhase += dt * freq;
      const s = Math.sin(this.bobPhase);
      bobY = Math.abs(s) * (this.isSprinting ? 0.068 : 0.042);
      bobX = Math.cos(this.bobPhase * 0.5) * 0.025;

      // Trigger footstep audio on bottom of stride trough
      const stepSign = Math.cos(this.bobPhase) >= 0 ? 1 : -1;
      if (stepSign !== this.lastStepSign) {
        this.lastStepSign = stepSign;
        if (this.audio) this.audio.playFootstep(this.isSprinting);
      }
    } else {
      this.bobPhase = 0;
    }

    // Apply camera transform + smooth Sprint FOV boost
    const targetFov = this.isSprinting ? 78 : 70;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 7));
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      this.pos.x + rightX * bobX,
      this.pos.y + this.eyeHeight + bobY,
      this.pos.z + rightZ * bobX
    );
    this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));

    // Animate held pizza box sway or pistol recoil
    if (this.carryingPizza) {
      this.pizzaHands.position.set(
        Math.cos(this.bobPhase * 0.5) * 0.018,
        Math.sin(this.bobPhase) * 0.014,
        0
      );
      this.pizzaHands.rotation.z = Math.cos(this.bobPhase * 0.5) * 0.025;
    }
    if (this.pistolEquipped) {
      this.pistolView.group.position.set(
        0.24 + bobX * 0.25,
        -0.22 - bobY * 0.2 + this.recoil * 0.025,
        -0.44 + this.recoil * 0.075
      );
      this.pistolView.group.rotation.x = this.recoil * 0.28;
    }
  }
}
