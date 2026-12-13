# Reverse Tide

The unlisted `/orbit/` page is a 30-second flight rendered in WebGL 2. Choose **Play with sound** or **Play muted** after the scene loads. Move the mouse or drag to look around. Space pauses or resumes, M toggles sound and F toggles fullscreen when available. The final eclipse holds for replay. The flight includes motion and lightning. Reduced motion disables the eclipse zoom, pointer steering, lightning and camera blur.

The [player](./main.ts) shows a still of the coast while Three.js downloads the scene, decodes the meshes and prepares the GPU. The [clock](./clock.ts) starts only after a choice. With sound enabled, Web Audio drives playback. Hiding the tab pauses the scene and score together.

The 900 frames play at 30 fps for [even pacing](https://www.rtings.com/tv/learn/research/motion-cadence) on 60, 90 and 120 Hz displays. The player holds each frame until the next is due. If rendering falls behind, it skips to the current cue and backs off extra supersampling.

## Timing

The [camera](./flight.ts) starts at rest above the water and eases up to flight speed before the arch. Its position, target, bank and lens angle follow cubic splines. The whale follows a ballistic arc. As time slows near the apex, the camera follows the eye without copying the head's rotation. The ocean swell runs at a steady rate. The closing [eclipse](./motion.ts) eases to a stop.

| Time | Action and sound |
| --- | --- |
| 0–7.85 s | The coast fades in from black over 1.6 s. A light rises from the water. The camera clears the arch at 4.12 s and passes through the illuminated dial at 7.85 s. |
| 7.85–14.6 s | Lightning at 9.9 s precedes the breaking wave at 11 s. The whale appears below the foam at 12.7 s. |
| 14.6–19.52 s | The whale breaches, blinks at 17.73 s and opens its eye at 18 s. |
| 19.52–23.72 s | The fin touches down at 19.52 s. Lightning follows at 19.6 s, the body lands at 20.71 s and the tail hits at 20.99 s. |
| 23.72–30 s | The camera dives at 23.72 s. The last jellyfish dissolves into the eclipse from 27.09 to 28.83 s. |

The stereo mix in `media/tide.mp3` contains 1,440,000 samples per channel at 48 kHz. It measures −18.0 LUFS integrated with a −3.7 dBTP peak. Sound loads on demand. The silent path uses the same timeline.

## Global illumination

The [C++17 baker](./bake.cpp) traces 1,024 cosine-weighted paths per receiver with up to five diffuse bounces. It uses the island placements, architecture, sun visibility, emissive windows and sky panorama. At sea level, Fresnel reflectance divides incoming light between a subsurface contribution and a reflected ray that can reach the islands or sky. The moving dial and animals sample directional probes. [Research and design notes](./photorealism-plan.md) explain the reference and the changes for an outdoor scene.

Run `node scripts/orbit/bake.ts` from the repository root with the project Node version and a C++17 compiler after changing the static geometry, instance order, material IDs, sun, sky or probe grid. The script builds a temporary executable and writes `media/irradiance.bin`. Commit the bake with the matching model. The site build uses that file directly.

- [Scene extraction](./bake.ts) supplies 1,465,249 triangles. The 256 × 128 RGB8 input in `sky.rgb` is a reduced copy of the model’s sky. Both shaders and baker decode each normalized channel as `12 × c⁴`.
- The first 1,094,513 records follow landmark vertices, then island vertices in instance order. A 64 × 32 × 176 grid at 2 m spacing follows, with six directional lobes per cell. Within each Z slice the faces run +X, −X, +Y, −Y, +Z, −Z with X changing fastest.
- Each RGBA8 record stores square-root-encoded indirect RGB and openness. The full bake is 13,028,804 bytes. Keep the [geometry order](./geometry.ts) and [probe lookup](./shaders/common.glsl) in sync.

## Live rendering

[Three.js](./world.ts) loads the rig and surface maps from `media/archipelago.glb` using [Meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/js/README.md#decoder). The humpback and cliff faces use 4K color and normal maps. GLSL combines baked light with GGX highlights, a cached sun shadow, the moving whale shadow and planar reflections. A [48-step volume pass](./shaders/mist.frag) integrates light shafts to the depth of the nearest surface. Underwater light follows the refracted sun and an animated caustics map. A 16-sample [ambient obscurance](https://research.nvidia.com/publication/2012-06_scalable-ambient-obscurance) estimate shares the volume pass’s depth history.

Four [Gerstner swells](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) carry two patches of wind waves, 38.4 m and 4.8 m across. A [GPU inverse Fourier transform](./shaders/fourier.frag) evolves both patches from the flight clock. The [surface maps](./shaders/waves.frag) store displacement, slopes, slope variance and horizontal compression. Small waves broaden reflections as they recede. [Fresnel reflectance](https://pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission) and refraction govern the view across the waterline.

The [breaker](./shaders/surge.glsl) folds the mesh into a falling lip. Spray leaves the moving edge, and a thinner sheet tears as it stretches. Each [waterfall](./shaders/falls.frag) integrates light through a curved jet. Water released together stretches as it accelerates toward the pool. The [whale’s moving skin](./geometry.ts) supplies launch points and velocities for runoff. The landing drives separate bursts along the flanks and tail. The [spray shader](./shaders/spray.glsl) projects each drop’s motion during the camera exposure, so streaks shorten as the breach slows. See the [water references](./water-references.md) for photographs and measurements.

The renderer uses the highest MSAA count shared by the color and depth buffers. [Temporal accumulation](./shaders/resolve.frag) reprojects jittered frames, rejects depth changes and clips stale colors to a local range. FXAA also covers highlights and the eclipse.

The [lens](./shaders/lens.frag) uses a [180° shutter](https://www.arri.com/resource/blob/178016/ad23969317dafff402f0902d47bb4ab7/alexa-studio-electronic-and-mirror-shutter-white-paper-data.pdf#page=4) for 1/60 s of [camera motion blur](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-27-motion-blur-post-processing-effect). The blur [samples nearby motion](https://casual-effects.com/research/McGuire2012Blur/index.html) so the arch and dial can sweep across the sky. Depth weights protect the whale’s silhouette. Shorter streaks over water preserve the spray. During the close-up the [focus plane](https://developer.nvidia.com/gpugems/gpugems/part-iv-image-processing/chapter-23-depth-field-survey-techniques) follows the whale’s eye, even when the viewer steers.

Exposure adapts gradually. Bloom and warm [halation](https://www.dehancer.com/learn/article/halation) around bright edges feed a [filmic tone curve](https://dev.epicgames.com/documentation/unreal-engine/color-grading-and-the-filmic-tonemapper-in-unreal-engine). Fine grain is strongest in the midtones. It stays still during pauses and in reduced motion.

WebGL 2 renders in RGBA16F when available and falls back to RGBA8. On compatible HDR displays, [WebGPU](./display.ts) presents an [extended-range canvas](https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure). Device loss or a change in display range restores sRGB output.

Orbit has no page or asset size budget. The scene and light data total 85.9 MB before transfer compression. Desktop and portrait use the same detail settings. The renderer follows native pixel density up to the GPU’s texture, framebuffer and viewport dimensions. Frame time controls any extra supersampling on lower-density displays.

## Measurements

An offscreen WebGL 2 run on an Apple M4 Pro with ANGLE Metal measured the 30 fps flight with the updated ocean and waterfalls. After warmup, each size ran two sets of 12 consecutive frames at 23 points in the flight, for 552 SDR draws. Elapsed time runs from the start of submission through `gl.finish()`. It excludes loading, browser compositing and audio.

| Drawing size | Median submission | Median elapsed | 95th percentile elapsed | Longest draw |
| --- | --- | --- | --- | --- |
| 1920 × 1080 | 0.58 ms | 12.32 ms | 17.67 ms | 21.60 ms |
| 2560 × 1440 | 0.68 ms | 17.53 ms | 24.54 ms | 28.79 ms |
| 1170 × 2532 | 0.56 ms | 12.20 ms | 14.79 ms | 17.03 ms |

All sampled draws finished within the 33.3 ms frame interval. The portrait size used the same desktop GPU.

In an earlier test of 15 still frames at 960 × 540, rendering at 1920 × 1080 reduced mean high-frequency luma error on edges from 4.99 to 2.72 on an 8-bit scale. The reference was a 3840 × 2160 render downsampled with Lanczos. Both tests used MSAA and FXAA with no temporal history. This measures spatial edge quality in stills.

## Sources

The planets use the [Cassini map of Jupiter](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/) from NASA/JPL/Space Science Institute and the [Blue Marble cloud layer](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by Reto Stöckli, NASA Earth Observatory. The Milky Way comes from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) by NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia DR2 data from [ESA/Gaia/DPAC](https://gea.esac.esa.int/archive/documentation/GDR2/Miscellaneous/sec_credit_and_citation_instructions/).

[Poly Haven](https://polyhaven.com/license) provided the [sky](https://polyhaven.com/a/industrial_sunset_puresky), [fir needles](https://polyhaven.com/a/fir_sapling_medium), [rock material](https://polyhaven.com/a/cliff_side), [first cliff scan](https://polyhaven.com/a/coastal_cliff_01), [second cliff scan](https://polyhaven.com/a/coastal_cliff_02), [coastal rocks](https://polyhaven.com/a/coast_rocks_05), [metal wear](https://polyhaven.com/a/rusty_metal_03) and [masonry](https://polyhaven.com/a/rustic_stone_wall_02). The unrigged [humpback whale](https://grab3d.com/models/animals/humpback-whale/) came from Grab3D.

The [soundtrack notes](./sound-plan.md) cover the string score, scene cues and recordings from the University of Iowa, the National Park Service and Freesound.
