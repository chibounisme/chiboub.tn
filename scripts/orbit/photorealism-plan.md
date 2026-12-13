# Lighting research for the 30-second flight

These notes cover an earlier cut. See the [current film](./README.md) for the inlet, shot timing and renderer.

## Afterlight · Piscine des Ormes

[Thomas Ricouard’s launch post](https://x.com/Dimillian/status/2131676819099361417) shows a mostly drained municipal pool. Low sunlight through broken windows casts long shadows across tiles and reflects in puddles. Visitors can [walk into dark adjoining rooms](https://afterlight-piscine-des-ormes.openai.chatgpt.site/) with a flashlight. The [cinema and winter garden](https://x.com/Dimillian/status/2132078156685464015) came later.

### What the author described on 12 December 2026

Ricouard describes [procedural geometry and weathered texture maps](https://x.com/Dimillian/status/2131676835276878004), a [custom renderer on Three.js](https://x.com/Dimillian/status/2131676822584844724) and [hybrid lighting](https://x.com/Dimillian/status/2131676841048240493). A C++ path tracer precomputes multi-bounce diffuse light for surface lightmaps and volumetric probes. GLSL shades the scene at runtime. The bake outputs are public. The implementation of the C++ baker could not be independently verified.

### What the deployed code confirms on 13 December

The [Three.js r185](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/geometry-Pimxy-pz.js) [WebGLRenderer](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/engine-CRdLXKYI.js) draws into floating-point WebGL 2 buffers. The [application bundle](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/index-BLxaPeae.js) uses WebGPU only for optional HDR display output.

- The [main pool bake](https://afterlight-piscine-des-ormes.openai.chatgpt.site/light/charts.json) records 768 samples and five bounces. Its five files total 22.8 MB. `chartLight` reads skylight and bounce from separate halves of a 4096 × 2280 atlas. `probeLight` weights the probe’s directional lobes by surface normal. `secondaryHandLight` adds flashlight bounce in real time.
- `weathering` places runoff below sills and varies colour, normals and roughness. `microfacet` and `integratedGGX` shape highlights. Wet tiles use planar reflections that fade into local reflection probes at the crop boundary.
- `penumbra` filters a cached sun shadow map. `ambient` samples screen depth for occlusion. `airDistances` sums ray lengths through adjoining rooms to avoid abrupt changes in light shafts at doorways. Native quality marches 48 steps at half width and height.
- The [walking code](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/acoustics-BlYtIhfT.js) smooths eye height and ties sway to stride. The renderer reprojects the previous frame, rejects depth mismatches and ignores history on cuts. It meters a 32 × 20 grid and adapts exposure faster when entering bright light than darkness. Five levels of bloom feed a filmic tone curve.

## Reverse Tide

The previous 60-second cut opened on a timer. A viewer could miss the opening before unmuting. The flight already had Three.js, WebGL 2, custom GLSL, a skinned humpback, projected water reflections and a cached sun shadow. The sky filled shadowed surfaces equally inside and outside the arch. A fixed change of lighting model preceded the dive, and the finite water mesh left a strip of sky visible underwater. The eclipse followed the last jellyfish’s drift without its stroke.

### Plan

1. Hold the first rendered frame for an explicit sound or silent start. Once started, run the camera, water, skeleton, light and score on one clock. Pause them together when hidden.
2. Retain the route through the arch and dial in the 30-second cut. Ease the lens and dolly together, track the whale’s eye and join the last pulse to the eclipse.
3. Bake diffuse transport in C++ against the actual island placements and architecture. Store the static result on vertices because the towers have no lightmap UVs. Use directional probes for moving objects and repeated geometry. Keep direct shadows, wet reflections, spray and light shafts live.
4. Compose a recurring theme around the flight. Place sounds at their sources, let thunder follow the flash and carry surface sound into the dive through a low-pass filter. Deliver one stereo mix for sample-accurate playback.
5. Check the camera at 30 fps and halfway through each frame, render the transitions at landscape and portrait sizes, measure audio levels and verify recovery, replay, resizing, reduced motion and silent playback.

### How the outdoor scene differs

- The camera can pass on either side of the coastline. The [baker](./bake.cpp) samples both sky and sea, tracing a reflected ray at the waterline. The flight uses 1,024 paths per receiver and up to five diffuse bounces. Sunlight, the moving whale shadow and refracted light below the surface update each frame.
- [Deep-water dispersion](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) sets the pace of the swell and wind waves. A single rolling crest replaces the paired walls and floating bell. The breaking lip, foam and spray share the crest’s position and phase.
- [Measurements of whale breaches](https://lens.elifesciences.org/51760/) informed the takeoff speed. The airborne arc uses gravity. A time curve slows the jump and spray together for the close-up. [Rachel Moore’s close-up](https://petapixel.com/2024/12/12/humpback-whale-swims-up-to-photographer-for-incredible-close-up-picture-rachel-moore/) guided the eyelid detail. The eye shader computes its own iris and reflections.
- Shifting light on water needs [temporal history validation](https://research.nvidia.com/labs/rtr/publication/yang2020survey/) as well as geometry coverage. Use depth rejection and neighborhood clipping before the final edge filter. Keep the same materials, shadows and native pixel density in portrait.
- The site serves static assets. WebGL 2 renders the scene and [WebGPU](./display.ts) handles compatible HDR displays. The [rendering notes](./README.md) cover the current bake and fallbacks.
