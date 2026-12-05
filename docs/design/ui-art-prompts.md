# UI artwork prompts

Mode: built-in `image_gen` (two independent cover generations, plus a transparent brand-mark generation and one cleanup edit). Generated on 2026-11-14. Covers were visually inspected for subject, cinematic lighting, cover framing, and absence of text/logos/UI. Selected originals are preserved in this repository; cover WebP files are compression-only derivatives. The logo production process is documented separately below.

## ForgeKit homepage photograph

Built-in ImageGen generated the source for `public/visuals/forgekit-set.webp` on 2026-12-05. The WebP preserves the original composition.

```text
Use case: photorealistic-natural. Asset type: landscape editorial photograph for the ForgeKit homepage. A low eye-level behind-the-scenes photograph inside a small independent film studio. In the near left foreground there is a real black cinema camera on a tripod with a matte box and visible controls, facing across the frame. On the near right, an open marked-up screenplay lies beside a pencil on a scuffed dark wooden worktable. Beyond it, a softly lit practical set has a warm amber Fresnel glow and cool blue-black shadows. Carefully frame both foreground subjects within the central 80 percent to accommodate a 4:3 crop. Restrained amber and charcoal, tactile materials, natural film grain, believable optics, documentary photography, true-to-life detail. Strong enough midtones to read on a dark website. No people, logos, legible text, graphic overlays, borders, or watermarks.
```

## Script Studio cover

- Original: `public/visuals/studio-cover.png`
- Web asset: `public/visuals/studio-cover.webp`
- Purpose: script-writing module cover, centered cinematic writing desk still life.

```text
Use case: stylized-concept
Asset type: original cinematic banner artwork for a black creative platform, 16:9 landscape cover.
Primary request: an intimate director's writing desk still life: an open screenplay with blank cream paper pages, a single pencil, a few paper storyboard cards containing only tiny abstract pencil sketch panels and no writing, and a small practical tungsten filament desk lamp. Rich tactile materials, restrained and simple visual subject.
Scene/backdrop: matte near-black photographic studio surrounding a dark charcoal desk, background close to #171719.
Style/medium: exquisite cinematic studio photography with a subtle physically rendered CG polish; realistic paper fibers, brushed metal and warm wood. Quiet contemporary auteur film production aesthetic.
Composition/framing: broad 16:9 horizontal image, objects form one balanced centered grouping in the middle sixty percent, shallow three-quarter overhead perspective, generous clean negative space around the grouping, robust to cover cropping. Screenplay is the visual anchor; small lamp adds a restrained amber highlight.
Lighting/mood: soft low-key cinematic light, tiny warm amber tungsten glow, very subtle cool cyan edge light from the opposite side, controlled highlights and detailed shadows, no excessive haze or bloom.
Color palette: charcoal black #171719, warm ivory paper, muted warm wood, small amber and cyan accents.
Constraints: no readable text, no lettering or numbers, no logos, no watermark, no third-party brands, no UI, no screens, no interface mockup, no people, no oversized decorative objects. Original artwork.
```

## ForgeKit brand mark

Mode: built-in `image_gen`, original transparent logo generation plus one targeted alpha/edge cleanup edit. The original silhouette was retained and manually reconstructed as three SVG polygons for precise 24 px UI rendering. The cleanup image still contained edge speckles, so it was not selected. The generated concept is preserved as `public/brand/forgekit-mark-generated.png`. Production PNG and lossless WebP are rendered from the hand-reconstructed SVG, with opaque white/cyan faces and true transparent background.

- Production primary: `public/brand/forgekit-mark.svg` (recommended UI reference; `viewBox="0 0 64 64"`).
- Production raster derivatives: `public/brand/forgekit-mark.png`, `public/brand/forgekit-mark.webp`.
- App icon: `src/app/icon.svg` (same mark with a charcoal rounded background).
- Purpose: ForgeKit-specific geometric F monogram, folded cinema frame / open-cube concept. Wordmark is set by application typography.
- QA: image generation inspected; production SVG rasterized at 24 px and 512 px, transparent alpha and solid interior faces checked. `icon.svg` follows the local Next.js app icon file convention documentation.

### Initial generation prompt

```text
Use case: logo-brand
Asset type: original standalone brand symbol for ForgeKit, a professional filmmaking and 3D creative platform. Transparent-background PNG.
Primary request: design one exceptionally crisp, minimal geometric capital F monogram whose simple construction subtly suggests both a cinema frame corner and an open three-dimensional cube. A single strong memorable shape, not a complex illustration. The upright and two horizontal arms of the F must remain immediately legible when reduced to 24 pixels. Use an angular architectural silhouette with restrained parallel isometric facets, generous negative space, consistent substantial stroke weight, and very few parts. The monogram should feel like a precise creative tool.
Composition/framing: one flat vector-style mark centered in a square canvas with approximately 14 percent clear transparent padding around it, occupying most of the canvas, no presentation board and no multiple concepts.
Color palette: solid white symbol; one tiny accent face in cyan #35c9db is allowed only if it strengthens the structure. Absolutely transparent background; no white or black background.
Style/medium: clean solid vector-like graphic with exact straight edges, professional distinctive identity design, no gradients, no bevels, no rendering, no shadows, no texture, no glow.
Constraints: original identity, not resembling an existing brand; only a geometric F symbol, no ForgeKit wordmark, no other letters or words or numbers, no slogans, no watermark, no mockup, no circles, no gaming emblem, no camera icon, no play triangle. The F and open-frame/cube idea must be unified into a single compact silhouette.
```

### Edge-cleanup edit prompt (unselected)

```text
Use case: precise-object-edit
Asset type: transparent brand logo cleanup, a single geometric F monogram.
Input images: Image 1 is the exact edit target, the original ForgeKit mark.
Primary request: preserve the exact distinctive F silhouette, geometric proportions and cyan folded top-left face. Clean the entire image into a perfectly flat vector-like logo. Replace every rough, torn, dusty or speckled edge with one exact straight geometric edge. Remove all scattered white or cyan particles outside the intended geometric polygons. The intended logo consists only of three clean polygons: the white vertical F stem and two thick horizontal white arms with beveled tips, plus a cyan top-left diagonal folded face. All interior surfaces are solid opaque flat colors; no texture, no shading, no off-white noise, no tiny lines. Make the white faces #ffffff and cyan face #35c9db.
Constraints/invariants: preserve the F design and its isometric folding concept, centered square framing and transparent background. Change only finish and alpha cleanliness. White and cyan polygon interiors must be completely opaque; everything else completely transparent with only minimal edge antialiasing. No words or letters beyond the symbol, no watermark, no shadow, no mockup, no background, no gradient.
```

## 3D Director cover

- Original: `public/visuals/director-cover.png`
- Web asset: `public/visuals/director-cover.webp`
- Purpose: 3D director module cover, miniature cafe film set with two gray actors and a physical camera.

```text
Use case: stylized-concept
Asset type: original cinematic banner artwork for a black creative platform, 16:9 landscape cover, coordinated with a dark cinematic writing-desk still life.
Primary request: a beautiful tabletop architectural model of a miniature cafe movie set, with two abstract smooth gray mannequin actors seated across a small cafe table and a physical miniature cinema camera on a tripod to the side.
Scene/backdrop: a deliberately miniature cutaway cafe set on a simple dark plinth inside a matte near-black film studio, background near #171719; visible set walls suggest a film-production maquette rather than a full-size real cafe.
Style/medium: exquisite physically rendered cinematic CG with believable miniature model-making materials, restrained premium film-production artwork.
Composition/framing: broad 16:9 horizontal image, three-quarter elevated view, one centered grouped model in the middle sixty percent of the frame with generous clean dark space around it, all critical subjects stay inside cover-crop-safe center. The little camera points toward the two seated gray actors.
Lighting/mood: gentle practical warm amber light inside the cafe, soft cinematic key, a small subtle cyan rim on the edges, detailed dark shadows, controlled contrast, no exaggerated glow.
Color palette: near-black charcoal, warm muted wood, neutral matte gray actors, limited amber and cyan accents.
Materials/textures: miniature wood floor, fine architectural model surfaces, soft plaster walls, tasteful simple cafe furniture, matte gray actors, precise black miniature cinema camera.
Constraints: two gray actors only, no realistic human faces, no readable text, no lettering or numbers, no logos, no watermark, no third-party brands, no UI, no software screenshot, no screens, no interface mockup. Original artwork.
```
