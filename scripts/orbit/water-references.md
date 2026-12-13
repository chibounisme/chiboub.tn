# Water in Reverse Tide

## Waterfall

In the National Park Service’s [photograph of Bridalveil Fall](https://www.nps.gov/places/000/bridalveil-fall.htm), rock shows through the drifting edges while a narrow stream stays visible almost to the ground. [Carrillo and colleagues](https://www.mdpi.com/2073-4441/13/11/1593) measured how the core of a falling jet narrows as it accelerates and how the surrounding layer of aerated water widens.

The [waterfall shader](./shaders/falls.frag) samples the flow by release time. This stretches each fold as it falls. A ray through the jet accumulates light and opacity at 14 points spread across the camera exposure. Direct sunlight brightens the spray most when it lies between the camera and the sun, following the [forward scattering of light by droplets](https://opg.optica.org/ao/abstract.cfm?uri=ao-3-2-187).

## Sheltered channel

[Tessendorf’s ocean notes](https://jtessen.people.clemson.edu/reports/papers_files/coursenotes2002.pdf) describe how to evolve a wind spectrum with a Fourier transform. The [two patches](./geometry.ts) split the spectrum smoothly. Filtered slope variance preserves the spread of distant reflections, following [Bruneton and colleagues](https://diglib.eg.org/items/fb727c69-2be2-4edd-833e-f7a9baea9b63). Horizontal compression indicates where whitecaps form, as in [Dupuy and Bruneton](https://liris.cnrs.fr/Documents/Liris-5812.pdf).

The [surface](./shaders/surge.glsl) carries four swells through the channel. Shelter reduces their amplitude to 60% and halves the wind chop. The opening flukes, reflected light and approaching silhouette can share the frame without a breaking wave obscuring them.

## Breach and landing

[High-speed spray photography](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2012GL052603) shows thin sheets breaking into threads and drops. Orbit samples the whale’s animated skin ahead of playback. Runoff inherits the speed and direction of its launch point and then moves under gravity and drag. The projected motion spreads a drop’s highlight over its path during exposure, informed by [Garg and Nayar’s streak photographs](https://www.cs.columbia.edu/CAVE/publications/pdfs/Garg_TOG06.pdf).

Giles Laurent’s photographs of a humpback [landing](https://commons.wikimedia.org/wiki/File:026c_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) and [the following splash](https://commons.wikimedia.org/wiki/File:026e_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) show a low ridge at the flank followed by an uneven sheet. The [launch model](./shaders/breach.glsl) staggers the impact along the body. Foam separates into patches that clear at different rates, informed by [Callaghan’s field measurements](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2012JC008147).

A local FLIP study used an animated collision mesh and a 26 × 20 × 15 m domain. It informed the rolling front at the shoulder. The dense water rises to roughly 2.2 m above the swell, then rolls back as the remaining water falls. The simulation preceded the final pectoral taper. The live renderer uses the measured crest and contact cues with a procedural height field, [sheets](./shaders/sheet.vert) and [336,000 spray samples](./shaders/spray.vert). The narrow late jet in the simulation was unstable and was left out.

The fluke keeps contact throughout the roll. Its wash follows the blade, with no separate tail impact. Fine mist fills the gaps between denser strands above the shoulder. Compare the different sizes of spray in the [first impact](https://commons.wikimedia.org/wiki/File:026d_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) and [breakup](https://commons.wikimedia.org/wiki/File:026e_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg).

Underwater, [bubbles](./shaders/drift.vert) detach from the moving fin and fluke, rise at a nominal 12–36 cm/s and drift with the current. [Callaghan’s whitecap study](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1002/jgrd.50768) gives about 20 cm/s for a bubble with a 1 mm radius.
