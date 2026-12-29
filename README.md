# LAST DELIVERY — Version 3.0 — Living City, Turning Traffic & Studio Audio (Sunset Realism & Mobile Performance Overhaul)

Offline-ready 3D open-world pizza delivery and survival-horror mobile game built with **Three.js + Vite + Capacitor (Android)**.

## Target Device
- **OPPO A79 5G** (Android 15, MediaTek Dimensity 6020, Mali-G57 MC2 GPU) — landscape orientation locked, capped `pixelRatio` (Low `1.0` / Balanced `1.35` / High `1.5`), merged static city geometry + `InstancedMesh` street props, zero dynamic streetlamp PointLight spam, and zero per-frame GC churn.

## What's New in V2.0
- **Mobile Anti-Lag Architecture**: Static city shells, sidewalks, roofs, and roads merged via `mergeGeometries`; street poles, lamp heads, AC units, and park trees rendered via `THREE.InstancedMesh`; single shadow-casting Sunset Sun (`1024x1024` tight `±32m` player-following shadow frustum) + 1 HemisphereLight + baked Sunset `PMREM` envMap + max 1 pooled PointLight for pistol muzzle flash.
- **Permanent Golden-Hour Sunset**: Custom GLSL gradient sunset sky dome with glowing low sun disc and cloud bands, warm golden-haze fog, metallic sunset reflections, and smooth blood-crimson eclipse transition during Horror Hunts.
- **Sculpted Realistic Metallic Cars & Upgraded Scooter**: Contoured `ExtrudeGeometry` automotive silhouettes with sloped hoods, recessed grilles, angled windshields, A/B/C pillars, wheel-well arches, rotating alloy wheels, and mobile-optimized metallic PBR paint (`MeshStandardMaterial`).
- **Human-Like Articulated Characters**: High-detail procedural matte-skin face textures (irises, eyelids, eyebrows, nose, lips), distinct 3D hairstyles, detailed fabric clothing textures (collars, buttons, zippers, denim weave, aprons), and natural animations.
- **Zero Clipping & Ragdoll Ground Clamp**: Solid parked-scooter OBB collider when on foot, `<= 0.24m` sub-stepped swept collision, `camera.near = 0.12`, and wall/ground-clamped shot NPC collapse so fallen bodies and cash drops always rest cleanly on top of the surface.

## Local Development & Build
```bash
npm install
npm run dev
npm run build
```

## Android APK Build (GitHub Actions)
Push to `main` or `master` to automatically compile **`LastDelivery-V2-debug-apk`** (`versionCode 2`, `versionName "2.0-sunset-realism"`, landscape-locked, with `MainActivity.java` WebView background audio pause/resume).
