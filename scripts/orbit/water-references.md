# Water in Reverse Tide

## Waterfall

In the National Park Service’s [photograph of Bridalveil Fall](https://www.nps.gov/places/000/bridalveil-fall.htm), rock shows through the drifting edges while a narrow stream stays visible almost to the ground. [Carrillo and colleagues](https://www.mdpi.com/2073-4441/13/11/1593) measured how the core of a falling jet narrows as it accelerates and how the surrounding layer of aerated water widens.

The [waterfall shader](./shaders/falls.frag) samples the flow by release time. This stretches each fold as it falls. A ray through the jet accumulates light and opacity at 14 points spread across the camera exposure. Direct sunlight brightens the spray most when it lies between the camera and the sun, following the [forward scattering of light by droplets](https://opg.optica.org/ao/abstract.cfm?uri=ao-3-2-187).

## Sheltered channel

[Tessendorf’s ocean notes](https://jtessen.people.clemson.edu/reports/papers_files/coursenotes2002.pdf) describe how to evolve a wind spectrum with a Fourier transform. The [two patches](./geometry.ts) split the spectrum smoothly. Filtered slope variance preserves the spread of distant reflections, following [Bruneton and colleagues](https://diglib.eg.org/items/fb727c69-2be2-4edd-833e-f7a9baea9b63). Horizontal compression indicates where whitecaps form, as in [Dupuy and Bruneton](https://liris.cnrs.fr/Documents/Liris-5812.pdf).

The [surface](./shaders/surge.glsl) carries four swells through the channel. Shelter reduces their amplitude to 60% and halves the wind chop. The opening flukes, reflected light and approaching silhouette can share the frame without a breaking wave obscuring them.

In the opening, a short wave can move a bright reflection across several pixels during one exposure. The [vertex shader](./shaders/ocean.vert) estimates the motion of the viewing ray across the swell. The [fragment shader](./shaders/ocean.frag) averages two fine-scale slopes along that path in the foreground. Compare the glints against eleven renders spaced across a 1/60 s shutter interval, especially on a tall screen.

## Breach and landing

[High-speed spray photography](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2012GL052603) shows thin sheets breaking into threads and drops. Orbit samples the whale’s animated skin ahead of playback. Runoff inherits the speed and direction of its launch point and then moves under gravity and drag. The projected motion spreads a drop’s highlight over its path during exposure, informed by [Garg and Nayar’s streak photographs](https://www.cs.columbia.edu/CAVE/publications/pdfs/Garg_TOG06.pdf).

Giles Laurent’s photographs of a humpback [landing](https://commons.wikimedia.org/wiki/File:026c_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) and [the following splash](https://commons.wikimedia.org/wiki/File:026e_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) show a low ridge at the flank followed by an uneven sheet. The [launch model](./shaders/breach.glsl) staggers the impact along the body. Foam separates into patches that clear at different rates, informed by [Callaghan’s field measurements](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2012JC008147).

Two local FLIP simulations used the moving whale in a 26 × 20 × 15 m domain, first with the original fins and then with the final taper. The roll throws the higher crest away from the camera. On the final mesh, the near side peaked at 1.95 m and the far side at 2.57 m above still water. Across 38 samples from 27.625 to 28.55 physical seconds, the live surface above the swell followed those peak heights with a mean absolute difference of 6 cm on the near side and 12 cm on the far side.

The reference used a flat sea, a simplified collider and 13.5 cm cells. These measurements guide the broad motion. Individual drops and the narrow late jet are poorly resolved. The browser generates the two rolling fronts, [sheets](./shaders/sheet.vert) and [336,000 spray samples](./shaders/spray.vert) from the same contact times without downloading fluid caches.

The fluke keeps contact throughout the roll. Its wash follows the blade, with no separate tail impact. Fine mist fills the gaps between denser strands above the shoulder. Compare the different sizes of spray in the [first impact](https://commons.wikimedia.org/wiki/File:026d_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg) and [breakup](https://commons.wikimedia.org/wiki/File:026e_Humpback_whale_jump_and_splash_Photo_by_Giles_Laurent.jpg).

Underwater, [bubbles](./shaders/drift.vert) detach from the moving fin and fluke, rise at a nominal 12–36 cm/s and drift with the current. [Callaghan’s whitecap study](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1002/jgrd.50768) gives about 20 cm/s for a bubble with a 1 mm radius.
