# Reverse Tide

The unlisted `/orbit/` page opens a one-minute, real-time 3D flight. Move the mouse or drag to look around. Tap the scene for sound. Space pauses or resumes, M toggles sound and F toggles fullscreen on supported devices. The flight contains sustained motion and brief lightning. Reduced motion disables the opening zoom, pointer movement and lightning.

The page needs WebGL 2. Three.js loads the meshes, textures and whale rig from `media/archipelago.glb`. The loading light stays visible while the GPU prepares the surface, breach and underwater passes. The camera adapts to the available viewport, including orientation changes while paused. On slower devices the renderer reduces the drawing buffer resolution while the canvas continues to fill the page.

The flight starts muted. When enabled, `media/tide.mp3` joins at the current position and the audio clock drives the camera, skeletal animation, ocean and particles. Hiding the tab pauses the flight and score together.

## Sources

The planet uses the [Cassini map of Jupiter](https://science.nasa.gov/photojournal/cassinis-best-maps-of-jupiter-cylindrical-map/) from NASA/JPL/Space Science Institute. [Poly Haven](https://polyhaven.com/license) provided the [sky](https://polyhaven.com/a/industrial_sunset_puresky), [rock material](https://polyhaven.com/a/cliff_side), [first cliff scan](https://polyhaven.com/a/coastal_cliff_01), [second cliff scan](https://polyhaven.com/a/coastal_cliff_02) and [coastal rocks](https://polyhaven.com/a/coast_rocks_05). The unrigged [humpback whale](https://grab3d.com/models/animals/humpback-whale/) came from Grab3D.

The score uses [Versilian Studios’ VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE). The location mix includes [humpback song by Spyrogumas](https://commons.wikimedia.org/wiki/File:Humpbackwhale2.ogg), [rain by Caesar](https://commons.wikimedia.org/wiki/File:Rain_and_thunder.ogg), [surf by HarmonicMess](https://freesound.org/people/HarmonicMess/sounds/838666/), [a splash by roboroo](https://freesound.org/people/roboroo/sounds/436792/), [bubbles by thaighaudio](https://freesound.org/people/thaighaudio/sounds/349884/), [rockfall by AlanCat](https://freesound.org/people/AlanCat/sounds/389303/), [a bell by Sojan](https://freesound.org/people/Sojan/sounds/353233/), [gulls by nigelcoop](https://freesound.org/people/nigelcoop/sounds/75195/) and [thunder by Fission9](https://freesound.org/people/Fission9/sounds/505113/).
