# LAST DELIVERY

Offline-ready 3D open-world pizza delivery and survival-horror mobile game built with **Three.js + Vite + Capacitor (Android)**.

## Target Device
- **OPPO A79 5G** (Android 15, MediaTek Dimensity 6020) — landscape orientation locked, tuned High/Balanced graphics modes, 100% procedural offline assets and synthesized 3D Web Audio.

## Features
- **Core Delivery Loop**: Enter Marco's Pizza Shop through its hinged glass door, pick up the order, load it onto your parked scooter's rear rack, ride across two connected city districts, and deliver for a 1–5 star rating.
- **Non-Paying Customer Encounters**: ~30% of deliveries refuse to pay, displaying `"HE IS NOT GIVING MONEY!"`. Walk away or draw your pistol to confront them with directional knockback, articulated ragdoll collapse, cash drops, fleeing bystanders, and Police Station proximity warnings.
- **Supernatural Horror Hunt**: Letting the delivery timer hit `0:00` shifts the city into an eerie dark storm and unleashes a tall stalker entity with 3D proximity horror audio and teleport bursts. Reach the lit Pizza Shop Safe Zone to survive.
- **2-District Open City**: Old Town (Pizza District) and Northview City (City Hospital, Police Station, Petrol Station, Central Park, Commercial Towers) with GTA-style district transition cutscenes and verified road/doorway pole clearance.
- **Realistic 2-Wheel Scooter Physics**: Bicycle steering geometry, dynamic banking/lean, suspension pitch/bounce, coasting inertia, progressive braking/reverse, and live first-person dashboard speedometer.
- **Android Background Audio Fix**: Dual-layer Web Audio lifecycle suspend/resume (`visibilitychange`, `pagehide`, `blur`) plus patched `MainActivity.java` `onPause`/`onResume` WebView pause/timer hooks.

## Local Development & Build
```bash
npm install
npm run dev
npm run build
```

## Android APK Build (GitHub Actions)
Push this repository to GitHub (`main` or `master`) and the pre-configured workflow `.github/workflows/build-apk.yml` will automatically compile and upload `LastDelivery-debug-apk` (`app-debug.apk`).
