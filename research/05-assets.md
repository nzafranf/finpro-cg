# Fur demo asset shortlist (checked 2026-12-19)

I checked these by fetching the pages and querying the Poly Haven and Sketchfab APIs. Anything I could not confirm is marked **UNVERIFIED**.

## Top 5 hero creatures

| # | Asset | Link | Format | Rig / animation | Polycount | Groom? | License (as shown on page) | Attribution |
|---|---|---|---|---|---|---|---|---|
| 1 | **Fox** (Khronos glTF sample) | github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox | glTF/GLB | Skinned. Clips: **Survey, Walk, Run** (they share joints, so play one at a time) | ~576 faces (Sketchfab original) | No | Model CC0 (PixelMannen). Rig and animation CC-BY 4.0 (tomkranis). glTF conversion CC-BY 4.0 (@AsoboStudio, @scurest) | "Fox model: PixelMannen (CC0); rigging & animation: tomkranis (CC-BY 4.0); glTF conversion: AsoboStudio & scurest (CC-BY 4.0)" |
| 2 | **Rex**, Sprite Fright dog (Blender Studio) | studio.blender.org/characters/rex/v1/ | .blend | Full rig with pose library. No baked walk cycle, so you animate it yourself or bake a pose loop | UNVERIFIED | **Yes, particle hair.** A `rigged_particle_hair.py` script drives it. Needs Blender 3.3–3.6 | CC-BY 4.0. Marked **Free** | "Rex © Blender Foundation \| studio.blender.org" (page gives no exact credit line) |
| 3 | **Autumn**, Spring's dog (Blender Studio) | studio.blender.org/characters/autumn/v1/ | .blend (Blender 2.80+, BlenRig add-on) | Rigged. No animation clips | UNVERIFIED | **Yes.** Fur sits in the `autumn.geo.hair_particles` collection, which is off by default | CC-BY 4.0. Marked **Free** | Page reads "…include the credit: Einar Rig © Blender Foundation \| studio.blender.org". "Einar" looks like a copy-paste error, so use "Autumn © Blender Foundation \| studio.blender.org" |
| 4 | **Quaternius Husky / Wolf / Fox** | poly.pizza/m/wcWiuEqwzq (Husky), /m/P1gU3Qkr9r (Wolf), /m/Bc97C66HKi (Fox) | FBX / glTF | Tagged "Animated". Clip names are not listed (**UNVERIFIED**, typically Idle/Walk/Gallop/Attack) | Low-poly, not stated | No | "Public Domain (CC0)" | None required (crediting "Quaternius" is polite) |
| 5 | **Animated Dog, Shiba Inu** (quander, Sketchfab) | sketchfab.com/3d-models/animated-dog-shiba-inu-9abfce885a834399b2c3ccaed51cd474 | glTF / FBX via Sketchfab | Rigged, 5 animations (names **UNVERIFIED**) | 33,384 faces | No | CC Attribution 4.0 (from the API) | "Animated Dog, Shiba Inu by quander (sketchfab.com) – CC BY 4.0" |

**Also worth considering:**
- **Franck the sheep** (Cosmos Laundromat). Has real particle fur with a HAIR_TOGGLE proxy. Blender 3.4. CC-BY. studio.blender.org/characters/5d40511bfe6b50fb62faea7d/v2/
- **Big Buck Bunny**. CC-BY. studio.blender.org/characters/5d4046ba8bcf3aae3bb20ff7/v2/
- **Rinky** the squirrel (Big Buck Bunny). CC-BY. studio.blender.org/characters/5d40627f3af7a2c809f7aab3/v2/
- **Koro** the llama (Caminandes). Has a `fur_particles` toggle. CC-BY. studio.blender.org/characters/5d4170d12e7f961cb949ea7b/v2/
- **Cat** and **Dog** (Wing It!). Credit lines given: "Cat Rig (CC-BY) Blender Foundation | studio.blender.org" and "Dog Rig (CC-BY) Blender Foundation | studio.blender.org". Exactly Blender 3.6.

All six are CC-BY, but none has the **Free** badge. A user comment confirms Cat, Dog and Rinky need a Blender Studio subscription to download, and the others probably do too. One month for the team would unlock them. Big Buck Bunny's original grooms and Spring are the strongest "movie character with fur" story.

- **Quaternius packs:** Ultimate Animated Animals (quaternius.com/packs/ultimateanimatedanimals.html) has 12 animals in FBX/OBJ/Blend/glTF, CC0. The page doesn't list which animals. LowPoly Animated Animals (quaternius.itch.io/lowpoly-animated-animals) has Death/Idle/Jump/Run/Walk clips, CC0, and appears to be farm animals.
- **Sketchfab extra:** "Realistic Animated Bear" by WildMesh 3D (sketchfab.com/3d-models/realistic-animated-bear-3d-model-bffc3c87d2d148ff8533e1cc8a11c9f1). CC-BY, 81 animations, 7.5k faces. The author says it has known rigging problems.
- **Avoid** "An Animated Cat" by Evil_Katz. Its description says it was taken from the game *Murdered: Soul Suspect* and re-labelled CC-BY. That is a ripped game asset, so the license claim is not trustworthy.

**Pipeline note:** the Blender Studio grooms are legacy particle hair. To get real-time ground truth you would convert them to curves and export (OBJ curves, Alembic, or a custom format), and export the mesh plus a baked animation to glTF. Expect version-specific rig quirks.

## Hair groom ground truth
- **Cem Yuksel hair models**: www.cemyuksel.com/research/hairmodels/. Binary `.hair` format with 10k–50k strands (wStraight, wWavy, wCurly, wWavyThin, straight, natural, blonde, dark), plus a woman head mesh. Terms: "freely download and use … for your personal or research projects". There is no formal CC license. Public material made with them must link to that page. These are human hair, not fur, but fine for validating strand rendering.
- The Blender Studio grooms above (Autumn, Rex, Franck, Bunny, Koro) are CC-BY.
- I found no standalone CC-licensed animal fur groom files beyond these.

## Top 5 environments / HDRIs (Poly Haven, all CC0)
Poly Haven's license page says assets are "CC0"; you "do not need to give credit". I confirmed each asset exists through the API.

| # | HDRI | Link | Max res | Use |
|---|---|---|---|---|
| 1 | Forest Slope | polyhaven.com/a/forest_slope | 19k | Forest, soft light |
| 2 | Snowy Forest Path 01 | polyhaven.com/a/snowy_forest_path_01 | 17k | Snow, clear |
| 3 | Meadow 2 | polyhaven.com/a/meadow_2 | 16k | Grassland, high contrast |
| 4 | Studio Small 09 | polyhaven.com/a/studio_small_09 | 16k | Studio turntable |
| 5 | Rosendal Park Sunset | polyhaven.com/a/rosendal_park_sunset | 20k | Sunset, shows off rim light on fur |

Alternates: snowy_field, evening_meadow, misty_pines, forest_grove, venice_sunset.

**Ground textures (CC0):** forest_ground_04, forest_leaves_02, snow_02, snow_field_aerial, grass_path_2, sparse_grass, mossy_rock, at polyhaven.com/a/<name>.

**Props:**
- Poly Haven models (CC0): fir_tree_01, pine_tree_01, tree_stump_01, boulder_01, fern_02, grass_medium_01, shrub_01, rock_moss_set_01, dead_tree_trunk.
- Quaternius **Stylized Nature MegaKit** (quaternius.com/packs/stylizednaturemegakit.html): 116 models in FBX/OBJ/glTF/Blend, CC0.

## Copyrighted movie characters
Pixar, Disney, DreamWorks and Illumination characters (Sulley, Judy Hopps, Po and so on) are protected by copyright and trademark. Fan models on Sketchfab are often tagged CC-BY, but the uploader cannot license a character they don't own. The CC tag covers at most their own mesh work, not the character. Many are also rips, like the Evil_Katz cat. For a public video, treat them as unsafe, even though academic fair use might arguably apply. Safer options in order:
1. Blender open-movie characters (CC-BY, a real "movie character" story).
2. CC0/CC-BY generic animals (Khronos Fox, Quaternius, Sketchfab CC-BY originals).
3. An original creature the team designs.

## Not verified
- Polycounts for the Blender Studio characters and Quaternius models.
- Clip names for Quaternius and the Shiba.
- Which animals are in the Quaternius Ultimate pack.
- Exact subscription gating for each non-Free Blender Studio character.
- Kenney and the Charge and Wing It! hair-curve data: not checked.
- The OpenGameArt Quaternius page returned 403.
