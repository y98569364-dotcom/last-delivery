import * as THREE from 'three';
import { createTextureBank } from './core/textures.js';
import {
  createScooterModel,
  createFirstPersonPizzaHands,
  createPistolViewmodel,
  createStalkerModel,
  triggerHumanRagdoll,
} from './core/models.js';
import { buildCity } from './world/cityBuilder.js';
import { TrafficAndCrowd } from './world/trafficAndCrowd.js';
import { updateKnockbackProps } from './physics/collision.js';
import { ScooterPhysics } from './physics/scooterPhysics.js';
import { PlayerController } from './physics/playerController.js';
import { DeliverySystem } from './game/deliverySystem.js';
import { HorrorSystem } from './game/horrorSystem.js';
import { DistrictCutscene } from './game/cutscene.js';
import { AudioManager } from './audio/audioManager.js';
import { HudController } from './ui/hud.js';

class LastDeliveryGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.started = false;
    this.paused = true;
    this.gameOver = false;
    this.isRiding = false;
    this.elapsed = 0;
    this.lastTime = performance.now();

    this._initRendererAndScene();
    this._initSystems();
    this._bindResize();
    this._loop(performance.now());
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.normalSky = new THREE.Color(0x526b86);
    this.horrorSky = new THREE.Color(0x14080e);
    this.scene.background = this.normalSky.clone();
    this.scene.fog = new THREE.FogExp2(this.normalSky.getHex(), 0.0046);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 340);
    this.scene.add(this.camera);

    // Procedural PBR Textures + PMREM Environment Maps
    this.textures = createTextureBank(this.renderer);
    this.normalEnvRT = this.textures.createEnvironment(0);
    this.horrorEnvRT = this.textures.createEnvironment(1);
    this.scene.environment = this.normalEnvRT.texture;

    // Grounded golden-dusk lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xa8c2dc, 0x453d36, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdcb8, 2.1);
    this.sunLight.position.set(85, 115, 65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
  }

  _initSystems() {
    this.audio = new AudioManager();

    // Build 2-district open city with landmarks, hinged Pizza Shop door, and strict curb poles
    this.city = buildCity(this.scene, this.textures);
    this.dynamicColliders = [];
    this.allColliders = [...this.city.colliders];

    // HUD & Input
    this.hud = new HudController({
      onStartGame: () => {
        this.audio.unlock();
        this.started = true;
        this.paused = false;
      },
      onLookDelta: (dx, dy) => {
        if (this.paused || this.gameOver || this.cutscene.active) return;
        this.player.applyLookDelta(dx, dy, this.isRiding, this.scooter);
      },
      onInteract: () => this._handleInteract(),
      onMountToggle: () => this._handleMountToggle(),
      onHorn: () => {
        if (this.isRiding && !this.paused) this.audio.playHorn();
      },
      onPistolToggle: () => {
        if (this.isRiding || this.paused || this.gameOver) return;
        this.player.togglePistol();
      },
      onFire: () => this._handleFire(),
      onToggleSettings: (forceState) => {
        if (!this.started || this.gameOver) return;
        this.paused = typeof forceState === 'boolean' ? forceState : !this.paused;
        this.hud.setSettingsVisible(this.paused);
      },
      onRestart: () => this._restartGame(),
      onSkipCutscene: () => this.cutscene.skip(),
      onSensitivityChange: (v) => this.player.setLookSensitivity(v),
      onVolumeChange: (ch, v) => this.audio.setVolume(ch, v),
      onQualityChange: (mode) => this._setGraphicsQuality(mode),
      onTriggerHorrorTest: () => {
        if (this.started && !this.gameOver) {
          this.horror.startHunt(this._getActivePos(), this._getActiveYaw());
        }
      },
    });

    const onSubtitle = (speaker, text, mood) => {
      this.hud.showSubtitle(speaker, text);
      this.audio.playDialogueCue(mood);
    };
    const onAlert = (text, variant, dur) => this.hud.showAlert(text, variant, dur);

    // Scooter + First-Person Player Controller
    this.scooterModel = createScooterModel(this.textures);
    this.scene.add(this.scooterModel.root);
    this.scooter = new ScooterPhysics(this.scooterModel, this.textures, this.city.scooterSpawn, this.audio);

    this.pizzaHands = createFirstPersonPizzaHands(this.textures);
    this.pistolView = createPistolViewmodel();
    this.player = new PlayerController(this.camera, this.pizzaHands, this.pistolView, this.audio);
    this.player.reset(this.city.playerSpawn);

    // Traffic & Reactive Pedestrians
    this.worldAgents = new TrafficAndCrowd(this.scene, this.textures, this.dynamicColliders, onSubtitle);
    this.allColliders = [...this.city.colliders, ...this.dynamicColliders];

    // Delivery System
    this.delivery = new DeliverySystem(this.scene, this.textures, this.city, this.audio, onSubtitle, onAlert);

    // Supernatural Horror Hunt
    this.stalkerModel = createStalkerModel();
    this.scene.add(this.stalkerModel.root);
    this.horror = new HorrorSystem(
      this.scene,
      this.stalkerModel,
      this.city,
      {
        sun: this.sunLight,
        hemi: this.hemiLight,
        normalSky: this.normalSky,
        horrorSky: this.horrorSky,
        normalEnv: this.normalEnvRT.texture,
        horrorEnv: this.horrorEnvRT.texture,
      },
      this.audio,
      onAlert,
      () => {
        // Survived hunt inside Marco's Pizza Shop -> reset for next order
        this.delivery.startNewOrder(true);
      },
      () => {
        // Caught by stalker -> Game Over
        this.gameOver = true;
        this.paused = true;
        this.hud.showGameOver(this.delivery.completedDeliveries, this.delivery.cash);
      }
    );

    // District Transition Cutscenes
    this.cutscene = new DistrictCutscene(this.audio, this.hud);
  }

  _setGraphicsQuality(mode) {
    if (mode === 'balanced') {
      this.renderer.setPixelRatio(1.0);
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.shadowMap.enabled = true;
    }
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _restartGame() {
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

    // 1. Hinged Pizza Shop Glass Door
    const dDoor = Math.hypot(p.x - shop.doorPos.x, p.z - shop.doorPos.z);
    if (dDoor < 2.8) {
      return { id: 'door', label: shop.doorOpen ? 'CLOSE DOOR' : 'OPEN DOOR' };
    }

    // 2. Pizza Shop Counter (Pick up order OR start next order on return)
    const dCounter = Math.hypot(p.x - shop.counterPos.x, p.z - shop.counterPos.z);
    if (dCounter < 2.8) {
      if (this.delivery.phase === 'PICKUP_READY') {
        return { id: 'pickup_pizza', label: 'PICK UP PIZZA' };
      }
      if (this.delivery.phase === 'RETURN_TO_SHOP') {
        return { id: 'next_order', label: 'TALK TO MARCO' };
      }
    }

    // 3. Scooter Rear Delivery Rack (Load or Take Pizza)
    const dScooter = Math.hypot(p.x - this.scooter.pos.x, p.z - this.scooter.pos.z);
    if (dScooter < 3.0) {
      if (this.player.carryingPizza) {
        return { id: 'load_scooter', label: 'PLACE PIZZA ON RACK' };
      }
      if (this.delivery.pizzaOnScooter && this.delivery.phase === 'DELIVERING') {
        return { id: 'take_scooter', label: 'TAKE PIZZA FROM RACK' };
      }
    }

    // 4. Dropped Cash Bundle
    if (this.delivery.cashDrop) {
      const cp = this.delivery.cashDrop.mesh.position;
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 2.6) {
        return { id: 'pickup_cash', label: 'PICK UP CASH ($28)' };
      }
    }

    // 5. Customer Handoff
    if (this.delivery.customerNpc && !this.delivery.customerNpc.ragdoll) {
      const cp = this.delivery.customerNpc.root.position;
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 3.1 && this.delivery.phase === 'DELIVERING' && this.player.carryingPizza) {
        return { id: 'handoff', label: 'DELIVER PIZZA' };
      }
    }

    return null;
  }

  _handleInteract() {
    if (this.paused || this.gameOver || this.cutscene.active) return;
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
    if (this.paused || this.gameOver || this.cutscene.active) return;

    if (this.isRiding) {
      // Dismount safely beside the scooter (left side)
      this.isRiding = false;
      const sideX = Math.cos(this.scooter.yaw) * -1.25;
      const sideZ = -Math.sin(this.scooter.yaw) * -1.25;
      this.player.pos.set(this.scooter.pos.x + sideX, this.scooter.pos.y, this.scooter.pos.z + sideZ);
      this.player.yaw = this.scooter.yaw;
      this.player.pitch = 0;
      this.audio.updateScooterAudio(false, 0, 0, false);

      // Convenience: if dismounting right near customer with pizza on rack, auto-grab pizza into hands!
      if (this.delivery.pizzaOnScooter && this.delivery.activeSpot) {
        const dCust = Math.hypot(this.player.pos.x - this.delivery.activeSpot.x, this.player.pos.z - this.delivery.activeSpot.z);
        if (dCust < 18) {
          this.delivery.takeFromScooter(this.player, this.scooter);
        }
      }
    } else {
      const dist = Math.hypot(this.player.pos.x - this.scooter.pos.x, this.player.pos.z - this.scooter.pos.z);
      if (dist < 3.2) {
        // If carrying pizza when mounting, neatly stow it onto rear delivery box rack!
        if (this.player.carryingPizza) {
          this.delivery.loadOntoScooter(this.player, this.scooter);
        }
        this.player.pistolEquipped = false;
        this.player.pistolView.group.visible = false;
        this.isRiding = true;
        this.scooter.riderLookYaw = 0;
        this.scooter.riderLookPitch = -0.06;
      }
    }
  }

  _handleFire() {
    if (this.isRiding || this.paused || this.gameOver || this.cutscene.active) return;
    this.player.firePistol((origin, dir) => {
      // Check hit against customer NPC first
      let hitAny = false;
      const checkHumanHit = (human) => {
        if (!human || human.ragdoll) return false;
        const target = human.root.position.clone().add(new THREE.Vector3(0, 1.15, 0));
        const toTarget = target.sub(origin);
        const proj = toTarget.dot(dir);
        if (proj < 0.5 || proj > 48) return false;
        const closest = origin.clone().addScaledVector(dir, proj);
        const perpDist = closest.distanceTo(human.root.position.clone().add(new THREE.Vector3(0, 1.15, 0)));
        return perpDist < 0.72;
      };

      if (this.delivery.customerNpc && checkHumanHit(this.delivery.customerNpc)) {
        this.delivery.handleCustomerShot(dir);
        hitAny = true;
      }

      if (!hitAny) {
        for (const ped of this.worldAgents.pedestrians) {
          if (checkHumanHit(ped.human)) {
            triggerHumanRagdoll(ped.human, dir, 6.8);
            break;
          }
        }
      }

      // Nearby pedestrians gasp & flee
      this.worldAgents.alertGunshot(this.player.pos, 38);

      // Firing near Police Station triggers brief Police Warning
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

  _getObjectiveText() {
    if (this.horror.active) {
      return {
        title: 'ESCAPE TO MARCO\'S PIZZA SHOP',
        sub: 'Reach the lit Safe Zone interior before it catches you!',
      };
    }
    const spot = this.delivery.activeSpot;
    switch (this.delivery.phase) {
      case 'PICKUP_READY':
        return {
          title: "ENTER MARCO'S PIZZA SHOP",
          sub: `Order #${this.delivery.orderNumber} ready at counter -> ${spot.name}`,
        };
      case 'LOAD_SCOOTER':
        return {
          title: 'LOAD PIZZA ONTO SCOOTER',
          sub: 'Walk outside to your parked scooter and place pizza on the rear rack',
        };
      case 'DELIVERING':
        return {
          title: `DELIVER TO ${spot.name.toUpperCase()}`,
          sub: `${spot.district} — Ride carefully and beat the timer`,
        };
      case 'NON_PAYER_CONFRONT':
        return {
          title: 'CUSTOMER REFUSED TO PAY',
          sub: 'Walk away or equip your pistol to recover the cash',
        };
      case 'RETURN_TO_SHOP':
        return {
          title: "RETURN TO MARCO'S PIZZA SHOP",
          sub: 'Talk to Marco at the counter for your next delivery',
        };
      default:
        return { title: 'LAST DELIVERY', sub: '' };
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused && !this.gameOver) {
      this.elapsed += dt;
      const input = this.hud.getCombinedInput();

      // Smoothly animate hinged Pizza Shop glass door
      const shop = this.city.pizzaShop;
      const targetDoorAngle = shop.doorOpen ? -Math.PI * 0.52 : 0;
      shop.doorAngle = THREE.MathUtils.lerp(shop.doorAngle, targetDoorAngle, Math.min(1, dt * 8));
      shop.doorPivot.rotation.y = shop.doorAngle;

      // District Transition Cutscene check
      const activePos = this._getActivePos();
      this.cutscene.checkCrossing(activePos, dt);
      const inCutscene = this.cutscene.update(dt, this.camera);

      // Update vehicle / player physics (paused safely during district cutscene)
      if (!inCutscene) {
        if (this.isRiding) {
          this.scooter.update(dt, input, true, this.allColliders, (impact) => {
            this.delivery.recordCollision(impact);
          });
          this.scooter.applyRiderCamera(this.camera, dt);
          this.player.pos.copy(this.scooter.pos);
          this.player.yaw = this.scooter.yaw;
        } else {
          this.scooter.update(dt, { throttle: 0, brake: 0, steer: 0 }, false, this.allColliders);
          this.player.update(dt, { x: input.moveX, y: input.moveY }, input.sprint, this.allColliders);
        }

        // Knockback small props (cones, boxes, trash bins)
        updateKnockbackProps(
          this.city.knockbackProps,
          dt,
          this._getActivePos(),
          this.isRiding ? this.scooter.vel : this.player.vel,
          this.isRiding ? 0.78 : 0.48,
          (spd) => this.audio.playCrash(spd)
        );
      }

      // Keep directional shadow frustum centered near player for crisp mobile shadows
      const pPos = this._getActivePos();
      this.sunLight.position.set(pPos.x + 60, 110, pPos.z + 50);
      this.sunLight.target.position.set(pPos.x, 0, pPos.z);
      this.sunLight.target.updateMatrixWorld();

      // Traffic & Interactive Pedestrians
      this.worldAgents.update(
        dt,
        pPos,
        this.scooter.pos,
        Math.abs(this.scooter.speed),
        this.city.parkedVehicles,
        this.elapsed
      );

      // Delivery System
      this.delivery.update(
        dt,
        inCutscene,
        this.horror.active,
        this.scooter.pos,
        pPos,
        () => this.horror.startHunt(pPos, this._getActiveYaw())
      );

      // Supernatural Horror Hunt
      this.horror.update(dt, this.elapsed, inCutscene, pPos, this.isRiding, this.camera);

      // Contextual HUD buttons & Crosshair state
      const ctxAct = this._getCurrentContextAction();
      const distScooter = Math.hypot(this.player.pos.x - this.scooter.pos.x, this.player.pos.z - this.scooter.pos.z);
      let crosshairState = 'default';
      if (ctxAct) crosshairState = 'interact';
      else if (this.player.pistolEquipped && !this.isRiding) crosshairState = 'target';

      this.hud.setRidingMode(this.isRiding, this.player.pistolEquipped);
      this.hud.setContextButtons({
        interactText: ctxAct ? ctxAct.label : null,
        showMount: this.isRiding || distScooter < 3.2,
        crosshairState,
      });

      const obj = this._getObjectiveText();
      const avgRating = this.delivery.totalRatings.length > 0
        ? this.delivery.totalRatings.reduce((a, b) => a + b, 0) / this.delivery.totalRatings.length
        : 5.0;

      this.hud.update(dt, {
        objTitle: obj.title,
        objSub: obj.sub,
        timer: this.delivery.timer,
        horrorActive: this.horror.active,
        cash: this.delivery.cash,
        avgRating,
        playerPos: pPos,
        cameraYaw: this._getActiveYaw(),
        waypoint: this.horror.active
          ? this.city.pizzaShop.doorPos
          : this.delivery.getActiveWaypoint(this.scooter.pos),
        pizzaShopPos: this.city.pizzaShop.center,
        policePos: this.city.policeStationPos,
        stalkerPos: this.horror.active ? this.horror.stalkerPos : null,
        stalkerDist: this.horror.getDistanceTo(pPos),
        isRiding: this.isRiding,
        stamina: this.player.stamina,
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new LastDeliveryGame();
