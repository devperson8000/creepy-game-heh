# Monochrome 2 — recordings

These are **actual moving gameplay captures**, recorded from the Three.js game using the repository's Level 0 world and character/monster models. They are not still-image slideshows or generated artwork.

All clips are silent H.264 MP4s at 1280×720 / 30 fps. No jumpscares are included.

| Clip | Duration | Footage |
|---|---:|---|
| [01 — Level 0 exploration](https://sb-1hofdrori54p.vercel.run/01_level0_exploration.mp4) | 6.6 s | First-person exploration of the yellow Backrooms |
| [02 — Bacteria chase](https://sb-1hofdrori54p.vercel.run/02_bacteria_chase.mp4) | 7.0 s | Bacteria GLB using its real chase/run animation |
| [03 — Monochrome chase](https://sb-1hofdrori54p.vercel.run/03_monochrome_chase.mp4) | 7.3 s | Monochrome pursuing through Level 0 |
| [04 — The lower level](https://sb-1hofdrori54p.vercel.run/04_the_lower_level.mp4) | 7.5 s | Lower pit layer with the lower Monochrome |
| [05 — Noclip skin transition](https://sb-1hofdrori54p.vercel.run/05_noclip_skin_transition.mp4) | 9.3 s | Original Monochrome character crossing the wall, then switching to the new Monochrome 2 hazmat model |

## Noclip transition

The transition uses the original hazmat survivor model before the wall and `public/models/backrooms/hazmat.glb` after it. Both are preloaded and aligned to the same transform and animation phase. Their visibility is exchanged in one animation frame while the character crosses the wall, so there is no intermediate wrong-model frame. The camera is framed on the upper body and hands; the legs are outside the shot.

## Editing

Add the music and sound design in your editing software. The recordings are silent so they can be cut to the beat independently.

**Hosting note:** the MP4 links above point to the temporary recording session used to capture these clips. Download the videos and keep a local copy; the MP4 binaries have not yet been committed into this repository.
