# Billboard media and reproducibility

This is the historical generated demo from 2026-11-14. On 2026-11-15 the website's video and poster were replaced with a user-provided music video; `DELIVERY.json` below describes the historical demo. Current media provenance is in [city-music.md](../../docs/third-party/city-music.md). Rebuilding this project now writes its historical video and poster to the ignored `renders/` directory, preserving the website's current media.

The film is an original HTML/GSAP composition using existing project assets. It was authored and rendered locally with HyperFrames 0.9.45. Rebuild from the repository root with `pwsh -File demos/city-billboard/export.ps1`; `-UseExistingMaster` only repeats the full-song web export.

| Asset | Origin / terms |
| --- | --- |
| `assets/studio.webp` | Exact local copy of `public/visuals/studio-cover.webp`, project-owned artwork |
| `assets/director.webp` | Exact local copy of `public/visuals/director-cover.webp`, project-owned artwork |
| `assets/forgekit-mark.svg` | Exact local copy of the existing project brand mark |
| `assets/gsap.min.js` | GSAP 3.15.0 runtime supplied by the installed HyperFrames distribution; original license notice retained |
| `assets/fonts/noto-sans-sc-billboard.woff2` | Chinese glyph subset of Noto Sans SC 400 from `@fontsource/noto-sans-sc` 5.3.1; SIL OFL, original license in `fonts/OFL.txt` |
| `assets/fonts/league-gothic-400.woff2` | League Gothic 400 from the HyperFrames font cache; SIL OFL, original license in `fonts/League-Gothic-OFL.txt` |
| `assets/fonts/ibm-plex-mono-400.woff2` | IBM Plex Mono 400 from the HyperFrames font cache; SIL OFL, original license in `fonts/IBM-Plex-Mono-OFL.txt` |
| `public/audio/forge-city-music.mp3` | User-provided song, preserved unchanged; no redistribution license is inferred |
| `public/videos/forge-city-demo.mp4` | Derived visual film plus the complete user-provided song, encoded as AAC; not CC BY |

The 13.5s silent 1280×720, 24fps visual master repeats fourteen times across the 189s decoded song. The final 960×540 H.264/AAC export has faststart enabled and includes a short final brand-frame extension matching its initial brand frame. The poster is extracted from the actual final MP4 first frame. No independently playing background track is required by this file.

The original MP3 reports 189.048163s including encoder padding and delay; decoding yields exactly 8,334,900 sample frames at 44,100Hz, or 189s. The AAC stream retains all 189s; no song content was truncated. Audio is resampled to 48kHz during the AAC compatibility encode.

Final QA: HyperFrames check passed runtime, layout, motion assertions, and all contrast checks. Two structural lint warnings are intentional: two uses of the same brand logo and a single continuous stage with internal dissolving phases. The final MP4 was decoded in full and an early/story/scene/middle/final contact sheet was visually inspected. Natural source lighting and colors were preserved. Heavy temporary files and rendered frames are kept outside tracked source.

The first skills freshness request failed because GitHub's manifest could not be reached; the already installed full workflow documents were read directly, and local scaffolding/rendering succeeded. The old optional animation-map bootstrap needs a Windows `npm.cmd` workaround; its helper dependencies are installed only in an external temporary directory.
