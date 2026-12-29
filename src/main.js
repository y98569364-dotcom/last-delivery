import * as THREE from 'three';
import { loadTextureBank, createSunsetSkyDome } from './core/textures.js';
import {
  createScooterModel,
  createFirstPersonPizzaHands,
  createPistolViewmodel,
  createStalkerModel,
  triggerHumanRagdoll,
} from './core/models.js';
import { buildCity, isOnRoad, FOOTPATH_Y } from './world/cityBuilder.js';
import { TrafficAndCrowd } from './world/trafficAndCrowd.js';
import { updateKnockbackProps } from './physics/collision.js';
import { ScooterPhysics } from './physics/scooterPhysics.js';
import { PlayerController } from './physics/playerController.js';
import { DeliverySystem } from './game/deliverySystem.js';
import { HorrorSystem } from './game/horrorSystem.js';
import { DistrictCutscene } from './game/cutscene.js';
import { AudioManager } from './audio/audioManager.js';
import { HudController } from './ui/hud.js';

// Pre-allocated scratch objects (zero per-frame GC allocations)
const _inputScratch = { moveX: 0, moveY: 0, steer: 0, throttle: 0, brake: 0, sprint: false };
const _idleInput = { throttle: 0, brake: 0, steer: 0 };
const _hudState = {
  objTitle: '',
  objSub: '',
  timer: 90,
  horrorActive: false,
  cash: 25,
  avgRating: 5.0,
  playerPos: null,
  cameraYaw: 0,
  waypoint: null,
  pizzaShopPos: null,
  policePos: null,
  stalkerPos: null,
  stalkerDist: 999,
  isRiding: false,
  stamina: 1.0,
};
const _hitTarget = new THREE.Vector3();
const _hitToTarget = new THREE.Vector3();
const _hitClosest = new THREE.Vector3();

class LastDeliveryGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ready = false;
    this.started = false;
    this.paused = true;
    this.gameOver = false;
    this.isRiding = false;
    this.elapsed = 0;
    this.lastTime = performance.now();

    this._initRendererAndScene();
    this._initHudAndAudio();
    this._bindResize();
    this._bootAsync();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false, // Disabled MSAA for Mali-G57 MC2 speed; crisp at 1.35x-1.4x pixelRatio
      powerPreference: 'high-performance',
    });
    // Capped resolution for OPPO A79 5G smooth FPS (<= 1.4 default)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.sunsetFogColor = new THREE.Color(0xc46b45); // Warm Golden-Hour Sunset haze
    this.horrorFogColor = new THREE.Color(0x16070c);
    this.scene.fog = new THREE.FogExp2(this.sunsetFogColor.getHex(), 0.0042);

    // camera.near = 0.12 prevents wall/counter/fairing clipping!
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.12, 310);
    this.scene.add(this.camera);

    // ONLY 1 HemisphereLight + 1 Sunset DirectionalLight across entire world!
    this.hemiLight = new THREE.HemisphereLight(0xffb878, 0x3b2c42, 0.95);
    this.scene.add(this.hemiLight);

    // Low-angle Golden-Hour Sunset Sun casting dramatic long shadows (tight +-32m shadow frustum!)
    this.sunLight = new THREE.DirectionalLight(0xffb56b, 2.4);
    this.sunLight.position.set(-75, 42, -55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 165;
    const d = 32; // Tight +-32m player-following frustum for sharp mobile shadows
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  _initHudAndAudio() {
    this.audio = new AudioManager();

    this.hud = new HudController({
      onStartGame: () => {
        if (!this.ready) return;
        this.audio.unlock();
        this.started = true;
        this.paused = false;
      },
      onLookDelta: (dx, dy) => {
        if (!this.ready || this.paused || this.gameOver || this.cutscene.active) return;
        this.player.applyLookDelta(dx, dy, this.isRiding, this.scooter);
      },
      onInteract: () => this._handleInteract(),
      onMountToggle: () => this._handleMountToggle(),
      onHorn: () => {
        if (this.ready && this.isRiding && !this.paused) this.audio.playHorn();
      },
      onPistolToggle: () => {
        if (!this.ready || this.isRiding || this.paused || this.gameOver) return;
        this.player.togglePistol();
      },
      onFire: () => this._handleFire(),
      onToggleSettings: (forceState) => {
        if (!this.ready || !this.started || this.gameOver) return;
        this.paused = typeof forceState === 'boolean' ? forceState : !this.paused;
        this.hud.setSettingsVisible(this.paused);
      },
      onRestart: () => this._restartGame(),
      onSkipCutscene: () => this.cutscene && this.cutscene.skip(),
      onSensitivityChange: (v) => this.player && this.player.setLookSensitivity(v),
      onVolumeChange: (ch, v) => this.audio.setVolume(ch, v),
      onQualityChange: (mode) => this._setGraphicsQuality(mode),
      onTriggerHorrorTest: () => {
        if (this.ready && this.started && !this.gameOver) {
          this.horror.startHunt(this._getActivePos(), this._getActiveYaw());
        }
      },
    });
  }

  async _bootAsync() {
    // Load all 53 pre-baked PBR textures & build Sunset PMREM reflections ONCE during loading bar
    this.textures = await loadTextureBank(this.renderer, (p) => {
      this.hud.setLoadingProgress(p * 0.88);
    });

    if (this.textures.sunsetEnvRT) {
      this.scene.environment = this.textures.sunsetEnvRT.texture;
    }

    // Permanent Golden-Hour Sunset GLSL Sky Dome + Sun Lens Flare + Golden Dust Motes
    this.skyDome = createSunsetSkyDome(this.textures);
    this.scene.add(this.skyDome.mesh);

    // Subtle Golden Sunset Sun Lens Flare Sprite
    if (this.textures.lensFlare) {
      this.sunFlare = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.textures.lensFlare,
        color: 0xffd28a,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }));
      this.sunFlare.scale.set(58, 58, 1);
      this.scene.add(this.sunFlare);
    }

    // Atmospheric Golden Sunset Dust Motes (160 lightweight particles floating around player)
    const moteCount = 160;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 44;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 8.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.dustMotes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
      color: 0xffdba0,
      size: 0.14,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.scene.add(this.dustMotes);

    // Build merged & instanced 2-district city
    this.city = buildCity(this.scene, this.textures);
    this.dynamicColliders = [];

    const onSubtitle = (speaker, text, mood) => {
      this.hud.showSubtitle(speaker, text);
      this.audio.playDialogueCue(mood);
    };
    const onAlert = (text, variant, dur) => this.hud.showAlert(text, variant, dur);

    // Scooter + Solid On-Foot Parked Scooter Collider
    this.scooterModel = createScooterModel(this.textures);
    this.scene.add(this.scooterModel.root);
    this.scooter = new ScooterPhysics(this.scooterModel, this.textures, this.city.scooterSpawn, this.audio);

    this.pizzaHands = createFirstPersonPizzaHands(this.textures);
    this.pistolView = createPistolViewmodel();
    this.player = new PlayerController(this.camera, this.pizzaHands, this.pistolView, this.audio);
    this.player.reset(this.city.playerSpawn);

    // Traffic & Reactive Pedestrians
    this.worldAgents = new TrafficAndCrowd(this.scene, this.textures, this.dynamicColliders, onSubtitle, this.audio, this.city.trafficLightMats);

    // Scooter rides against city + traffic cars; Player on foot ALSO collides against parked scooter!
    this.vehicleColliders = [...this.city.colliders, ...this.dynamicColliders];
    this.playerColliders = [...this.city.colliders, ...this.dynamicColliders, this.scooter.onFootCollider];

    // Delivery System
    this.delivery = new DeliverySystem(this.scene, this.textures, this.city, this.audio, onSubtitle, onAlert);

    // Supernatural Horror Hunt
    this.stalkerModel = createStalkerModel(this.textures);
    this.scene.add(this.stalkerModel.root);
    this.horror = new HorrorSystem(
      this.scene,
      this.stalkerModel,
      this.city,
      {
        sun: this.sunLight,
        hemi: this.hemiLight,
        skyDome: this.skyDome,
        sunsetFog: this.sunsetFogColor,
        horrorFog: this.horrorFogColor,
        sunsetEnv: this.textures.sunsetEnvRT ? this.textures.sunsetEnvRT.texture : null,
        horrorEnv: this.textures.horrorEnvRT ? this.textures.horrorEnvRT.texture : null,
      },
      this.audio,
      onAlert,
      () => this.delivery.startNewOrder(true),
      () => {
        this.gameOver = true;
        this.paused = true;
        this.hud.showGameOver(this.delivery.completedDeliveries, this.delivery.cash);
      }
    );

    this.cutscene = new DistrictCutscene(this.audio, this.hud);

    this.ready = true;
    this.hud.setLoadingProgress(1.0);
    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _setGraphicsQuality(mode) {
    const dpr = window.devicePixelRatio || 1;
    if (mode === 'low') {
      this.renderer.setPixelRatio(1.0);
      this.renderer.shadowMap.enabled = false;
      this.camera.far = 220;
    } else if (mode === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.camera.far = 330;
    } else {
      // Balanced (OPPO A79 5G default)
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.camera.far = 290;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _restartGame() {
    if (!this.ready) return;
    this.gameOver = false;
    this.paused = false;
    this.isRiding = false;
    this.scooter.reset(this.city.scooterSpawn);
    this.scooter.setPizzaOnRack(false);
    this.player.reset(this.city.playerSpawn);
    this.city.pizzaShop.doorOpen = false;
    this.city.pizzaShop.doorCollider.active = true;
    this.horror.reset();
    this.cutscene.reset();
    this.delivery.reset();
    this.hud.setSettingsVisible(false);
  }

  _getActivePos() {
    return this.isRiding ? this.scooter.pos : this.player.pos;
  }

  _getActiveYaw() {
    return this.isRiding ? this.scooter.yaw : this.player.yaw;
  }

  _getCurrentContextAction() {
    if (this.isRiding) return null;
    const p = this.player.pos;
    const shop = this.city.pizzaShop;

    if (Math.hypot(p.x - shop.doorPos.x, p.z - shop.doorPos.z) < 2.8) {
      return { id: 'door', label: shop.doorOpen ? 'CLOSE DOOR' : 'OPEN DOOR' };
    }
    if (Math.hypot(p.x - shop.counterPos.x, p.z - shop.counterPos.z) < 2.8) {
      if (this.delivery.phase === 'PICKUP_READY') return { id: 'pickup_pizza', label: 'PICK UP PIZZA' };
      if (this.delivery.phase === 'RETURN_TO_SHOP') return { id: 'next_order', label: 'TALK TO MARCO' };
    }
    if (Math.hypot(p.x - this.scooter.pos.x, p.z - this.scooter.pos.z) < 3.1) {
      if (this.player.carryingPizza) return { id: 'load_scooter', label: 'PLACE PIZZA ON RACK' };
      if (this.delivery.pizzaOnScooter && this.delivery.phase === 'DELIVERING') {
        return { id: 'take_scooter', label: 'TAKE PIZZA FROM RACK' };
      }
    }
    if (this.delivery.cashDrop) {
      const cp = this.delivery.cashDrop.mesh.position;
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 2.6) {
        return { id: 'pickup_cash', label: 'PICK UP CASH ($28)' };
      }
    }
    if (this.delivery.customerNpc && !this.delivery.customerNpc.ragdoll) {
      const cp = this.delivery.customerNpc.root.position;
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 3.1 && this.delivery.phase === 'DELIVERING' && this.player.carryingPizza) {
        return { id: 'handoff', label: 'DELIVER PIZZA' };
      }
    }
    return null;
  }

  _handleInteract() {
    if (!this.ready || this.paused || this.gameOver || this.cutscene.active) return;
    const act = this._getCurrentContextAction();
    if (!act) return;

    if (act.id === 'door') {
      const shop = this.city.pizzaShop;
      shop.doorOpen = !shop.doorOpen;
      shop.doorCollider.active = !shop.doorOpen;
      this.audio.playDoorToggle(shop.doorOpen);
    } else if (act.id === 'pickup_pizza') {
      this.delivery.pickupFromCounter(this.player);
    } else if (act.id === 'next_order') {
      this.delivery.startNewOrder(false);
    } else if (act.id === 'load_scooter') {
      this.delivery.loadOntoScooter(this.player, this.scooter);
    } else if (act.id === 'take_scooter') {
      this.delivery.takeFromScooter(this.player, this.scooter);
    } else if (act.id === 'handoff') {
      this.delivery.handoffToCustomer(this.player);
    } else if (act.id === 'pickup_cash') {
      this.delivery.pickupCashDrop();
    }
  }

  _handleMountToggle() {
    if (!this.ready || this.paused || this.gameOver || this.cutscene.active) return;

    if (this.isRiding) {
      this.isRiding = false;
      const sideX = Math.cos(this.scooter.yaw) * -1.30;
      const sideZ = -Math.sin(this.scooter.yaw) * -1.30;
      this.player.pos.set(this.scooter.pos.x + sideX, this.scooter.pos.y, this.scooter.pos.z + sideZ);
      this.player.yaw = this.scooter.yaw;
      this.player.pitch = 0;
      this.audio.updateScooterAudio(false, 0, 0, false);
      this.audio.playScooterMount();
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();

      if (this.delivery.pizzaOnScooter && this.delivery.activeSpot) {
        const dCust = Math.hypot(this.player.pos.x - this.delivery.activeSpot.x, this.player.pos.z - this.delivery.activeSpot.z);
        if (dCust < 18) this.delivery.takeFromScooter(this.player, this.scooter);
      }
    } else {
      const dist = Math.hypot(this.player.pos.x - this.scooter.pos.x, this.player.pos.z - this.scooter.pos.z);
      if (dist < 3.2) {
        if (this.player.carryingPizza) this.delivery.loadOntoScooter(this.player, this.scooter);
        this.player.pistolEquipped = false;
        this.player.pistolView.group.visible = false;
        this.isRiding = true;
        this.scooter.riderLookYaw = 0;
        this.scooter.riderLookPitch = -0.07;
        this.audio.playScooterMount();
      }
    }
  }

  _handleFire() {
    if (!this.ready || this.isRiding || this.paused || this.gameOver || this.cutscene.active) return;
    this.player.firePistol((origin, dir) => {
      let hitAny = false;
      const checkHumanHit = (human) => {
        if (!human || human.ragdoll) return false;
        _hitTarget.copy(human.root.position);
        _hitTarget.y += 1.15;
        _hitToTarget.subVectors(_hitTarget, origin);
        const proj = _hitToTarget.dot(dir);
        if (proj < 0.5 || proj > 48) return false;
        _hitClosest.copy(origin).addScaledVector(dir, proj);
        return _hitClosest.distanceTo(_hitTarget) < 0.72;
      };

      if (this.delivery.customerNpc && checkHumanHit(this.delivery.customerNpc)) {
        this.delivery.handleCustomerShot(dir, this.city.colliders);
        hitAny = true;
      }

      if (!hitAny) {
        for (let i = 0; i < this.worldAgents.pedestrians.length; i++) {
          const ped = this.worldAgents.pedestrians[i];
          if (checkHumanHit(ped.human)) {
            const pp = ped.human.root.position;
            const gY = isOnRoad(pp.x, pp.z, 0.0) ? 0.0 : FOOTPATH_Y;
            triggerHumanRagdoll(ped.human, dir, 5.2, gY);
            break;
          }
        }
      }

      this.worldAgents.alertGunshot(this.player.pos, 38);

      const distPolice = Math.hypot(
        this.player.pos.x - this.city.policeStationPos.x,
        this.player.pos.z - this.city.policeStationPos.z
      );
      if (distPolice < 55) {
        this.hud.showAlert('POLICE WARNING — WEAPON DISCHARGED NEAR PRECINCT!', 'danger', 3.6);
      }
    });
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _fillObjectiveText(out) {
    if (this.horror.active) {
      out.objTitle = "ESCAPE TO MARCO'S PIZZA SHOP";
      out.objSub = 'Reach the lit Safe Zone interior before it catches you!';
      return;
    }
    const spot = this.delivery.activeSpot;
    switch (this.delivery.phase) {
      case 'PICKUP_READY':
        out.objTitle = "ENTER MARCO'S PIZZA SHOP";
        out.objSub = `Order #${this.delivery.orderNumber} ready at counter -> ${spot.name}`;
        break;
      case 'LOAD_SCOOTER':
        out.objTitle = 'LOAD PIZZA ONTO SCOOTER';
        out.objSub = 'Walk outside to your parked scooter and place pizza on the rear rack';
        break;
      case 'DELIVERING':
        out.objTitle = `DELIVER TO ${spot.name.toUpperCase()}`;
        out.objSub = `${spot.district} — Beat the timer before sunset turns dark`;
        break;
      case 'NON_PAYER_CONFRONT':
        out.objTitle = 'CUSTOMER REFUSED TO PAY';
        out.objSub = 'Walk away or equip your pistol to recover the cash';
        break;
      case 'RETURN_TO_SHOP':
        out.objTitle = "RETURN TO MARCO'S PIZZA SHOP";
        out.objSub = 'Talk to Marco at the counter for your next delivery';
        break;
      default:
        out.objTitle = 'LAST DELIVERY';
        out.objSub = '';
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.ready) return;

    if (!this.paused && !this.gameOver) {
      this.elapsed += dt;
      const input = this.hud.getCombinedInput(_inputScratch);

      // Animate hinged Pizza Shop glass door
      const shop = this.city.pizzaShop;
      const targetDoorAngle = shop.doorOpen ? -Math.PI * 0.52 : 0;
      shop.doorAngle = THREE.MathUtils.lerp(shop.doorAngle, targetDoorAngle, Math.min(1, dt * 8));
      shop.doorPivot.rotation.y = shop.doorAngle;

      const activePos = this._getActivePos();
      this.cutscene.checkCrossing(activePos, dt);
      const inCutscene = this.cutscene.update(dt, this.camera);

      if (!inCutscene) {
        if (this.isRiding) {
          this.scooter.update(dt, input, true, this.vehicleColliders, (impact) => {
            this.delivery.recordCollision(impact);
          });
          this.scooter.applyRiderCamera(this.camera, dt);
          this.player.pos.copy(this.scooter.pos);
          this.player.yaw = this.scooter.yaw;
        } else {
          this.scooter.update(dt, _idleInput, false, this.vehicleColliders);
          this.player.update(dt, input.moveX, input.moveY, input.sprint, this.playerColliders);
        }

        updateKnockbackProps(
          this.city.knockbackProps,
          dt,
          this._getActivePos(),
          this.isRiding ? this.scooter.vel : this.player.vel,
          this.isRiding ? 0.78 : 0.44,
          (spd) => this.audio.playCrash(spd)
        );
      }

      const pPos = this._getActivePos();

      // Keep Sunset Sky Dome & tight +-32m Shadow Frustum centered smoothly on player
      this.skyDome.mesh.position.copy(this.camera.position);
      this.sunLight.position.set(pPos.x - 68, 40, pPos.z - 52);
      this.sunLight.target.position.set(pPos.x, 0, pPos.z);
      this.sunLight.target.updateMatrixWorld();

      if (this.sunFlare) {
        this.sunFlare.position.set(pPos.x - 175, 58, pPos.z - 135);
        this.sunFlare.material.opacity = this.horror.active ? 0.08 : 0.62;
      }
      if (this.dustMotes) {
        this.dustMotes.position.set(pPos.x, Math.sin(this.elapsed * 0.45) * 0.25, pPos.z);
        this.dustMotes.rotation.y = this.elapsed * 0.02;
        this.dustMotes.visible = !this.horror.active;
      }

      this.worldAgents.update(
        dt,
        pPos,
        this.scooter.pos,
        Math.abs(this.scooter.speed),
        this.city.parkedVehicles,
        this.elapsed,
        this.city.colliders,
        this._getActiveYaw()
      );

      this.delivery.update(
        dt,
        inCutscene,
        this.horror.active,
        this.scooter.pos,
        pPos,
        this.city.colliders,
        () => this.horror.startHunt(pPos, this._getActiveYaw())
      );

      this.horror.update(dt, this.elapsed, inCutscene, pPos, this.isRiding, this.camera);

      const ctxAct = this._getCurrentContextAction();
      const distScooter = Math.hypot(this.player.pos.x - this.scooter.pos.x, this.player.pos.z - this.scooter.pos.z);
      let crosshairState = 'default';
      if (ctxAct) crosshairState = 'interact';
      else if (this.player.pistolEquipped && !this.isRiding) crosshairState = 'target';

      this.hud.setRidingMode(this.isRiding, this.player.pistolEquipped);
      this.hud.setContextButtons(ctxAct ? ctxAct.label : null, this.isRiding || distScooter < 3.2, crosshairState);

      this._fillObjectiveText(_hudState);
      let sumR = 0;
      for (let i = 0; i < this.delivery.totalRatings.length; i++) sumR += this.delivery.totalRatings[i];
      _hudState.avgRating = this.delivery.totalRatings.length > 0 ? sumR / this.delivery.totalRatings.length : 5.0;
      _hudState.timer = this.delivery.timer;
      _hudState.horrorActive = this.horror.active;
      _hudState.cash = this.delivery.cash;
      _hudState.playerPos = pPos;
      _hudState.cameraYaw = this._getActiveYaw();
      _hudState.waypoint = this.horror.active
        ? this.city.pizzaShop.doorPos
        : this.delivery.getActiveWaypoint(this.scooter.pos);
      _hudState.pizzaShopPos = this.city.pizzaShop.center;
      _hudState.policePos = this.city.policeStationPos;
      _hudState.stalkerPos = this.horror.active ? this.horror.stalkerPos : null;
      _hudState.stalkerDist = this.horror.getDistanceTo(pPos);
      _hudState.isRiding = this.isRiding;
      _hudState.stamina = this.player.stamina;

      this.hud.update(dt, _hudState);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new LastDeliveryGame();
