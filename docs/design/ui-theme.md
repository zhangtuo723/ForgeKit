# ForgeKit interface

The public homepage at `/` is an immersive 3D filmmaking city. The latest single-screen layout contains the ForgeKit logo, an upper-right “进入创作中心” link to `/home`, the full-viewport WebGL scene, a video display mounted on a building facade, and just two lower-right buttons for play/pause and view reset. The earlier welcome-title glass panel, left-side promotional copy and buttons, header entries for “创作城市”, “制作流程” and “产品空间”, mobile menu, and workflow/product dialogs are removed. There are no scrolling chapters or bottom workflow/camera-selection bar. Streets, branded glass-and-metal technology towers, and several active production districts extend beyond the camera frame; the website does not present a bounded miniature island. Crews discuss scripts, actors rehearse, and camera equipment moves. All cars stay in fixed parking positions with stationary wheels. Visitors can freely drag the scene, pause motion, or reset their view. The website presents the creative workflow; it is separate from the project editor.

The roof and facade contours include 140 RGB light segments, batched into three instanced draws with a crisp core and soft halos. Actual low/mid/high frequency energy and RMS from the playing soundtrack drive smoothly limited brightness and color changes. Silent, scene-paused and reduced-motion states use steady multicolor illumination. The existing city lighting, actors and parked vehicles remain independent of the edge-light geometry.

The building display loops `public/videos/forge-city-demo.mp4`. On 2026-11-15 the local checkout replaced the generated demo with the user's complete 189-second music video, web-encoded to 960×540 with its original AAC stream copied intact. Its poster uses the actual first frame; both URLs carry content versions. This replacement and the three-screen update were deployed on 2026-11-15 as `20261115-af4ccddd2555`; see the [release record](../releases/2026-11-15-city-screens.md). This one video is the page's only sound source, routed through an AudioContext at 18% gain for playback and LED frequency analysis. The video starts automatically: permitted sound plays immediately, otherwise native muted playback advances without connecting a suspended audio source. The first canvas or keyboard gesture unlocks sound without rewinding. The existing play/pause button can pause muted playback; its resume gesture also unlocks sound. Play/pause controls the scene, video and soundtrack together. The historical `public/audio/forge-city-music.mp3` is not requested or used by this replacement. There is no separate audio element, music dock, information panel or volume slider. Source provenance, delivery metadata and historical track records are kept in [city-music.md](../third-party/city-music.md).

Its creation entry opens the sidebar-based creator center at `/home`, which hosts independent entries for Studio and the 3D director workspace. The creator center and workspaces use a dark visual language: a near-black canvas, charcoal surfaces, quiet one-pixel borders, white primary actions, and small cyan highlights. Neither module links directly to the other; their accounts, sessions, and Agent Tokens remain separate.

| Route | Purpose |
| --- | --- |
| `/` | Public 3D brand website |
| `/home` | Public creator center and independent workspace entries |
| `/studio/*` | Studio and its separate authentication |
| `/workbench/*` | 3D director workspace and its separate authentication |

Workspace return links open `/home`. Creator center brand links and login-page home links open `/`. The independent `/resume` experience stays accessible only by its direct URL; neither the website nor the creator center adds a Resume entry. This revision was deployed on 2026-11-14 as release `20261114-e25016e6e23b`; see the [production release record](../releases/2026-11-14-city-website.md).

## Foundation

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#111113` | Page background |
| `--surface` | `#19191c` | Panels and cards |
| `--surface-raised` | `#222226` | Elevated controls |
| `--text` | `#f2f2f4` | Primary text |
| `--muted` | `#92929d` | Supporting text |
| `--border` | `#303035` | Dividers and outlines |
| `--accent` | `#35c9db` | Focus, status, and small accents |

Primary buttons use a light neutral background with dark text. Secondary actions use charcoal backgrounds and neutral borders. Error messages use a muted red. Avoid full-screen cyan overlays; navigation scrims use translucent black. Respect reduced-motion preferences.

## Implementation

- `src/components/forge-landing.tsx` / `forge-landing.css`: single-screen city website with the logo, upper-right `/home` entry, full-viewport scene, and only play/pause and view-reset buttons at the lower right.
- `src/components/landing/ForgeScene.tsx` / `forge-stage-model.ts`: technology city, animated crews and camera equipment, parked cars with stationary wheels, reduced-motion support, pause/reset, and WebGL fallback. `city-assets.ts` loads local downloaded models and keeps their resources within the scene lifetime. The renderer stays fixed across the entire website; it is not a model embedded in a card. Model sources and licenses are recorded in [city-models.md](../third-party/city-models.md).
- `src/components/landing/city-materials.ts`: deeper tree foliage, vehicle, and castle colors. Vehicle and castle materials use `material.color` as a multiplier over their original color atlases, retaining texture detail without creating derived textures. Character materials and global lighting remain unchanged.
- `src/components/landing/city-edge-lights.ts`: instanced RGB facade contours, frequency-driven smoothing, steady fallback and resource cleanup.
- `src/components/landing/city-wall-display.ts`: the physical building-mounted screen, local poster, video texture and decoded-frame scheduling.
- `src/components/landing/city-music.ts` / `use-city-wall-media.ts`: one analysis graph for the wall video's soundtrack, autoplay/gesture handling and coordinated playback intent. `ForgeScene` samples that graph during its existing frame loop; the audio engine adds no animation loop or independent audio node.

- `src/app/globals.css`: shared primitives and existing layouts.
- `src/app/theme.css`: shared dark component treatment and accessibility states.
- `src/app/page.tsx`: public 3D brand website entry.
- `src/app/home/page.tsx`, `src/app/module-home.css`, and `src/components/home-workspace.tsx`: creator center, independent module cards, and responsive navigation.
- `src/components/studio*.css`, `scripts.css`, `characters.css`, `management.css`, `integrations.css`, and `asset-image.css`: Studio lists, editing, media, forms, and dialogs.
- `src/components/workbench*.css`: independent workspace accounts, projects, and Token management.
- `src/components/director/director.css` and scoped generated utilities: director editor chrome. Interface colors do not change scene lighting, geometry, or saved scene documents.
- Resume CSS modules: independent 3D experience with matching dark interface overlays; retain its day theme and print layout.

The desktop sidebar is 224 px. Small screens use a dismissible drawer with Escape handling; the creator center and workspace drawers trap focus while open. Panel radii are generally 12–14 px; smaller controls use 7–9 px. Content surfaces and dialogs must remain readable in the dark theme, including native input/select controls.

## Brand and artwork

The primary brand mark is `public/brand/forgekit-mark.svg`: a geometric F with a cyan folded corner, derived from a generated concept. The app icon lives at `src/app/icon.svg`. Use the SVG on dark surfaces for crisp small sizes. The Studio product retains its own clapperboard identity and references ForgeKit through its creator center link.

Creator center and login imagery use local WebP covers, totaling approximately 229 KiB: `public/visuals/studio-cover.webp` and `public/visuals/director-cover.webp`. PNG originals are retained separately. Asset prompts, generation mode, and derivative provenance are recorded in [ui-art-prompts.md](ui-art-prompts.md).

## Verification

The original generated-wall-video revision passed TypeScript and production build checks. A focused isolated-Chrome run passed 22 responsive/playback assertions: desktop 1480×1000 and mobile 390×844 / 320×844 fit the viewport; only two controls remain, with no welcome title or independent music UI; there is one video and no audio element or MP3 request. Strict autoplay blocking, explicit play, first-canvas pointer/touch unlock, permitted autoplay without interaction, advancing video time, real changing audio energy, 18% gain, and synchronized pause/resume states were verified. No browser page/console errors, 404/5xx responses or write requests were observed, and relevant source hashes stayed unchanged. The final report is `artifacts/landing/wall-media-browser-report.json`. An initial `networkidle` wait timed out while progressive video was already playing; that attempt is preserved, and a focused retest passed using DOM readiness and explicit playback assertions.

The scene checks separately verified reduced-motion stillness with zero visual frame callbacks, WebGL context loss/restoration, and a failed video returning to its poster while the city remained ready. Navigating to `/home` removed the live video and canvas, paused the retained video reference, cleared its source, and left zero pending video-frame callbacks, with no page errors. An initial development-route timeout was resolved by a successful navigation retest. The fallback cover was regenerated from the actual 1480×1000 city canvas as `public/visuals/forge-film-city.webp` (174,946 bytes), with twelve detailed actors, five vehicles and thirty-nine props loaded and no browser errors.

Earlier route-split, downloaded-model, welcome-title and independent-music checks are historical. They covered the creator center and workspaces, 27 earlier homepage assertions, model loading/fallback and context restoration, the removed welcome animations, and 20 assertions for the former independent audio player. Their reports and screenshots remain unchanged; `artifacts/landing/music-browser-report.json` does not describe the current wall-video controller. Earlier authenticated checks used `forge_studio_test` and removed temporary fixtures; public homepage checks remain read-only.

Release `20261114-e25016e6e23b` also passed 29 read-only production-browser checks across desktop and 390px/320px mobile layouts: all city models loaded, the wall video provided the sole soundtrack, real gestures unlocked playback, pause/resume/reset worked, and navigation to `/home` closed the audio graph and removed the media node. Studio and Workbench authentication pages loaded and anonymous APIs denied access. No browser errors or write requests were observed; see the [release record](../releases/2026-11-14-city-website.md).

The 2026-11-15 user-video replacement passed complete media decoding and six focused local browser checks for the new content-versioned resources, dimensions, duration, poster, single soundtrack, real frequency energy and coordinated pause/resume. No browser errors or independent MP3 requests were observed. Audio packet hashes match the original AAC stream; see [current media provenance](../third-party/city-music.md).

Automatic playback is independent of sound permission: the media controller delays its MediaElementSource connection until the AudioContext is running, and reports `muted` while silent frames advance. Muted playback leaves LED audio energy at zero. Reduced motion keeps the poster and cancels visual frame callbacks while media transport can continue. The two scene controls remain unchanged.

A second facade display loops the historical ForgeKit demo as a 419,528-byte, 13.5-second silent web video. It has no audio stream and is never connected to the audio graph. A portrait advertising screen uses a local CanvasTexture for rotating placeholder copy and a gentle sweep; it adds neither a video element nor sound. All screens share the scene pause/reduced-motion lifecycle and render scheduling.

The final three-screen integration passed eight focused local checks: both videos advanced automatically, only the main video fed the one audio graph, the companion remained muted, pause/resume controlled both videos and the ad clock, reduced motion stopped visual callbacks, and leaving the homepage released both media elements and audio resources. The portrait ad is mounted on the rear blue tower's +Z front, not the thin side face; 2560×1270 and 1480×1000 scene screenshots were inspected. TypeScript and a fresh production build passed.

Primary video playback is owned solely by its media controller, including native `playing` enforcement. Visual state may lag during rendering; it cannot pause a legitimate resume. Ten targeted checks passed, including a 420 ms hold of animation-frame callbacks while the main video resumed and rejection of native play while the UI remained paused.

The corrected release `af4ccdd` passed eight production browser checks with no errors or write requests. Both video transports resumed correctly, only the main video provided sound, the companion stayed muted, the ad paused and resumed with the scene, reduced motion remained static, and navigation cleaned up both videos and audio resources. A same-context 2560×1270 screenshot confirmed the ad on the right blue tower's front. Candidate and public HTTP resource/authentication gates each passed eight groups.
