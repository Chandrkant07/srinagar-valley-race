# Srinagar Valley Race

Four 4x4s race along a snowy mountain road in Kashmir at sunset. Built with three.js; everything is made in code, with no model or image files.

## Run it

```
python -m http.server 5360
```

Then open http://localhost:5360. There is no build step.

## Controls

- Arrows or WASD drive, Space is the handbrake. The car drives itself after 4 seconds without input.
- R restarts from where you are, P freezes the picture, H hides the panels.
- Keys 1 to 9, 0, - and = switch the 12 techniques on and off.

## Address options

- `?res=1.5` fixes the render resolution. Without it, the scene lowers resolution when the graphics chip is busy.
- `?fps=60` runs at 60 frames per second instead of 30.

## Techniques

Procedural noise, normal maps, roughness map, ambient occlusion, HDRI sky, soft shadows, planar reflection, subsurface scattering, particles, volumetric light, motion blur and color grade. The list is in `src/techniques/index.js` and `src/fx.js` connects them.

three.js is included in `vendor/three` under its MIT licence.
