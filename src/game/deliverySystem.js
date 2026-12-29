import * as THREE from 'three';
import { createHumanModel, animateHuman, triggerHumanRagdoll } from '../core/models.js';
import { FOOTPATH_Y } from '../world/cityBuilder.js';

const CUSTOMER_HAPPY = [
  'Still piping hot! Here is a solid tip, kid.',
  'Right on time! Best pizza in the city.',
  'Five stars from me. Drive safe out there!',
];
const CUSTOMER_LATE = [
  'Took you long enough. It is barely warm.',
  'Next time try not to take the scenic route.',
  'Here is the exact amount. No tip today.',
];
const CUSTOMER_NON_PAYER = [
  'Thanks for the free meal, kid. Beat it!',
  'I am not paying a dime for this. Get lost!',
  'What are you gonna do about it? Scram!',
];
const DELIVERY_BOY_REACTIONS = {
  pickup: [
    'Got it, Marco. I will get this there hot.',
    'On my way! Scooter is warmed up outside.',
  ],
  good: [
    'Nice! Another clean delivery in the books.',
    'Five-star pace. Time to head back to Marco.',
  ],
  nonPayer: [
    'Hey! You cannot just take the pizza and walk off!',
    'Seriously?! Marco is gonna take that out of my pay!',
  ],
  cashRecovered: [
    'Got the money back. Time to get out of here.',
    'Should have just paid for the pizza, pal.',
  ],
};
const OWNER_REACTIONS = {
  greeting: 'Order is hot on the counter! Grab it and get rolling before it goes cold.',
  goodReturn: 'Five-star work! Customers love you. Next order is already up!',
  avgReturn: 'Not bad, kid. Keep it off the curbs next run. New order is ready!',
  horrorReturn: 'You look like you saw a ghost out there! Catch your breath inside—you are safe here.',
};

/**
 * Core Delivery State Machine:
 * - PICKUP_READY: Enter Marco's Pizza Shop, pick up pizza from counter
 * - LOAD_SCOOTER: Place pizza on rear scooter rack (or carry) & mount scooter
 * - DELIVERING: Ride to customer spot before distance-scaled timer hits 0:00
 * - NON_PAYER_CONFRONT: ~30% chance customer refuses to pay -> banner + optional pistol confrontation
 * - RETURN_TO_SHOP: Return to Marco's Pizza Shop for Shop Owner reaction & next order
 */
export class DeliverySystem {
  constructor(scene, textures, cityData, audio, onSubtitle, onAlert) {
    this.scene = scene;
    this.textures = textures;
    this.cityData = cityData;
    this.audio = audio;
    this.onSubtitle = onSubtitle;
    this.onAlert = onAlert;

    this.phase = 'PICKUP_READY';
    this.orderNumber = 0;
    this.completedDeliveries = 0;
    this.cash = 25;
    this.lastRating = 5;
    this.totalRatings = [];
    this.deliveryCollisions = 0;

    this.activeSpot = null;
    this.timer = 0;
    this.maxTimer = 90;
    this.isNonPayerOrder = false;
    this.nonPayerTriggeredCount = 0;

    this.customerNpc = null;
    this.cashDrop = null;
    this.pizzaOnScooter = false;

    // Subtle 3D world beacon ring at active destination
    const ringGeo = new THREE.RingGeometry(0.85, 1.15, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf2b84b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.beaconRing = new THREE.Mesh(ringGeo, ringMat);
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = FOOTPATH_Y + 0.05;
    this.scene.add(this.beaconRing);

    this.startNewOrder(false);
  }

  reset() {
    this._clearCustomerAndCash();
    this.orderNumber = 0;
    this.completedDeliveries = 0;
    this.cash = 25;
    this.lastRating = 5;
    this.totalRatings = [];
    this.deliveryCollisions = 0;
    this.nonPayerTriggeredCount = 0;
    this.pizzaOnScooter = false;
    this.startNewOrder(false);
  }

  _clearCustomerAndCash() {
    if (this.customerNpc) {
      this.scene.remove(this.customerNpc.root);
      this.customerNpc = null;
    }
    if (this.cashDrop) {
      this.scene.remove(this.cashDrop.mesh);
      this.cashDrop = null;
    }
  }

  startNewOrder(survivedHorror = false) {
    this._clearCustomerAndCash();
    this.orderNumber += 1;
    this.phase = 'PICKUP_READY';
    this.pizzaOnScooter = false;
    this.deliveryCollisions = 0;
    this.cityData.pizzaShop.counterPizza.visible = true;

    const spots = this.cityData.deliverySpots;
    // Pick a varied spot (alternate Old Town and Northview City cleanly)
    const pool = this.orderNumber === 1
      ? spots.filter((s) => s.district === 'Old Town')
      : spots;
    this.activeSpot = pool[Math.floor(Math.random() * pool.length)];

    // Distance-scaled timer (generous enough to be fair, tense enough to matter)
    const dist = Math.hypot(
      this.activeSpot.x - this.cityData.pizzaShop.doorPos.x,
      this.activeSpot.z - this.cityData.pizzaShop.doorPos.z
    );
    this.maxTimer = Math.round(Math.max(58, Math.min(155, 36 + dist * 0.42)));
    this.timer = this.maxTimer;

    // ~30% chance of non-paying customer (higher at shady spots; guaranteed once by order #3 if not seen yet)
    const baseProb = this.activeSpot.shady ? 0.55 : 0.28;
    const forceFirst = this.orderNumber === 3 && this.nonPayerTriggeredCount === 0;
    this.isNonPayerOrder = forceFirst || Math.random() < baseProb;

    // Spawn waiting customer NPC at destination doorway
    this.customerNpc = createHumanModel(this.textures, {
      shirtColor: this.isNonPayerOrder ? 0x262930 : undefined,
    });
    this.customerNpc.root.position.set(this.activeSpot.x, FOOTPATH_Y, this.activeSpot.z);
    this.customerNpc.root.rotation.y = this.activeSpot.facingYaw;
    this.scene.add(this.customerNpc.root);

    this.beaconRing.position.set(
      this.cityData.pizzaShop.counterPos.x,
      FOOTPATH_Y + 0.06,
      this.cityData.pizzaShop.counterPos.z
    );
    this.beaconRing.visible = true;

    if (survivedHorror) {
      this.onSubtitle('Marco (Shop Owner)', OWNER_REACTIONS.horrorReturn, 'neutral');
    } else if (this.orderNumber === 1) {
      this.onSubtitle('Marco (Shop Owner)', OWNER_REACTIONS.greeting, 'happy');
    } else {
      const msg = this.lastRating >= 4 ? OWNER_REACTIONS.goodReturn : OWNER_REACTIONS.avgReturn;
      this.onSubtitle('Marco (Shop Owner)', msg, this.lastRating >= 4 ? 'happy' : 'neutral');
    }
  }

  recordCollision(impactSpeed) {
    if (this.phase === 'DELIVERING' && impactSpeed > 3.2) {
      this.deliveryCollisions += 1;
    }
  }

  getActiveWaypoint(scooterPos) {
    if (this.phase === 'PICKUP_READY') return this.cityData.pizzaShop.counterPos;
    if (this.phase === 'LOAD_SCOOTER') return scooterPos;
    if (this.phase === 'DELIVERING' || this.phase === 'NON_PAYER_CONFRONT') {
      return new THREE.Vector3(this.activeSpot.x, FOOTPATH_Y, this.activeSpot.z);
    }
    if (this.phase === 'RETURN_TO_SHOP') return this.cityData.pizzaShop.counterPos;
    return this.cityData.pizzaShop.doorPos;
  }

  pickupFromCounter(player) {
    if (this.phase !== 'PICKUP_READY') return false;
    this.cityData.pizzaShop.counterPizza.visible = false;
    player.setCarryingPizza(true);
    this.phase = 'LOAD_SCOOTER';
    this.audio.playPickup('pizza');
    const line = DELIVERY_BOY_REACTIONS.pickup[Math.floor(Math.random() * DELIVERY_BOY_REACTIONS.pickup.length)];
    this.onSubtitle('You', line, 'neutral');
    return true;
  }

  loadOntoScooter(player, scooter) {
    if (!player.carryingPizza) return false;
    player.setCarryingPizza(false);
    scooter.setPizzaOnRack(true);
    this.pizzaOnScooter = true;
    if (this.phase === 'LOAD_SCOOTER') this.phase = 'DELIVERING';
    this.audio.playPickup('pizza');
    return true;
  }

  takeFromScooter(player, scooter) {
    if (!this.pizzaOnScooter) return false;
    scooter.setPizzaOnRack(false);
    this.pizzaOnScooter = false;
    player.setCarryingPizza(true);
    this.audio.playPickup('pizza');
    return true;
  }

  handoffToCustomer(player) {
    if (this.phase !== 'DELIVERING' || !player.carryingPizza) return false;
    player.setCarryingPizza(false);
    this.audio.playPickup('pizza');

    // Calculate 1-5 Star Rating based on punctuality & collisions
    const timeRatio = this.timer / Math.max(1, this.maxTimer);
    let stars = 5;
    if (timeRatio < 0.20) stars -= 2;
    else if (timeRatio < 0.42) stars -= 1;
    stars -= Math.min(2, Math.floor(this.deliveryCollisions / 2));
    this.lastRating = Math.max(1, Math.min(5, stars));
    this.totalRatings.push(this.lastRating);

    if (this.isNonPayerOrder) {
      this.nonPayerTriggeredCount += 1;
      this.phase = 'NON_PAYER_CONFRONT';
      const rude = CUSTOMER_NON_PAYER[Math.floor(Math.random() * CUSTOMER_NON_PAYER.length)];
      this.onAlert('HE IS NOT GIVING MONEY!', 'danger', 4.5);
      this.onSubtitle('Customer', rude, 'angry');
      setTimeout(() => {
        if (this.phase === 'NON_PAYER_CONFRONT') {
          const react = DELIVERY_BOY_REACTIONS.nonPayer[Math.floor(Math.random() * DELIVERY_BOY_REACTIONS.nonPayer.length)];
          this.onSubtitle('You', react, 'angry');
        }
      }, 2400);
      return true;
    }

    // Standard paid delivery
    const payout = 14 + this.lastRating * 3;
    this.cash += payout;
    this.completedDeliveries += 1;
    this.phase = 'RETURN_TO_SHOP';
    this.audio.playPickup('cash');

    const line = this.lastRating >= 4
      ? CUSTOMER_HAPPY[Math.floor(Math.random() * CUSTOMER_HAPPY.length)]
      : CUSTOMER_LATE[Math.floor(Math.random() * CUSTOMER_LATE.length)];
    this.onSubtitle(`Customer (${this.lastRating} Star)`, line, this.lastRating >= 4 ? 'happy' : 'angry');
    this.onAlert(`DELIVERED! +$${payout} (${this.lastRating}/5 STARS)`, 'success', 3.2);
    return true;
  }

  /**
   * Called when the player shoots the non-paying customer (or any shot customer).
   * Applies directional knockback + articulated ragdoll collapse + spawns collectible cash!
   */
  handleCustomerShot(bulletDir) {
    if (!this.customerNpc || this.customerNpc.ragdoll) return false;
    triggerHumanRagdoll(this.customerNpc, bulletDir, 7.2);

    // Drop collectible cash bundle beside the collapsed NPC
    if (this.phase === 'NON_PAYER_CONFRONT' && !this.cashDrop) {
      const cashMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.08, 0.18),
        new THREE.MeshStandardMaterial({
          color: 0x3b8c47,
          emissive: 0x1a4720,
          emissiveIntensity: 0.55,
          roughness: 0.6,
        })
      );
      const pos = this.customerNpc.root.position;
      cashMesh.position.set(pos.x + bulletDir.x * 0.6, FOOTPATH_Y + 0.06, pos.z + bulletDir.z * 0.6);
      this.scene.add(cashMesh);
      this.cashDrop = { mesh: cashMesh, amount: 28 };
      this.onAlert('CASH DROPPED! PICK IT UP', 'warning', 3.0);
    }
    return true;
  }

  pickupCashDrop() {
    if (!this.cashDrop) return false;
    this.cash += this.cashDrop.amount;
    this.completedDeliveries += 1;
    this.scene.remove(this.cashDrop.mesh);
    this.cashDrop = null;
    this.phase = 'RETURN_TO_SHOP';
    this.audio.playPickup('cash');
    const line = DELIVERY_BOY_REACTIONS.cashRecovered[Math.floor(Math.random() * DELIVERY_BOY_REACTIONS.cashRecovered.length)];
    this.onSubtitle('You', line, 'neutral');
    this.onAlert('RECOVERED $28 — RETURN TO PIZZA SHOP', 'success', 3.0);
    return true;
  }

  update(dt, paused, horrorActive, scooterPos, playerPos, onTimerExpired) {
    // Animate customer NPC (talk/idle or ragdoll collapse)
    if (this.customerNpc) {
      if (this.customerNpc.ragdoll) {
        animateHuman(this.customerNpc, dt, 'ragdoll');
      } else {
        const dPlayer = Math.hypot(
          playerPos.x - this.customerNpc.root.position.x,
          playerPos.z - this.customerNpc.root.position.z
        );
        animateHuman(this.customerNpc, dt, dPlayer < 4.5 ? 'talk' : 'idle');
      }
    }

    // Animate Shop Owner Marco
    animateHuman(this.cityData.pizzaShop.owner, dt, 'idle');

    // Spin cash drop subtly
    if (this.cashDrop) {
      this.cashDrop.mesh.rotation.y += dt * 2.2;
    }

    // Update world beacon ring position
    const wp = horrorActive ? this.cityData.pizzaShop.doorPos : this.getActiveWaypoint(scooterPos);
    this.beaconRing.position.set(wp.x, FOOTPATH_Y + 0.06, wp.z);
    this.beaconRing.material.color.setHex(horrorActive ? 0x45d182 : 0xf2b84b);
    const pulse = 1.0 + Math.sin(performance.now() * 0.005) * 0.14;
    this.beaconRing.scale.set(pulse, pulse, 1);

    // If player walked away from non-payer (> 28m away), smoothly transition to RETURN_TO_SHOP
    if (this.phase === 'NON_PAYER_CONFRONT' && !this.cashDrop) {
      const distCust = Math.hypot(playerPos.x - this.activeSpot.x, playerPos.z - this.activeSpot.z);
      if (distCust > 28) {
        this.phase = 'RETURN_TO_SHOP';
        this.onSubtitle('You', 'Forget it. Heading back to Marco.', 'neutral');
      }
    }

    // Countdown delivery timer during active delivery phases
    if (!paused && !horrorActive && (this.phase === 'LOAD_SCOOTER' || this.phase === 'DELIVERING')) {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer <= 0) {
        if (onTimerExpired) onTimerExpired();
      }
    }
  }
}
