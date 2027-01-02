# Park Havoc 3D v2.0.0 — Asset Credits & Licenses

All runtime assets are bundled locally with zero external CDNs.

## 1. Custom 3D PBR Models (Meshy Pro Commercial License)
Generated via Meshy API (`meshy-7.5` + `meshy-7` 2K PBR texturing, decimated in Blender 4.2.5 LTS and compressed with glTF-Transform WebP + Meshopt):
- `fp_plasma_blaster.glb` — First-person coiled plasma assault rifle
- `fp_sniper_rifle.glb` — First-person scoped tactical sniper railgun
- `fp_heavy_cannon.glb` — First-person heavy plasma/rocket cannon
- `fp_gloved_hands.glb` — First-person tactical armored soldier gloved hands
- `fighter_exosuit.glb` — Tactical armored exosuit fighter character
- `titan_mech.glb` — Heavy bipedal combat battle mech suit
- `fighter_jet.glb` — Twin-tail tactical fighter jet aircraft
- `prop_fountain.glb` — Ornate multi-tiered limestone park fountain
- `prop_gazebo.glb` — White Victorian octagonal park gazebo
- `prop_bench.glb` — Wooden-slat & cast-iron park bench
- `prop_lamppost.glb` — Victorian wrought-iron park lamp post
- `prop_trashcan.glb` — Slatted cast-iron park trash receptacle
- `prop_oak_tree.glb` — Mature lush park oak tree

Task IDs and credit spend are logged in `/workspace/boring-hub-graphics/meshy-log.json`.

## 2. Photoscanned PBR Textures & HDRI Sky (CC0 — Poly Haven)
All textures and HDRIs below are released under **CC0 1.0 Universal (Public Domain)** via [Poly Haven](https://polyhaven.com):
- `park_golden_2k.hdr` / `park_golden_1k.hdr` — `kloofendal_48d_partly_cloudy_puresky`
- `cobblestone_*` — `cobblestone_floor_08`
- `grass_*` — `leafy_grass`
- `dirt_*` — `brown_mud_leaves_01`
- `stone_*` — `castle_wall_slates`
- `wood_*` — `weathered_planks`

## 3. Static Lighting & Ambient Occlusion Bakes
- `park_lightmap_hd.webp` / `park_lightmap_std.webp` and `park_ao_hd.webp` / `park_ao_std.webp` — Baked locally via Blender 4.2.5 LTS Cycles CPU.

## 4. Bundled Open-Source Runtime Libraries
- **Three.js** r188 — MIT License
- **meshoptimizer** (`meshopt_decoder.module.js`) — MIT License

## Park Havoc 3D — Shipyard (v2.1.0) Asset Licenses

## Custom Generated 3D Hero Props (Meshy Pro — Commercial License)
Generated using Meshy Pro:
- `ship_container_red.glb` — Weathered 40ft corrugated shipping container (rust-red)
- `ship_container_blue.glb` — Weathered 40ft corrugated shipping container (navy-blue)
- `ship_forklift.glb` — Industrial diesel shipyard forklift
- `ship_barrel_cluster.glb` — Rusted 55-gallon oil drum cluster on pallet
- `ship_bollard.glb` — Cast-iron dock mooring bollard with hemp rope
- `ship_generator.glb` — Marine diesel engine generator turbine
- `ship_crane_cab.glb` — Port gantry crane operator cabin & trolley
- `ship_radar_mast.glb` — Oil tanker bridge radar & communications mast

## Environment HDRI & PBR Textures (Poly Haven — CC0 1.0 Public Domain)
Downloaded from https://polyhaven.com/ under CC0 1.0 Universal (Public Domain):
- HDRI Sky: `industrial_sunset_02_puresky` (`shipyard_dusk_1k.hdr`, `shipyard_dusk_2k.hdr`)
- `dock_concrete`: `concrete_floor_worn_001`
- `ship_steel`: `rusty_metal_02`
- `corrugated_metal`: `corrugated_iron_02`
- `warehouse_wall`: `concrete_wall_008`
- `deck_plate`: `metal_plate_02`

## Baked Lightmaps & Architectural Kit
- Multi-level Shipyard architecture (Dockyard, Tanker Hull/Deck/Bridge, Below Deck Cargo Hold/Corridors/Engine Room, Warehouse/Mezzanine, Gantry Cranes) and Cycles GI/AO lightmaps (`shipyard_lightmap.webp`, `shipyard_ao.webp`) authored specifically for Boring Hub / Park Havoc 3D.

## Ironline License Check
- `https://github.com/cktang88/3d-fps` (Ironline by Kwuang Tang): Code is MIT License; third-party 3D models credited therein are CC BY 4.0. No Ironline models were copied into Shipyard.

## Shared Audio / Character / VFX Packs
- Rigged soldiers and first-person arms/rifle: custom models generated and adapted with Meshy Pro.
- Recorded audio: CC0 1.0 Universal, from Kenney (RPG Audio and Interface Sounds) and OpenGameArt (gunshots, reload, explosion, metal footsteps, park ambience, ocean ambience).
- VFX flipbook atlases and decals: CC0 1.0 Universal, procedurally generated.
