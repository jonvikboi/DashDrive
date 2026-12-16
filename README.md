# chilldrive

An endless browser driving simulator seen through a dashcam. Follow the glow of roadside reflectors through a midnight forest, overtake traffic in Red Canyon, or switch on cruise control and watch the waves along the Pacific Coast.

[Quick start](#quick-start) · [Controls](#handling-and-drifting) · [Dashboard figures](#dashboard-figures) · [Deploy to Vercel](VERCEL.md) · [Development](#develop)

![Night drive through Pine Forest with twin brake-light reflections on wet asphalt](docs/pine-forest.jpg)

| Red Canyon | Pacific Coast |
| --- | --- |
| ![Passing a car in the canyon with Deadpool on the dashboard](docs/red-canyon.jpg) | ![Coastal road with Ghost on the dashboard](docs/pacific-coast.jpg) |

## Quick start

Use Node.js 24, npm and a browser with WebGL 2 and graphics acceleration enabled. The models, textures and fonts are included.

```sh
git clone https://github.com/jonvikboi/chilldrive.git
cd chilldrive
npm ci
npm run dev
```

Open the URL printed by Vite, usually [localhost on port 5173](http://127.0.0.1:5173/). The engine is running, the high beams are on and the wipers are automatic. Press **W** to drive or **C** to let cruise control take the first bend.

| Try a drive | What to look for |
| --- | --- |
| [Forest in the rain](http://127.0.0.1:5173/?road=forest&sky=midnight&weather=rain&toy=ghost) | Brake lights stretch into two red reflections as traffic slows for a corner. |
| [Canyon at midday](http://127.0.0.1:5173/?road=canyon&sky=midday&toy=deadpool) | Tap Deadpool to test his three springs, then try a high-speed pass. |
| [Coast at sunset](http://127.0.0.1:5173/?road=coast&sky=sunset&toy=raccoon) | Follow the cliff road as the surf breaks below and traffic switches its lights on. |

These links use the local development server. On a hosted copy, keep the query string and replace the address with your deployment URL.

For an offline copy, run `npm run portable` and open **portable/chilldrive.html** in Chrome or Edge. This generated file includes the game, 3D models, sounds and fonts. No server or network is required to play it.

## Driving

Use **A** and **D** to steer, **S** to brake and **R** to recover. You control the wheel through every bend in manual mode. **C** turns on cruise control, which steers in the left lane and slows for bends. Cruise uses your current speed as its target, or 60 km/h if you start below 10 km/h. Steer, use either pedal, pull the handbrake or press **C** again to take over.

You can press **C** while holding **W**, then release **W**. A fresh press of **W** returns control to you.

Slower vehicles keep left. Move into the right lane when it is clear, then steer back left once the whole car is past. Clean passes appear in the pause menu. Cruise matches the speed of the car in front and resumes the set speed when the lane clears. Take the wheel to overtake.

Press **Esc** for controls, trip information and settings. Try **Settings → Weather now → Thunderstorm** to see rain and lightning. **T** cycles through sky presets.

### Choose a road

**Road trip** starts in the forest. Keep driving to reach the open canyon, the cliffside highway and then another stretch of forest. Each landscape lasts roughly two kilometres, with gradual transitions over the last half kilometre. The next lap generates new bends and scenery.

Press **G** to jump between drives, or open **Esc → Roads**. Picking a single landscape keeps you there indefinitely. Switching roads puts you in the left lane at the beginning of that road. Trip distance, the sky and weather are preserved. Cruise retains its speed setting and slows for the first bend if needed.

Combine launch options to share a drive. For example, `/?road=coast&sky=overcast&weather=storm` starts on the coast in a thunderstorm. Weather and daylight continue to change as you drive.

| URL option | Values |
| --- | --- |
| `road` | `trip`, `forest`, `canyon`, `coast` |
| `sky` | `midnight`, `midday`, `overcast`, `sunset` |
| `weather` | `rain`, `storm` |
| `toy` | `ghost`, `deadpool`, `raccoon`, `off` |

### Dashboard figures

Visit `/figures/` on the deployed site or open the [local 3D viewer](http://127.0.0.1:5173/figures/) with the development server running. The animated models are also available as [Ghost](public/models/ghost.glb) and [Deadpool](public/forest/deadpool.glb).

Use **Esc → Settings → Bobblehead** to choose **Ghost**, **Deadpool**, **Raccoon** or **Off**. Ghost is the default on a new installation. The selection is saved in this browser. The figure is mounted on the left, behind the windscreen. Its feet stay put while its head responds to acceleration, braking, cornering, bumps and impacts. Deadpool also has two smaller independent arm springs.

Click or tap the figure in the car to give it a nudge. This works even when parked with the engine off.

Open [Deadpool in Red Canyon](http://127.0.0.1:5173/?road=canyon&sky=midday&toy=deadpool) or [Ghost on the coast](http://127.0.0.1:5173/?road=coast&sky=midday&toy=ghost) with the dev server running. You can add `toy=ghost`, `toy=deadpool`, `toy=raccoon` or `toy=off` to a launch URL. The normal URL uses the saved selection.

Drag to rotate, scroll or pinch to zoom and tap the toy or press **Bobble** to test its springs. The arrow keys switch models and **R** resets the view. **Save GLB** exports the displayed figure. The GLBs have a four-second animation named **Bobble**. The driving game uses live physics. To make an offline viewer, run `npm run ghost` and open **portable/chilldrive - Figures.html**.

### Handling and drifting

**Arcade** is the default. It turns in faster, has more grip at speed and shifts more quickly. Pick **Esc → Settings → Handling → Classic** for the earlier steering and drift response. Both keep manual steering fully in your hands. **Steering response** changes how much the wheels turn for your input.

Try the first left bend at Pine Forest at about 60 km/h. Steer with **A**, briefly tap **Space** and release it. Keep a little throttle and hold the turn to sustain the slide. Ease off the steering or briefly steer the other way to catch it. In Arcade, even a short tap gives the rear tyres time to break loose. In Classic, hold the handbrake for about a quarter second. At parking speed, in reverse or with the wheel straight the handbrake slows the car. Steering or pulling the handbrake disengages cruise.

| Keyboard | Standard gamepad | Action |
| --- | --- | --- |
| W / ↑ | RT | Accelerate |
| S / ↓ | LT | Brake, then hold when stopped to reverse |
| A, D / ←, → | Left stick | Steer |
| Space | A | Handbrake, or tap while cornering to drift |
| G | Hold View and press D-pad right | Change road |
| C | Y | Toggle cruise with automatic steering and speed control |
| R | B | Stop, restart and return to the left lane |
| I | D-pad up | Switch ignition on or off |
| L | X | Cycle headlights through off, low and high |
| B | Right stick click | Hold to flash the high beams |
| Q, E | LB, RB | Signal left or right. Repeat to cancel, or complete the turn |
| V | D-pad down | Toggle hazard lights |
| J | Tap View | Switch the red and blue police lights on or off |
| K | Hold View and press X | Switch between Alternate and Double pulse |
| N | Hold View and press Y | Toggle the siren while the police lights are on |
| Z | D-pad left | Cycle wipers through automatic, continuous and off |
| H | Left stick click | Hold the horn |
| T | D-pad right | Advance through Midnight → Midday → Overcast → Sunset → Midnight |
| M | | Mute or restore sound |
| F | | Toggle fullscreen |
| U | | Keep only the bottom dashcam stamp and any touch controls |
| Esc, P or / | Start | Pause or resume |

**Police lights** use flashing red and blue light. They start off. Turning the lights on leaves the siren silent, and switching them off also stops the siren. The lightbar button at the top right reveals the flash pattern and siren controls. With a standard controller, View is the left centre button, also called Back or Select.

On a phone or tablet, use landscape orientation and the onscreen steering and pedal buttons. You can enable touch controls in Settings on other devices. Sound starts after a click, tap or keypress.

## Camera and weather

- The timestamp uses the device's local date and time. Coordinates track the simulated car in degrees and decimal minutes, starting from the reference fix. The game never requests your location or camera. The REC light and timer simulate a dashcam display.
- The sky follows an 18-minute loop. Sunrise unfolds naturally between Midnight and Midday. Only Midnight, Midday, Overcast and Sunset are selectable. Freeze the sky at any point by disabling the automatic cycle in Settings.
- Set **Oncoming traffic** and **Same direction** independently to Off, Light, Normal or Busy. To practise passing, try Red Canyon with **Same direction** set to Busy and **Oncoming traffic** set to Light.
- Traffic switches its headlights and running lights off at dawn and back on at sunset. **L** controls your own lamps independently. Watch the two rear lights and high centre light brighten as drivers slow for corners, including in daylight. Rain and standing water stretch their reflections across the asphalt.
- Lens softness, colour, noise and exposure apply across the cabin and scenery. The hood and dashboard stay steady during high-speed motion blur, and passing lights catch the dashboard figure.
- Watch for eight unusual warning signs. Pointing the headlights at the reflective yellow panels makes them glow. One sign has an opinion about the horn.
- Every 5–10 minutes of driving, a shower, thunderstorm, fog bank or roadside assistance vehicle can appear. Each draw excludes the last encounter. The countdown stops while paused or parked. A manual weather preview starts a new countdown.
- Wet asphalt reduces grip and dries gradually. Storms have heavier rain, irregular lightning and delayed thunder. Wind and speed shape the rain outside. Drops on the curved glass run down at low speeds and up in fast airflow. Wipers clear the areas swept by the blades.
- In **Esc → Settings**, **Dashcam look** adjusts the muted colors, smoked windshield, lens curvature and softer edges. **VHS grain** controls the moving noise and faint scan lines separately. The defaults are 78% and 23%. Both go down to zero. **Headlight bloom** controls light scatter. Your choices are saved in this browser when local storage is available.
- A short simulated exposure starts to blur nearby surfaces above 76 km/h. Blur follows travel direction during a drift. Distant scenery, the hood and the timestamp stay clear. Switch off **Camera motion** to disable speed blur and rolling shutter and reduce vibration.
- Automatic graphics varies resolution and vegetation detail with measured frame time. Five consecutive frames below 15 fps trigger a faster reduction in detail. Sustained fast frames restore quality gradually. Shadows update every rendered frame across all quality levels. Balanced and High include screen-space reflections. Brake-light reflections on wet pavement work at all three levels.

## Develop

After the [initial setup](#quick-start), check the production build from the repository root. The browser test starts a temporary server, drives the car and verifies both figure downloads in Chrome.

```sh
npm test
npm run build
npm run test:production
```

Use `npm.cmd` if Windows blocks `npm.ps1`. For hosting, [follow the Vercel guide](VERCEL.md). The static build serves the game at `/` and the model viewer at `/figures/` without a backend or API keys.

| Command | Result |
| --- | --- |
| `npm run build` | Type-check and build a static site in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test:production` | Check the built game, viewer, local assets and both GLB downloads in Chrome after `npm run build` |
| `npm run portable` | Generate the self-contained `portable/chilldrive.html` |
| `npm run ghost` | Regenerate the hosted Ghost GLB and both offline models and package the viewer using Chrome |
| `npm run test:figures` | Test both figures, movement, rotation, mobile layouts and downloads offline after `npm run ghost` |
| `npm test` | Run deterministic vehicle, lighting, route, weather and full-day drive checks |
| `npm run test:browser` | Test the portable build offline in installed Chrome, including touch, HUD and rendered signal light. Build the portable file first |
| `npm run test:controls` | Exercise simulated gamepad buttons and check the portable layout on six mobile viewports |
| `npm run test:camera` | Check lens settings, grain, color, and depth-based speed blur at all three detail levels |
| `npm run test:optics` | Measure road illumination, glare, police lighting, bloom and the four sky presets in WebGL |
| `npm run test:traffic` | Check brake lamps and wet reflections at all three graphics levels, the dashboard spring and touch layout |
| `npm run test:shadows` | Check moving shadows with the player parked at each graphics level |
| `npm run test:biomes` | Check the road selector, drifting, moving water and oncoming car lights in the browser |
| `npm run test:streaming` | Compare WebGL frames before and after road, terrain and floating-origin boundaries |
| `npm run previews` | Regenerate the three road thumbnails from actual in-game views |
| `npm run test:drive` | Run cruise in a real browser with no steering input until 26 seconds after the first scheduled event. Allow up to 11 minutes |
| `npm run format` | Format source code, tests and build scripts |

Set `BROWSER_CHANNEL=msedge` to run the browser tests with Microsoft Edge. Test captures go to `work/checks` and `work/trip`. For static hosting, serve the entire `dist` directory over HTTPS or localhost. Use the portable file when opening the game directly from disk.

## Implementation

- `src/sim.ts` advances the car, signals, wipers and weather at 120 Hz. The drivetrain uses automatic shifts, speed-dependent steering, slip and wet grip. This is a driving game with simplified vehicle physics.
- `src/route.ts` and `src/world.ts` stream a deterministic road in 32-metre sections. Nearby 3D trees transition to distant canopy images rendered from the same meshes. A worker prepares 512-metre landscape blocks and shoreline maps ahead of the car. The main thread can build a missing block synchronously after a jump. Objects fade out with distance and the horizon fog matches across terrain, sky and water.
- `src/coast.ts`, `src/shore.ts` and the ocean shaders animate seven crossing Gerstner waves with wavelength-dependent speeds. Surface displacement, crest compression, wind ripples and the depth field around rocks drive the visible surf. This is a real-time approximation of ocean motion. Breaking foam is procedural and the game does not solve full fluid dynamics. Balanced and High add reflections of visible rocks.
- `src/oncoming.ts` and `src/outbound.ts` schedule independent streams of traffic. Drivers in the left lane plan their speed from curvature ahead and the distance to the next vehicle. `src/traffic.ts` draws three original body styles from `src/vehicle.ts`. The road shader models two nearby pairs of rear lamps and breaks up the reflections with road texture. `src/signs.ts` contains the illustrated signs and `src/lightbar.ts` drives the lightbar pulses.
- `src/mascot.ts` builds the racing raccoon and supplies geometry helpers. `src/ghost.ts` and `src/ghost-mask.ts` make the vinyl Ghost figure from the supplied front photograph. The back and hidden surfaces are inferred. `src/deadpool.ts` reads the prepared model's neck and arm joints. `src/bobble.ts` advances the damped springs at 120 Hz. `src/dashboard.ts` renders only the selected figure in two draw calls. Lens effects and bloom run after compositing the entire cabin.
- `src/render.ts` runs Three.js and WebGL 2. `src/bloom.ts` adapts the [Babylon.js bloom shaders](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/defaultRenderingPipeline) to the same graphics context. The highlight mask feeds two sizes of Gaussian blur. Headlights and both indicator lamps project light onto the scene before bloom.
- The main light casts dynamic shadows using a filtered depth map, updated every frame. At night, headlights cast shadows from a shared central projection. Sunlight uses a stable orthographic projection. Quality settings scale the resolution and the detail of small foliage.
- `src/rain.ts` renders depth-tested rain streaks in a single instanced draw. `src/shaders/tape.frag` uses the depth buffer and camera-space velocity to estimate travel during a short exposure. It composites reflections, motion blur, raindrops, wipers and the cabin into one exposure. Screen-space reflections can only show objects visible in the camera.
- Bloom and `src/shaders/sensor.frag` process the whole exposure. Focus falls off toward the edges and on objects close to the lens. Bodywork, the dashboard and the bobblehead share the road's colour response, chromatic aberration, horizontal jitter and grain. The camera stamp is drawn last.
- `src/motor.js` and `src/sound.ts` synthesize engine, tyres, weather, switches, siren, coastal surf and passing traffic with Web Audio.

## Models and credits

[Deadpool Pinball Bobblehead](https://sketchfab.com/3d-models/deadpool-pinball-bobblehead-48a52b7f44f14adea8cc973a8a0e1830) by [EBisLit](https://sketchfab.com/ebislit) is credited under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) in the supplied model. The adaptation separates connected parts, keeps both eyes attached to the mask, adds a neck joint, weights the three coils and adds a short animation. The original textures are repacked and reduced for the browser. The model's source and attribution are embedded in the adapted GLB.

The processed GLB is included in `public/forest/deadpool.glb`. To rebuild it from the original upload, run `node tools/prepare-deadpool.mjs "path/to/deadpool_pinball_bobblehead.glb"` and then `npm run ghost`. The converter is specific to this model.

The prepared game assets are included. Trees use [EZ Tree](https://github.com/dgreenheck/ez-tree) under MIT. Ground plants, rocks, scanned surfaces and skies use [Poly Haven](https://polyhaven.com/license) CC0 assets. See [credits and source links](public/forest/Credits.txt) and the adjacent license files.

Optional asset preprocessing requires Python with `requests` and `truststore`, plus the npm dependencies. The command `npm run assets` downloads original files into `work/`, checks their hashes and uses meshoptimizer and Sharp to rebuild the browser assets. It is unnecessary for normal development.
