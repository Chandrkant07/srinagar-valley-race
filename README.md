# Srinagar Valley Race

Four 4x4s race along a snowy mountain road in Kashmir at sunset. Built with three.js; everything is made in code, with no model or image files.

**Play now: https://srinagar-valley-race.vercel.app**

![The red jeep and Green 12 race through a snowy village at sunset](docs/images/village-sunset.jpg)

## Screenshots

All pictures are taken from the running game.

| Past the frozen lake | Side by side with Green 12 |
| --- | --- |
| ![Jeeps racing beside a frozen lake](docs/images/frozen-lake.jpg) | ![Green 12 alongside the red jeep in the pine forest](docs/images/overtake.jpg) |

**Speed and position at the bottom left, technique switches on the right**

![The game with its speed, position and techniques panels showing](docs/images/game-panels.jpg)

## How to play

1. Open the link on a computer with a keyboard. There is nothing to install.
2. You are the red jeep, number 47. The race starts at once, and your jeep drives itself until you press a driving key.
3. Hold **W** or **Up** to speed up, and steer with **A** and **D** or **Left** and **Right**.
4. Overtake Green 12, Blue 08 and Yellow 23. Your place shows at the bottom left, for example "Position 4 of 4".
5. Reach position 1 and stay there. The road never ends, so there is no finish line.

| Key | What it does |
| --- | --- |
| W or Up | Speed up |
| S or Down | Brake, then reverse |
| A / D or Left / Right | Steer |
| Space | Handbrake, to slide |
| R | Restart the race from where you are |
| P | Freeze or unfreeze the picture |
| H | Hide or show the panels |
| 1 to 9, 0, - and = | Switch the 12 techniques on and off |

**Tips**

- Let go of the keys for 4 seconds and the jeep drives itself again.
- Snow banks slow you down, so stay on the road.
- Hitting the jeep in front drops you to its speed. Move to the free side before you pass.
- If it feels slow, close other heavy programs, or switch off a few techniques in the panel.
- There are no touch controls. On a phone you can only watch the jeeps race.

## Run it on your computer

```
git clone https://github.com/Chandrkant07/srinagar-valley-race.git
cd srinagar-valley-race
python -m http.server 5360
```

Then open http://localhost:5360. There is no build step.

## Address options

- `?res=1.5` fixes the render resolution. Without it, the scene lowers resolution when the graphics chip is busy.
- `?fps=60` runs at 60 frames per second instead of 30.

## Techniques

Procedural noise, normal maps, roughness map, ambient occlusion, HDRI sky, soft shadows, planar reflection, subsurface scattering, particles, volumetric light, motion blur and color grade. The list is in `src/techniques/index.js` and `src/fx.js` connects them.

three.js is included in `vendor/three` under its MIT licence.
