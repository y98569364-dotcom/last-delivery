import * as THREE from 'three';

/**
 * GTA-style District Transition Cutscene:
 * - Triggers when crossing Z = 0 between Old Town (Z >= 0) and Northview City (Z < 0)
 * - 3-second sweeping camera pan + letterbox bars + bold district banner + audio sting
 * - Skippable and protected by a 25-second cooldown
 * - Safely pauses delivery timer & vehicle momentum during cutscene
 */
export class DistrictCutscene {
  constructor(audio, hud) {
    this.audio = audio;
    this.hud = hud;

    this.active = false;
    this.timer = 0;
    this.duration = 3.2;
    this.cooldown = 0;
    this.currentDistrict = 'OLD_TOWN'; // Start in Old Town (Z = +48)
    this.targetDistrict = 'OLD_TOWN';

    this.startCamPos = new THREE.Vector3();
    this.endCamPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
  }

  reset() {
    this.active = false;
    this.timer = 0;
    this.cooldown = 4.0;
    this.currentDistrict = 'OLD_TOWN';
    this.hud.hideCutscene();
  }

  skip() {
    if (!this.active) return;
    this.active = false;
    this.hud.hideCutscene();
  }

  checkCrossing(pos, dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.active) return;

    const newDistrict = pos.z < -4 ? 'NORTHVIEW' : pos.z > 4 ? 'OLD_TOWN' : this.currentDistrict;
    if (newDistrict !== this.currentDistrict) {
      this.currentDistrict = newDistrict;
      if (this.cooldown <= 0) {
        this._startCutscene(newDistrict, pos);
      }
    }
  }

  _startCutscene(district, pos) {
    this.active = true;
    this.timer = 0;
    this.cooldown = 25.0;
    this.targetDistrict = district;

    if (district === 'NORTHVIEW') {
      this.startCamPos.set(pos.x - 18, 13, -12);
      this.endCamPos.set(pos.x + 22, 16, -42);
      this.lookTarget.set(0, 5, -70);
      this.hud.showCutscene('WELCOME TO NORTHVIEW CITY', 'HOSPITAL  •  POLICE PRECINCT  •  CENTRAL PARK');
    } else {
      this.startCamPos.set(pos.x + 18, 12, 14);
      this.endCamPos.set(pos.x - 20, 14, 46);
      this.lookTarget.set(-14, 4, 62);
      this.hud.showCutscene('WELCOME TO OLD TOWN', "MARCO'S PIZZA DISTRICT  •  MARKET PLAZA");
    }

    if (this.audio) this.audio.playCutsceneSting();
  }

  update(dt, camera) {
    if (!this.active) return false;
    this.timer += dt;
    const t = Math.min(1, this.timer / this.duration);
    // Smooth cubic ease-in-out
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    camera.position.lerpVectors(this.startCamPos, this.endCamPos, ease);
    camera.lookAt(this.lookTarget);

    if (this.timer >= this.duration) {
      this.active = false;
      this.hud.hideCutscene();
    }
    return true;
  }
}
