import * as THREE from 'three';
import { FOOTPATH_Y } from '../world/cityBuilder.js';

/**
 * Supernatural Horror Hunt System:
 * - Triggered when delivery timer hits 0:00 (or manual test trigger)
 * - Shifts city into bruised dark storm, creeping fog, flickering streetlamps
 * - Unleashes towering dark stalker entity across the entire city with fast loping
 *   and eerie short teleport bursts
 * - Reaching the lit Marco's Pizza Shop Safe Zone banishes the stalker & resets
 * - Getting caught triggers a sharp jumpscare lunge + Game Over
 */
export class HorrorSystem {
  constructor(scene, stalkerModel, cityData, lights, audio, onAlert, onSurvived, onCaught) {
    this.scene = scene;
    this.stalker = stalkerModel;
    this.cityData = cityData;
    this.lights = lights; // { sun, hemi, fog, normalSky, horrorSky, normalEnv, horrorEnv }
    this.audio = audio;
    this.onAlert = onAlert;
    this.onSurvived = onSurvived;
    this.onCaught = onCaught;

    this.active = false;
    this.blend = 0; // 0 = normal dusk, 1 = full horror
    this.stalkerPos = new THREE.Vector3();
    this.teleportCooldown = 6.0;
    this.screechCooldown = 0;
    this.animPhase = 0;

    // Jumpscare sequence state
    this.jumpscareActive = false;
    this.jumpscareTimer = 0;
  }

  reset() {
    this.active = false;
    this.jumpscareActive = false;
    this.jumpscareTimer = 0;
    this.blend = 0;
    this.stalker.root.visible = false;
    this._applyAtmosphere(0, 0);
    this.audio.updateHorrorAudio(0.016, false, 999);
  }

  startHunt(playerPos, playerYaw) {
    if (this.active || this.jumpscareActive) return;
    this.active = true;
    this.teleportCooldown = 5.5;
    this.screechCooldown = 2.0;

    // Spawn stalker ~48m behind/flanking the player
    const spawnAngle = playerYaw + Math.PI + (Math.random() - 0.5) * 0.9;
    this.stalkerPos.set(
      THREE.MathUtils.clamp(playerPos.x + Math.sin(spawnAngle) * 48, -195, 195),
      FOOTPATH_Y,
      THREE.MathUtils.clamp(playerPos.z + Math.cos(spawnAngle) * 48, -225, 225)
    );
    this.stalker.root.position.copy(this.stalkerPos);
    this.stalker.root.visible = true;

    this.audio.playHorrorScreech(false);
    this.onAlert('TIME EXPIRED — ESCAPE TO THE PIZZA SHOP SAFE ZONE!', 'horror', 5.5);
  }

  _isInsideSafeZone(pos) {
    const sz = this.cityData.pizzaShop.safeZone;
    return pos.x >= sz.minX && pos.x <= sz.maxX && pos.z >= sz.minZ && pos.z <= sz.maxZ;
  }

  _applyAtmosphere(blend, elapsed) {
    const bgColor = new THREE.Color().lerpColors(this.lights.normalSky, this.lights.horrorSky, blend);
    this.scene.background = bgColor;
    if (this.scene.fog) {
      this.scene.fog.color.copy(bgColor);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0046, 0.0185, blend);
    }

    this.lights.sun.intensity = THREE.MathUtils.lerp(2.1, 0.28, blend);
    this.lights.hemi.intensity = THREE.MathUtils.lerp(0.95, 0.25, blend);
    this.lights.sun.color.lerpColors(new THREE.Color(0xffdcb8), new THREE.Color(0x6e2838), blend);

    // Swap PMREM environment lighting at threshold
    if (blend > 0.5 && this.scene.environment !== this.lights.horrorEnv) {
      this.scene.environment = this.lights.horrorEnv;
    } else if (blend <= 0.5 && this.scene.environment !== this.lights.normalEnv) {
      this.scene.environment = this.lights.normalEnv;
    }

    // Flicker streetlamps erratically during horror hunt
    const lamps = this.cityData.streetLampLights;
    for (let i = 0; i < lamps.length; i++) {
      if (blend > 0.2) {
        const flick = Math.sin(elapsed * 23 + i * 7.3) * Math.sin(elapsed * 11 + i * 3.1);
        lamps[i].emissiveIntensity = flick > 0.15 ? 2.1 : 0.12;
      } else {
        lamps[i].emissiveIntensity = 1.65;
      }
    }
  }

  getDistanceTo(pos) {
    if (!this.active) return 999;
    return Math.hypot(this.stalkerPos.x - pos.x, this.stalkerPos.z - pos.z);
  }

  update(dt, elapsed, paused, playerPos, isRiding, camera) {
    // Smooth atmospheric transition
    const targetBlend = this.active || this.jumpscareActive ? 1 : 0;
    this.blend = THREE.MathUtils.lerp(this.blend, targetBlend, Math.min(1, dt * 1.6));
    this._applyAtmosphere(this.blend, elapsed);

    // Jumpscare lunge sequence
    if (this.jumpscareActive) {
      this.jumpscareTimer += dt;
      // Place stalker face inches in front of camera with violent shake
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      const facePos = camera.position.clone().addScaledVector(fwd, 0.85);
      this.stalker.root.position.set(
        facePos.x + (Math.random() - 0.5) * 0.12,
        facePos.y - 2.45 + (Math.random() - 0.5) * 0.12,
        facePos.z + (Math.random() - 0.5) * 0.12
      );
      this.stalker.root.lookAt(camera.position.x, this.stalker.root.position.y, camera.position.z);
      this.stalker.head.rotation.z = Math.sin(this.jumpscareTimer * 55) * 0.45;

      if (this.jumpscareTimer >= 1.1) {
        this.jumpscareActive = false;
        this.active = false;
        this.audio.updateHorrorAudio(dt, false, 999);
        if (this.onCaught) this.onCaught();
      }
      return;
    }

    if (!this.active || paused) {
      this.audio.updateHorrorAudio(dt, false, 999);
      return;
    }

    // Check Safe Zone survival rescue (inside Marco's Pizza Shop!)
    if (this._isInsideSafeZone(playerPos)) {
      this.active = false;
      this.stalker.root.visible = false;
      this.audio.updateHorrorAudio(dt, false, 999);
      this.onAlert('SAFE ZONE REACHED — YOU SURVIVED THE HUNT', 'success', 4.0);
      if (this.onSurvived) this.onSurvived();
      return;
    }

    const dx = playerPos.x - this.stalkerPos.x;
    const dz = playerPos.z - this.stalkerPos.z;
    const dist = Math.hypot(dx, dz) || 0.001;

    // Stalker relentlessly hunts player across entire city (scales speed if player is riding)
    const chaseSpeed = isRiding ? 13.8 : 6.45;
    this.stalkerPos.x += (dx / dist) * chaseSpeed * dt;
    this.stalkerPos.z += (dz / dist) * chaseSpeed * dt;

    // Eerie short teleport-burst when far (> 32m) to maintain relentless dread
    this.teleportCooldown -= dt;
    if (this.teleportCooldown <= 0 && dist > 30) {
      this.teleportCooldown = 6.5 + Math.random() * 3.0;
      const leap = Math.min(dist - 16, 22);
      const side = (Math.random() - 0.5) * 8;
      const nx = dx / dist;
      const nz = dz / dist;
      this.stalkerPos.x += nx * leap - nz * side;
      this.stalkerPos.z += nz * leap + nx * side;
      this.audio.playHorrorScreech(false);
    }

    // Screech when closing within 18m
    if (this.screechCooldown > 0) this.screechCooldown -= dt;
    if (dist < 18 && this.screechCooldown <= 0) {
      this.screechCooldown = 8.0;
      this.audio.playHorrorScreech(false);
    }

    // Sync stalker mesh + uncanny loping & head-twitch animation
    this.stalker.root.position.set(this.stalkerPos.x, FOOTPATH_Y, this.stalkerPos.z);
    this.stalker.root.rotation.y = Math.atan2(dx, dz);

    this.animPhase += dt * 9.5;
    this.stalker.leftLeg.rotation.x = Math.sin(this.animPhase) * 0.72;
    this.stalker.rightLeg.rotation.x = -Math.sin(this.animPhase) * 0.72;
    this.stalker.leftArm.rotation.x = -Math.sin(this.animPhase) * 0.65 - 0.35;
    this.stalker.rightArm.rotation.x = Math.sin(this.animPhase) * 0.65 - 0.35;
    this.stalker.head.rotation.z = Math.sin(elapsed * 19) * 0.24 + (Math.random() > 0.92 ? 0.35 : 0);
    this.stalker.particles.rotation.y += dt * 1.8;

    // Update 3D proximity horror audio
    this.audio.updateHorrorAudio(dt, true, dist);

    // Caught check -> Jumpscare lunge!
    if (dist < 1.95) {
      this.jumpscareActive = true;
      this.jumpscareTimer = 0;
      this.audio.playHorrorScreech(true);
    }
  }
}
