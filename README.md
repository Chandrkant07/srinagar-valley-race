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

Open the link on a computer or a phone. There is nothing to install.

- **Race the computer:** pick a distance (1, 2 or 4 km) and how good the three computer cars are, then start. You start at the back of the grid.
- **Race with friends:** up to four players. One player picks **Create a room** and sends the link or the 6-letter code. The others open the link, or type the code under **Race with friends**. The host starts the race. Empty seats can be filled with computer cars.
- A race runs from the START banner to the FINISH banner. First, second and third place get confetti and a podium.
- Every car has its name above it, and the map on the left shows who is ahead and who is behind.
- **Free drive:** the endless road, with no finish line.

| Key | What it does |
| --- | --- |
| W or Up | Speed up |
| S or Down | Brake, then reverse |
| A / D or Left / Right | Steer |
| Space | Handbrake, to slide |
| R | Back to the middle of the road, at a standstill |
| Esc | Menu |
| P | Freeze or unfreeze the picture (not in a race with friends) |
| H | Hide or show the panels |
| 1 to 9, 0, - and = | Switch the 12 techniques on and off |

**Picture** in the menu has three settings. **Smooth** aims for 60 frames per second and adjusts its sharpness; when a computer cannot manage that it settles on an even 30. **Sharp** is 30 frames with full detail. **4K** always draws 3840 x 2160 and needs a strong graphics card.

Phones and tablets get buttons on the screen for steering, going and braking.

**Tips**

- Snow banks slow you down, so stay on the road.
- Hitting the jeep in front drops you to its speed. Move to the free side before you pass.
- If it feels slow, close other heavy programs, or switch off a few techniques in the panel.

## How racing with friends works

There is no game server. Players' browsers connect straight to each other (WebRTC). They find each other through two free public MQTT relays, which also carry the race when a network blocks direct connections. What goes through the relays is encrypted with a key made from the room code. Players in a room can see each other's IP address, as with any direct connection. If the host leaves, another player takes over.

The public relays come with no promise of service. The code is in `src/net`; to use your own relay, change `RELAYS` in `src/net/link.js`. Add `?relay` to the address to test without direct connections.

## Run it on your computer

```
git clone https://github.com/Chandrkant07/srinagar-valley-race.git
cd srinagar-valley-race
python -m http.server 5360
```

Then open http://localhost:5360. There is no build step.

## Address options

- `?res=1.5` fixes the render resolution, for example when recording.
- `?fps=30` or `?fps=60` overrides the frame rate.
- `?room=CODE` opens the join screen for a room.

## Techniques

Procedural noise, normal maps, roughness map, ambient occlusion, HDRI sky, soft shadows, planar reflection, subsurface scattering, particles, volumetric light, motion blur and color grade. The list is in `src/techniques/index.js` and `src/fx.js` connects them.

three.js is included in `vendor/three` under its MIT licence.
