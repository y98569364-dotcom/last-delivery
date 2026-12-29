import * as THREE from 'three';
import { FOOTPATH_Y } from '../world/cityBuilder.js';

// Pre-allocated scratch objects (zero per-frame GC allocations)
const _fogColor = new THREE.Color();
const _sunNormal = new THREE.Color(0xffb56b); // Warm Golden-Hour Sunset Sun
const _sunHorror = new THREE.Color(0x6e1a28); // Blood-Crimson Eclipse Sun
const _fwd = new THREE.Vector3();
const _facePos = new THREE.Vector3();

/**
 * V2 Supernatural Horror Hunt System:
 * - Smoothly shifts the permanent Golden-Hour Sunset GLSL sky dome, warm golden fog,
 *   and PMREM reflection map into a terrifying Blood-Crimson Twilight Eclipse
 * - Flickers instanced streetlamp emissive material cleanly (zero per-lamp PointLights)
 * - Smoothly restores the Golden-Hour Sunset once the player reaches Marco's Pizza Shop Safe Zone
 */
export class HorrorSystem {
  constructor(scene, stalkerModel, cityData, lights, audio, onAlert, onSurvived, onCaught) {
    this.scene = scene;
    this.stalker = stalkerModel;
    this.cityData = cityData;
    this.lights = lights; // { sun, hemi, skyDome, sunsetFog, horrorFog, sunsetEnv, horrorEnv }
    this.audio = audio;
    this.onAlert = onAlert;
    this.onSurvived = onSurvived;
    this.onCaught = onCaught;

    this.active = false;
    this.blend = 0;
    this.stalkerPos = new THREE.Vector3();
    this.teleportCooldown = 6.0;
    this.screechCooldown = 0;
    this.animPhase = 0;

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
    // Update GLSL Sunset -> Blood-Crimson Eclipse sky dome uniform
    if (this.lights.skyDome) {
      this.lights.skyDome.material.uniforms.uHorror.value = blend;
    }

    _fogColor.lerpColors(this.lights.sunsetFog, this.lights.horrorFog, blend);
    if (this.scene.fog) {
      this.scene.fog.color.copy(_fogColor);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0042, 0.0185, blend);
    }

    this.lights.sun.intensity = THREE.MathUtils.lerp(2.4, 0.30, blend);
    this.lights.hemi.intensity = THREE.MathUtils.lerp(0.95, 0.24, blend);
    this.lights.sun.color.lerpColors(_sunNormal, _sunHorror, blend);

    if (blend > 0.5 && this.lights.horrorEnv && this.scene.environment !== this.lights.horrorEnv) {
      this.scene.environment = this.lights.horrorEnv;
    } else if (blend <= 0.5 && this.lights.sunsetEnv && this.scene.environment !== this.lights.sunsetEnv) {
      this.scene.environment = this.lights.sunsetEnv;
    }

    // Flicker shared instanced streetlamp emissive material cleanly (1 uniform, zero GC)
    if (this.cityData.streetLampMat) {
      if (blend > 0.2) {
        const flick = Math.sin(elapsed * 23) * Math.sin(elapsed * 13);
        this.cityData.streetLampMat.emissiveIntensity = flick > 0.1 ? 2.4 : 0.15;
      } else {
        this.cityData.streetLampMat.emissiveIntensity = 2.0;
      }
    }
  }

  getDistanceTo(pos) {
    if (!this.active) return 999;
    return Math.hypot(this.stalkerPos.x - pos.x, this.stalkerPos.z - pos.z);
  }

  update(dt, elapsed, paused, playerPos, isRiding, camera) {
    const targetBlend = this.active || this.jumpscareActive ? 1 : 0;
    this.blend = THREE.MathUtils.lerp(this.blend, targetBlend, Math.min(1, dt * 1.6));
    this._applyAtmosphere(this.blend, elapsed);

    if (this.jumpscareActive) {
      this.jumpscareTimer += dt;
      camera.getWorldDirection(_fwd);
      _facePos.copy(camera.position).addScaledVector(_fwd, 0.85);
      this.stalker.root.position.set(
        _facePos.x + (Math.random() - 0.5) * 0.12,
        _facePos.y - 2.45 + (Math.random() - 0.5) * 0.12,
        _facePos.z + (Math.random() - 0.5) * 0.12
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

    const chaseSpeed = isRiding ? 13.8 : 6.45;
    this.stalkerPos.x += (dx / dist) * chaseSpeed * dt;
    this.stalkerPos.z += (dz / dist) * chaseSpeed * dt;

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

    if (this.screechCooldown > 0) this.screechCooldown -= dt;
    if (dist < 18 && this.screechCooldown <= 0) {
      this.screechCooldown = 8.0;
      this.audio.playHorrorScreech(false);
    }

    this.stalker.root.position.set(this.stalkerPos.x, FOOTPATH_Y, this.stalkerPos.z);
    this.stalker.root.rotation.y = Math.atan2(dx, dz);

    this.animPhase += dt * 9.5;
    this.stalker.leftLeg.rotation.x = Math.sin(this.animPhase) * 0.72;
    this.stalker.rightLeg.rotation.x = -Math.sin(this.animPhase) * 0.72;
    this.stalker.leftArm.rotation.x = -Math.sin(this.animPhase) * 0.65 - 0.35;
    this.stalker.rightArm.rotation.x = Math.sin(this.animPhase) * 0.65 - 0.35;
    this.stalker.head.rotation.z = Math.sin(elapsed * 19) * 0.24 + (Math.random() > 0.92 ? 0.35 : 0);
    this.stalker.particles.rotation.y += dt * 1.8;

    this.audio.updateHorrorAudio(dt, true, dist);

    if (dist < 1.95) {
      this.jumpscareActive = true;
      this.jumpscareTimer = 0;
      this.audio.playHorrorScreech(true);
    }
  }
}
