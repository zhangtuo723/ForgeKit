---
workflow: general-video
flow: automation
storyboard: no
message: "ForgeKit brings stories to screen."
destination: website-billboard
aspect: 1280x720
language: zh-CN
length: 13.5s visual master; full 189.048163s soundtrack delivery
---

## Intent

Create a restrained premium cinematic billboard loop for the left facade of the ForgeKit 3D city. Show STORY / 幕间 Studio, then SCENE / 导演工作台, then a ForgeKit brand resolve. The user chose an immediately usable demonstration video and authorized execution without additional review questions.

## Assets

- ../../public/visuals/studio-cover.webp — project-owned script desk image.
- ../../public/visuals/director-cover.webp — project-owned cafe filmmaking image.
- ../../public/brand/forgekit-mark.svg — existing official project mark.
- ../../public/audio/forge-city-music.mp3 — user-supplied complete music, 189.048163 seconds; preserve original.

## Customizations

- Continuous 13.5-second visual montage with slow photographic push-ins, large readable labels, thin cyan rules, and a brand-hold returning seamlessly to the initial state.
- Render a silent 1280x720 visual master. Final website MP4 repeats that visual while carrying the entire supplied song as AAC, without an extra independent background track.
- The later audio requirement explicitly supersedes the initial silent-delivery requirement. No added music or sound effects.

## Notes

- Delivery URLs: /videos/forge-city-demo.mp4 and /videos/forge-city-demo-poster.webp.
- Final web export may use 960x540 24fps H.264 yuv420p, target <=15 MB, faststart.
- Do not alter application source, root README, or root dependency files. Do not deploy or commit.
- No provider calls or new media; all assets are adopted locally.
- Design decisions: near-black blue, warm natural photography, restrained #35c9db accent. Bundled League Gothic display + IBM Plex Mono supporting labels; local Noto Sans SC for Chinese.
- Initial skills refresh failed because GitHub manifest was unreachable; installed workflow files were read directly rather than reconstructed from memory.
