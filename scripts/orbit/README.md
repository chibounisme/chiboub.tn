# Reverse Tide

At first light, a humpback surfaces in a sheltered Alaskan inlet. Watch the notch in its tail. It crosses the reflection as the whale dives and lets the sun back through at the end.

The unlisted `/orbit/` page renders a 43-second film in WebGL 2. The [original critique and research](./cinematic-plan.md) explain the change of direction from the earlier 30-second flight. The timings and implementation below describe the finished edit.

## Playback

Choose **Play with sound** or **Play muted** while the scene loads or when ready. Click the same button again to cancel a queued start. During playback, tap the picture or press Space to pause or resume. M toggles sound and F toggles fullscreen where supported. The camera follows the edit. Reduced motion locks each camera, widens the tighter views and disables projection jitter, motion blur and animated grain.

The [player](./main.ts) shows an orientation-specific still of frame zero. It prepares each shot, draws the opening at the current viewport size and waits for the GPU before starting the [clock](./clock.ts). Web Audio drives audible playback. Muted playback uses the same cues on a monotonic clock and needs no audio download. Hiding the page pauses the film. A stall of more than a second pauses at the last displayed frame.

## Timing

The [edit](./motion.ts) maps screen seconds to physical seconds for the [whale](./whale.ts), waves, spray and light. A single cut skips 13 seconds of the deep dive. The breach runs at a constant 40% speed. The [camera](./flight.ts) cuts to an underwater viewpoint as the impact decays.

| Screen time | Physical time | Shot |
| --- | --- | --- |
| 0–9 s | 0–9 s | Drift at 0.40 m/s. The back breaks the surface around 1.67 s. The breath begins at 2 s. The flukes clear the water and sink below it by 8.79 s. |
| 9–12 s | 22–25 s | Look down through the reflection. Follow the light tips of both pectoral fins towards the breach. |
| 12–24 s | 25–29.8 s | The jaw emerges at 13.10 s. The lower fin touches at 17.00 s, the shoulder at 18.15 s and the jaw at 18.32 s. Part of the tail stays wet. The final fluke disappears at 22.83 s. |
| 24–43 s | 29.8–48.8 s | The animal passes over a stationary lens. The body and flukes interrupt the refracted sunlight separately. Hold on the returning light. |

Frame numbers start at zero. The 30 fps movie uses frames 0–1289. The player holds frame 1290 for replay. The [cue sheet](./sound-plan.md) covers the breath, score, fin and body contacts, underwater perspective and credits.

## The inlet

The coast is fictional. The ridge mesh uses a radial sample of [USGS 3DEP elevations in Alaska](https://catalog.data.gov/dataset/5-meter-alaska-digital-elevation-models-dems-usgs-national-map-3dep-downloadable-data-coll). Distances are compressed for the scene. The [mountain material](./shaders/highland.frag) uses finer slopes and local convexity from the same data to expose rock on ridges and retain snow in gullies.

The [coast generator](./coast.ts) places 55 rocks, 1,274 trees and one waterfall. It computes shoreline distance at three tide levels. The [light baker](./bake.cpp) traces 1,024 paths per receiver with up to five diffuse bounces. The first 335,367 RGBA records follow the rock vertices in instance order. Next come six directional samples for each cell of a 64 × 16 × 84 grid at 2 m spacing. The [scene test](../../tests/build.test.ts) checks geometry order against the bake.

The source [sky](https://polyhaven.com/a/kloppenheim_06_puresky), [fir](https://polyhaven.com/a/fir_sapling_medium), [cliff material](https://polyhaven.com/a/cliff_side), [first cliff scan](https://polyhaven.com/a/coastal_cliff_01), [second cliff scan](https://polyhaven.com/a/coastal_cliff_02) and [shore rocks](https://polyhaven.com/a/coast_rocks_05) are from [Poly Haven](https://polyhaven.com/license). The 4,096 × 2,048 sky and its 256 × 128 bake input use the same radiance encoding.

## Animal and water

The 14.14 m humpback uses a [Grab3D mesh](https://grab3d.com/models/animals/humpback-whale/) and a 17-joint rig. The offline mesh adjustment tapers the pectorals using [measured flipper profiles](https://doi.org/10.1002/jmor.1052250105) as a reference. [Tagged breaches](https://cdn.elifesciences.org/articles/51760/elife-51760-v1.pdf#page=4) informed the rolling ascent. The path and articulation are authored. Runoff samples the animated skin by surface area.

Four swells and two Fourier patches of wind waves feed the [surface, spray and foam](./water-references.md). Direct shadows, reflection, transmission, suspended particles and caustics update every frame. The [underwater pass](./shaders/underwater.glsl) traces one layer of visible depth, up to 28 m for the overhead view and 22 m for the lower views. This can miss surfaces hidden behind the first layer. The air and underwater views share the same sun.

The [lens](./shaders/lens.frag) keeps exposure fixed within each shot. The [resolve pass](./shaders/resolve.frag) rejects depth changes and clips stale colour to a local range. Cuts and discontinuities clear the history. Underwater, a second pose at shutter opening supplies motion vectors for the whale. Spray uses its own physical exposure, 1/150 s during the breach.

## Delivery and rebuild

| Scene | Model | Lighting | Total before transport compression |
| --- | ---: | ---: | ---: |
| Desktop | 31.63 MB | 3.41 MB | 35.04 MB |
| Coarse touch or recovery | 15.07 MB | 3.41 MB | 18.47 MB |

The [renderer](./world.ts) downloads one model. Both contain the same meshes and animation. Touch uses smaller texture maps and a 2K static shadow. Desktop supports up to four multisamples and a 4K shadow. Resolution follows pixel density, with additional supersampling on small displays, subject to GPU limits and an 8K pixel ceiling. A failed graphics preflight triggers one retry at reduced resolution. WebGL falls back from half-float to 8-bit targets. Compatible displays can use [WebGPU for HDR presentation](./display.ts).

Run `pnpm check` for tests and the site build. The build reads committed assets directly. To regenerate both models and lighting, run `pnpm orbit:bake` from the repository root with Node 24.16, FFmpeg 4.4, a C++17 compiler and Git object `d77903117d8eb4192bd68b5ecb7f352664fc1e72` available for the source mesh. The other inputs are `sky.jpg`, `kenai.bin` and `relief.jpg`. Keep the models and bake together. Revisit the layout signature only after verifying the decoded geometry and lighting.

Review the opening, dive, landing, eye and returning light in both orientations. Test pause, replay, sound, resize, reduced motion and recovery on physical phones as well as desktop. The review movies stay outside the published site.
