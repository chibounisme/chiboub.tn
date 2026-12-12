# Reverse Tide

The unlisted `/orbit/` page opens a one-minute, real-time 3D flight. Move the mouse or drag to look around. Tap the scene for sound. Space pauses or resumes, M toggles sound and F toggles fullscreen on supported devices. The flight contains sustained motion and brief lightning. Reduced motion disables the opening zoom, pointer movement and lightning.

At 60 seconds the eclipse holds until you press Replay or Space, or tap the scene. The last jellyfish leads into the same planet and ring shadows as the opening frame. The camera continues in the same direction on replay.

The page needs WebGL 2. Three.js loads the meshes, textures and whale rig from `media/archipelago.glb`. The eclipse stays visible while the GPU prepares the surface, breach and underwater passes. The camera adapts to the available viewport, including orientation changes while paused.

The flight starts muted. When enabled, `media/tide.mp3` joins at the current position and the audio clock drives the camera, skeletal animation, ocean and particles. Hiding the tab pauses the flight and score together.

## Rendering

The [eclipse shader](./shaders/eclipse.glsl) traces rays through the rings and atmosphere. On descent the sun lines up with a moving light above the water. A single shadow map of the islands and towers also lights the [mist](./shaders/mist.frag), sampled at a quarter of the canvas width and height.

Nine [Gerstner waves](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) move the ocean mesh. The shader places [whitecaps](https://liris.cnrs.fr/Documents/Liris-5812.pdf) where the waves compress the surface. Spray follows the breaking crests and the whale’s moving fins. The [Fresnel equations](https://pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission) determine how much light reflects at the surface. From below, refraction confines the view of the sky to [Snell’s window](https://pmc.ncbi.nlm.nih.gov/articles/PMC3049010/).

## Sources

The planets use the [Cassini map of Jupiter](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/) from NASA/JPL/Space Science Institute and the [Blue Marble cloud layer](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by Reto Stöckli, NASA Earth Observatory. The Milky Way comes from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) by NASA/Goddard Space Flight Center Scientific Visualization Studio, with Gaia DR2 data from [ESA/Gaia/DPAC](https://gea.esac.esa.int/archive/documentation/GDR2/Miscellaneous/sec_credit_and_citation_instructions/).

[Poly Haven](https://polyhaven.com/license) provided the [sky](https://polyhaven.com/a/industrial_sunset_puresky), [fir needles](https://polyhaven.com/a/fir_sapling_medium), [rock material](https://polyhaven.com/a/cliff_side), [first cliff scan](https://polyhaven.com/a/coastal_cliff_01), [second cliff scan](https://polyhaven.com/a/coastal_cliff_02) and [coastal rocks](https://polyhaven.com/a/coast_rocks_05). The unrigged [humpback whale](https://grab3d.com/models/animals/humpback-whale/) came from Grab3D.

The score uses [Versilian Studios’ VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE). The location mix includes [humpback song by Spyrogumas](https://commons.wikimedia.org/wiki/File:Humpbackwhale2.ogg), [rain by Caesar](https://commons.wikimedia.org/wiki/File:Rain_and_thunder.ogg), [surf by HarmonicMess](https://freesound.org/people/HarmonicMess/sounds/838666/), [a splash by roboroo](https://freesound.org/people/roboroo/sounds/436792/), [bubbles by thaighaudio](https://freesound.org/people/thaighaudio/sounds/349884/), [rockfall by AlanCat](https://freesound.org/people/AlanCat/sounds/389303/), [a bell by Sojan](https://freesound.org/people/Sojan/sounds/353233/), [gulls by nigelcoop](https://freesound.org/people/nigelcoop/sounds/75195/) and [thunder by Fission9](https://freesound.org/people/Fission9/sounds/505113/).

## Performance

[Meshoptimizer’s WebAssembly decoder](https://github.com/zeux/meshoptimizer/blob/master/js/README.md#decoder) unpacks the model during [loading](./world.ts). During playback the GPU runs the [waves](./shaders/ocean.vert), [spray](./shaders/spray.vert) and [whale skinning](./shaders/whale.vert). In both tests the GPU spent more time drawing frames than JavaScript spent submitting them. WebAssembly still incurs [WebGL call overhead](https://emscripten.org/docs/optimizing/Optimizing-WebGL.html#avoid-redundant-calls). The [player](./main.ts) keeps the frame loop in JavaScript and adjusts pixel count to keep motion smooth.

Measurements in headless Chrome 160 on an Apple M4 Pro (ANGLE Metal) used fixed drawing sizes and no pointer input. The portrait test used mobile settings on the same Mac. After warmup, each test sampled two passes of 12 consecutive frames at 60 Hz starting at seconds 1, 3, 6, 10, 16, 22, 26, 30, 34, 38, 43, 47, 49, 53, 56 and 59.

| Drawing size | Median submission | Median [GPU time](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) | 95th percentile GPU time |
| --- | --- | --- | --- |
| 1920×1080 | 1.14 ms | 3.92 ms | 8.00 ms |
| 627×1357 | 1.09 ms | 2.57 ms | 6.44 ms |
