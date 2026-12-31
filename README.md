# DashDrive

A browser driving simulator with a dashcam view, an open island and four endless drives. Follow the glow of roadside reflectors through a midnight forest, overtake traffic in Red Canyon, or switch on cruise control and watch the waves along the Pacific Coast.

[Quick start](#quick-start) · [Island map](#meridian-island) · [Controls](#handling-and-drifting) · [Holiday lights](#holiday-lights) · [Dashboard figures](#dashboard-figures) · [Deploy to Vercel](VERCEL.md) · [Development](#develop)

![Police car and oncoming ambulance reflected on a wet forest road](docs/pine-forest.jpg)

| Red Canyon | Pacific Coast |
| --- | --- |
| ![Following a sedan past a semi in Red Canyon with Deadpool on the dashboard](docs/red-canyon.jpg) | ![Box truck and bus on the Pacific Coast with Ghost on the dashboard](docs/pacific-coast.jpg) |

## Quick start

Use Node.js 24, npm and a browser with WebGL 2 and graphics acceleration enabled. The models, textures and fonts are included.

```sh
git clone https://github.com/jonvikboi/DashDrive.git
cd DashDrive
npm ci
npm run dev
```

Open the URL printed by Vite, usually [localhost on port 5173](http://127.0.0.1:5173/). The DashDrive badge jumps in from the left, then the speedometer rises behind it and sweeps to 320 km/h. The road is live as the shutters open, so you can start driving straight away. Enabling reduced motion on your device skips the jump, sweep and shutter animation.

The engine is running, the high beams are on and the wipers are automatic. Press **W** to drive or **C** to let cruise control take the first bend.

| Try a drive | What to look for |
| --- | --- |
| [Meridian Island](http://127.0.0.1:5173/?road=island&sky=midday) | Open the island map with **M** and take a dirt shortcut to Copper Pass. |
| [Forest in the rain](http://127.0.0.1:5173/?road=forest&sky=midnight&weather=rain&lights=low&toy=ghost) | Brake lights stretch into two red reflections as traffic slows for a corner. |
| [Canyon at midday](http://127.0.0.1:5173/?road=canyon&sky=midday&toy=deadpool) | Tap Deadpool to test his three springs, then try a high-speed pass. |
| [Coast at sunset](http://127.0.0.1:5173/?road=coast&sky=sunset&toy=raccoon) | Follow the cliff road as the surf breaks below and traffic switches its lights on. |

These links use the local development server. On a hosted copy, keep the query string and replace the address with your deployment URL.

For an offline copy, run `npm run portable` and open **portable/DashDrive.html** in Chrome or Edge. This generated file includes the game, 3D models, sounds and fonts. No server or network is required to play it.

## Meridian Island

New drives start on the Northshore section of a 4.7 km coastal loop. Explore 11.3 km of connected roads and trails or take the car across grass, sand and the beach. Tyre grip and rolling resistance change with the surface. Traffic follows the coastal loop. **R** stops the car on the nearest road or trail.

- Press **M** or tap the circular minimap. Driving pauses as the dashcam rises over your car and turns north. The roads, terrain, trees, houses, traffic and lights stay in the same 3D scene throughout the trip up and back. Roads, pins and place names fade in as the view settles. A soft vignette and a separate bloom profile ease in during the climb. Zoom in to see your car inside its blue ring.
- Drag to pan and use the wheel, pinch or **+** and **−** to zoom. **Home** centers the car and **0** fits the island. You can also pan with the arrow keys and select the center with **Enter**.
- Choose a landmark or any point on land. **Set waypoint** keeps the blue route on the minimap when you return with **M**, **Esc** or **Back to drive**. The route updates as you drive. Open the map again to clear or replace it.
- **Teleport** brings the camera down at the selected point with the vehicle stopped. Obstructed destinations move to nearby clear ground. Ocean selections are unavailable.
- **Esc → Roads** switches between the island and the endless drives. **O** toggles audio everywhere.

Streetlights illuminate the pavement after dusk. Look for shelters and power lines in the villages, benches at scenic stops, and reflective chevrons on winding trails. Clipping a cone sends it tumbling with a hollow knock. Fixed roadside objects such as guardrails and barricades can stop the car. The map checks for obstructions before placing you.

## Driving

Use **A** and **D** to steer, **S** to brake and **R** to recover. You control the wheel through every bend in manual mode. **C** turns on cruise control, which steers in the left lane and slows for bends, bumps and humps. Cruise uses your current speed as its target, or 60 km/h if you start below 10 km/h. Steer, use either pedal, pull the handbrake or press **C** again to take over.

Hold either **Shift** key for unlimited nitro. It supplies its own throttle and cancels cruise. Release to coast, or keep **W** held to return to normal acceleration. The boost can reach about 374 km/h on level asphalt. It has no cooldown or fuel meter. Braking, reversing and switching the engine off cut the boost.

You can press **C** while holding **W**, then release **W**. A fresh press of **W** returns control to you.

Both lanes now carry sedans, police cruisers, ambulances, box trucks, buses and articulated semis. Each direction draws from its own shuffled mix. Allow extra room for a semi's trailer as it follows the cab around a bend.

Slower vehicles keep left. Move into the right lane when it is clear, then steer back left once the whole car is past. Clean passes appear in the pause menu. Cruise matches the speed of the car in front and resumes the set speed when the lane clears. Take the wheel to overtake.

Oncoming drivers flash their high beams in short, uneven bursts and sound the horn if you stay in their path. They may brake and move towards the verge.

A hard rear impact transfers speed into the vehicle ahead. A head-on hit can knock you backwards, especially against a truck or coach. Both vehicles roll out under braking. You can steer through the slowdown. If you held the accelerator through the hit, steer clear or release it and press again to drive. Only the damaged traffic vehicle smokes and flashes its hazards. Once it stops, it stays solid. Hold **S** to back away or press **R** for manual recovery. A gentle tap costs speed and cancels a clean pass.

Watch for the yellow hump sign and white approach arrows. Broad striped humps give a longer suspension movement than the short black-and-yellow bumps. Each axle makes a separate sound as it crosses. The raised reflectors beside the centre and edge lines click under individual tyres.

On the endless drives, you can recover on an open shoulder up to 7.35 metres from the road centre. Stay beyond that limit for more than 0.42 seconds and the dashcam cuts to static for 0.38 seconds as the car returns to the left lane at a stop. Guardrails still stop you where they border the road. Press **R** to return manually.

Press **Esc** for controls, trip information and settings. Try **Settings → Weather now → Thunderstorm** to see rain and lightning. **T** cycles through sky presets.

### Choose a road

**Road trip** starts in the forest. Keep driving to reach the open canyon, the cliffside highway and then another stretch of forest. Each landscape lasts roughly two kilometres, with gradual transitions over the last half kilometre. The next lap generates new bends and scenery.

- **Pine Forest** and **Red Canyon** have homes on both sides of the road. Look for the different gables, garage doors, fenced gardens and paved driveways. Each address keeps its layout when you reverse.
- **Pacific Coast** has raised houses on the right, with glass living rooms, timber terraces and an occasional pool. On the left, speedboats leave wakes near shore while freighters and ferries follow a deeper channel. Try the first bend at sunset to see the pool and house lights come on.

| Pine Forest at midday | Red Canyon at dusk |
| --- | --- |
| ![A blue gabled house, white picket fence and open driveway](docs/pine-home.jpg) | ![Warm lights over the porch and garage as the moon rises](docs/canyon-evening.jpg) |
| **Pacific Coast offshore** | **Pacific Coast at sunset** |
| ![Two speedboats passing a container ship off the cliffs](docs/ocean-traffic.jpg) | ![A raised glass beach house with a pool and timber deck](docs/coastal-home.jpg) |

The camera is angled sideways for these close-ups. You can drive on the road and shoulders. The houses and boats are part of the scenery.

### Holiday lights

Press **X** to cycle through **Off → Christmas → Halloween → Off**, or choose **Esc → Settings → House decor**. The game remembers your selection in this browser. The same houses stay in place when you switch.

| [Christmas in Pine Forest](http://127.0.0.1:5173/?road=forest&sky=midnight&decor=christmas&lights=low) | [Halloween in Red Canyon](http://127.0.0.1:5173/?road=canyon&sky=sunset&decor=halloween) |
| --- | --- |
| ![Snowman, candy canes and a lit fir next to a decorated porch](docs/christmas.jpg) | ![A giant skeleton, spider, ghosts and glowing pumpkins outside a house](docs/halloween.jpg) |
| Neighbouring bulbs take turns lighting up along the roof, fence and tree. Look for blinking stars, wreaths and wrapped presents. | Orange and purple lights flicker in uneven bursts. Watch the porch ghosts sway and the skeleton’s eyes blink. |

### Drive links

Press **G** to jump between drives, or open **Esc → Roads**. Picking a single landscape keeps you there indefinitely. Switching roads puts you in the left lane at the beginning of that road. Trip distance, the sky and weather are preserved. Cruise retains its speed setting and slows for the first bend if needed.

Combine launch options to share a drive. For example, `/?road=coast&sky=overcast&weather=storm` starts on the coast in a thunderstorm. Weather and daylight continue to change as you drive.

| URL option | Values |
| --- | --- |
| `road` | `island` (default), `trip`, `forest`, `canyon`, `coast` |
| `sky` | `midnight`, `midday`, `overcast`, `sunset` |
| `weather` | `rain`, `storm` |
| `lights` | `off`, `low`, `high` (default) |
| `toy` | `ghost`, `deadpool`, `raccoon`, `off` |
| `decor` | `off`, `christmas`, `halloween` |

### Dashboard figures

Visit `/figures/` on the deployed site or open the [local 3D viewer](http://127.0.0.1:5173/figures/) with the development server running. The animated models are also available as [Ghost](public/models/ghost.glb) and [Deadpool](public/forest/deadpool.glb).

Use **Esc → Settings → Bobblehead** to choose **Ghost**, **Deadpool**, **Raccoon** or **Off**. Ghost is the default on a new installation. The selection is saved in this browser. The figure is mounted on the left, behind the windscreen. Its feet stay put while its head responds to acceleration, braking, cornering, bumps and impacts. Deadpool also has two smaller independent arm springs.

Click or tap the figure in the car to give it a nudge. This works even when parked with the engine off.

Open [Deadpool in Red Canyon](http://127.0.0.1:5173/?road=canyon&sky=midday&toy=deadpool) or [Ghost on the coast](http://127.0.0.1:5173/?road=coast&sky=midday&toy=ghost) with the dev server running. You can add `toy=ghost`, `toy=deadpool`, `toy=raccoon` or `toy=off` to a launch URL. The normal URL uses the saved selection.

Drag to rotate, scroll or pinch to zoom and tap the toy or press **Bobble** to test its springs. The arrow keys switch models and **R** resets the view. **Save GLB** exports the displayed figure. The GLBs have a four-second animation named **Bobble**. The driving game uses live physics. To make an offline viewer, run `npm run ghost` and open **portable/DashDrive - Figures.html**.

### Handling and drifting

Slow down before a blind crest, or build up speed on the approach to jump it. Each wheel loads and unloads independently. Once the tyres leave the ground, steering, braking and nitro cannot change your trajectory. The springs compress on landing and grip returns as the tyres take the weight.

**Arcade** is the default. It turns in faster, carries more grip at speed and shifts more quickly. Choose **Esc → Settings → Handling → Classic** for slower steering response and more gradual breakaway. **Steering response** changes how much the front wheels turn.

Try the first left bend in Pine Forest at about 60 km/h. Steer with **A**, hold **Space** for about a third of a second and release it as the rear starts to swing out. A longer pull increases the angle. Feed in a little throttle to hold the slide, then ease off or steer briefly in the opposite direction to catch it. Leave more room in the rain. A quick tap makes only a small correction. At parking speed, in reverse or with the wheel straight the handbrake slows the car. Steering or pulling the handbrake disengages cruise.

| Keyboard | Standard gamepad | Action |
| --- | --- | --- |
| W / ↑ | RT | Accelerate |
| Shift | View + RT | Hold for unlimited nitro |
| S / ↓ | LT | Brake, then hold when stopped to reverse |
| A, D / ←, → | Left stick | Steer |
| Space | A | Handbrake, hold briefly while turning to start a drift |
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
| X | | Switch house decor between Off, Christmas and Halloween |
| M | | Open or close the island map |
| O | | Mute or restore sound |
| F | | Toggle fullscreen |
| U | | Keep only the bottom dashcam stamp and any touch controls |
| Esc, P or / | Start | Pause or resume |

**Emergency strobes** are on by default for traffic. Police cars flash their roof bars and grille lights. Ambulances alternate front, side and rear banks, with white scene lights and amber warnings at the back. The flashes light nearby cars and guardrails and reflect in wet asphalt. Turn off **Esc → Settings → Emergency strobes** to disable these flashes on passing vehicles and the roadside patrol car.

Police cruisers switch between a slow wail and a quick yelp. Ambulances use a two-tone siren. The pitch drops as they go by, and the sound moves across the stereo field. Civilian traffic slows down, pulls towards the shoulder and merges back after the responder passes. Give them room. **Emergency strobes** only controls the flashes. **Sound level** controls the audio.

**Your police lights** use flashing red and blue light. They start off. Turning the lights on leaves the siren silent, and switching them off also stops the siren. The lightbar button at the top right reveals the flash pattern and siren controls. With a standard controller, View is the left centre button, also called Back or Select.

**Mobile steering** defaults to **Tilt** on phones and tablets. Hold the device comfortably, tap **Enable tilt** if prompted, then tip the left or right edge down to steer. Use the onscreen pedals and handbrake as usual. Hold the blue chevrons above the accelerator for nitro. Tap **Recenter** to set a new straight-ahead position.

Choose **Settings → Mobile steering → Buttons** to keep the arrows. Your choice is saved on this device. If motion access is unavailable or denied, the arrows stay usable. For tilt, use HTTPS or localhost. You can enable **Touch controls** in Settings on other devices. Sound starts after a click, tap or keypress.

## Camera and weather

- The timestamp uses the device's local date and time. Coordinates track the simulated car in degrees and decimal minutes, starting from the reference fix. The game never requests your location or camera. The REC light and timer simulate a dashcam display.
- The sky follows an 18-minute loop. Sunrise unfolds naturally between Midnight and Midday. Only Midnight, Midday, Overcast and Sunset are selectable. Freeze the sky at any point by disabling the automatic cycle in Settings.
- Set **Oncoming traffic** and **Same direction** independently to Off, Light, Normal or Busy. To practise passing, try Red Canyon with **Same direction** set to Busy and **Oncoming traffic** set to Light.
- Traffic switches its headlights and running lights off at dawn and back on at sunset. **L** controls your own lamps independently. From the starting high beams, press **L** twice to select low beams. Each lamp casts a curved cutoff, with a brighter central patch and extra reach over the left verge. Watch the brake lights brighten as drivers slow for corners, including in daylight. Rain and standing water stretch their reflections across the asphalt.
- Lens softness, colour, noise and exposure apply across the cabin and scenery. The hood and dashboard stay steady during high-speed motion blur, and passing lights catch the dashboard figure.
- Watch for eight unusual warning signs. Pointing the headlights at the reflective yellow panels makes them glow. One sign has an opinion about the horn.
- Every 5–10 minutes of driving, a shower, thunderstorm, fog bank or roadside assistance vehicle can appear. Each draw excludes the last encounter. The countdown stops while paused or parked. A manual weather preview starts a new countdown.
- Wet asphalt reduces grip and dries gradually. Storms have heavier rain, irregular lightning and delayed thunder. Wind and speed shape the rain outside. Drops on the curved glass run down at low speeds and up in fast airflow. Wipers clear the areas swept by the blades.
- In **Esc → Settings**, **Dashcam look** adjusts the muted colors, smoked windshield, lens curvature and softer edges. **VHS grain** controls the moving noise and faint scan lines separately. The defaults are 78% and 23%. Both go down to zero. **Bloom** adjusts the glow around headlights, bright coastlines and the highlighted route on the map. Your choices are saved in this browser when local storage is available.
- **Motion blur** in **Esc → Settings** starts at 45%. It builds gradually above 72 km/h and follows travel and rotation through a drift. The dashboard, hood and timestamp stay sharp. Set the slider to zero to keep the other camera effects, or switch off **Camera motion** to also disable rolling shutter and reduce vibration.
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
| `npm run portable` | Generate the self-contained `portable/DashDrive.html` |
| `npm run ghost` | Regenerate the hosted Ghost GLB and both offline models and package the viewer using Chrome |
| `npm run test:figures` | Test both figures, movement, rotation, mobile layouts and downloads offline after `npm run ghost` |
| `npm test` | Run deterministic vehicle, lighting, route, weather and full-day drive checks |
| `npm run test:browser` | Test the portable build offline in installed Chrome, including touch, HUD and rendered signal light. Build the portable file first |
| `npm run test:controls` | Exercise simulated gamepad buttons and check the portable layout on six mobile viewports |
| `npm run test:tilt` | Simulate phone rotation, motion permission, sensor loss and saved steering preferences in Chrome |
| `npm run test:camera` | Check lens settings, grain, color, and depth-based speed blur at all three detail levels |
| `npm run test:flicker` | Check distant glass, signs and reflective barriers against a high-precision depth reference in Chrome |
| `npm run test:map` | Trace the driving camera through ascent, street zoom, waypoint selection and teleport in Chrome |
| `npm run test:optics` | Measure road illumination, glare, police lighting, bloom and the four sky presets in WebGL |
| `npm run test:traffic` | Check brake lamps and wet reflections at all three graphics levels, the dashboard spring and touch layout |
| `npm run test:fleet` | Check all six models in both lanes, emergency strobes, daylight visibility, roadside spill and wet reflections in Chrome |
| `npm run test:encounters` | Measure the low-beam cutoff, warning flashes, hazards and smoke, then check horn, tyre and impact audio in Chrome |
| `npm run test:shadows` | Check moving shadows with the player parked at each graphics level |
| `npm run test:biomes` | Check road selection, drift, houses, lit windows, waves, boats, wakes and traffic lights in Chrome |
| `npm run test:seasonal` | Check that the drive responds while the shutters are opening, then check house settings, lighting batches and off-road static in Chrome |
| `npm run test:streaming` | Compare WebGL frames before and after road, terrain and floating-origin boundaries |
| `npm run previews` | Regenerate the three road thumbnails from actual in-game views |
| `npm run test:drive` | Run cruise in a real browser with no steering input until 26 seconds after the first scheduled event. Allow up to 11 minutes |
| `npm run format` | Format source code, tests and build scripts |

Set `BROWSER_CHANNEL=msedge` to run the browser tests with Microsoft Edge. Test captures go to `work/checks` and `work/trip`. For static hosting, serve the entire `dist` directory over HTTPS or localhost. Use the portable file when opening the game directly from disk.

## Implementation

- `src/launch.ts` times the title jump and dial rise. `src/instrument.ts` draws the flame and lettering together. A temporary worker animates the intro on supported browsers while the road loads. `src/loading.ts` starts the drive before opening the two shutters and releases their canvases afterwards.
- `src/holiday.ts` builds decorations in the coordinate system of each property. The strings use a single point batch per decorated home. A vertex shader animates the bulbs from the simulation clock, so pausing also freezes the display.
- `src/sim.ts` advances the car, signals, wipers and weather at 120 Hz. The drivetrain uses automatic shifts, speed-dependent steering, slip and wet grip. `src/chassis.ts` integrates gravity, pitch, roll and four damped springs at the same rate. The car can jump, land and lose traction. The model omits rollovers and body deformation.
- `src/island-view.ts` keeps one set of Meridian Island meshes. `src/map-flight.ts` widens the driving camera's view and continuously flattens perspective until map coordinates line up at every elevation. `src/map.ts` draws labels, directions and pins over the WebGL view.
- `src/route.ts` and `src/world.ts` stream a deterministic road in 32-metre sections. Nearby 3D trees transition to distant canopy images rendered from the same meshes. A worker prepares 512-metre landscape blocks, house meshes and shoreline maps ahead of the car. The main thread can build a missing block synchronously after a jump. Objects fade out with distance and the horizon fog matches across terrain, sky and water.
- `src/roadside.ts` places fixtures along each route, leaving junctions and driveways clear. `src/street-models.ts` batches their geometry by road section. At night, the six nearest lamps can light vehicles, nearby surfaces and wet asphalt.
- `src/plots.ts` plans lots and grades the terrain. `src/houses.ts` builds a single indexed mesh per address. Each property shares its entrance and setback with the guardrails, sign placement and foliage. The same lighting and shadow passes cover the road and the buildings.
- `src/coast.ts`, `src/shore.ts` and the ocean shaders animate seven crossing Gerstner waves. `src/navigation.ts` samples the same swell under the hulls in `src/marine.ts`. The ocean shader draws bow waves and prop wash from the vessels’ positions. Balanced and High add screen-space reflections to the sea and swimming pools.
- `src/oncoming.ts` and `src/outbound.ts` manage traffic. `src/fleet.ts` shares vehicle masses and dimensions. `src/impact.ts` resolves impacts using relative velocity, mass and a small rebound, then applies rolling resistance and wet braking. `src/vehicle.ts` places each body and the semi's articulated trailer on the road. `src/traffic.ts` draws each vehicle as a single textured mesh with rolling wheels and working lamps. `src/emergency.ts` synchronises emergency light patterns, coloured spill, reflections and windshield glare. The nearest two active lightbars illuminate the scene. Disabled vehicles add a single instanced smoke draw and pulse their indicators.
- `src/pavement.ts` defines the shape and placement of bumps, humps and studs. It checks the path of each tyre at 120 Hz and feeds the suspension, lamps, camera, dashboard figure and stereo sounds. `src/world.ts` builds the matching geometry. `src/signs.ts` draws the warnings and `src/lightbar.ts` drives the police light patterns.
- `src/mascot.ts` builds the racing raccoon and supplies geometry helpers. `src/ghost.ts` and `src/ghost-mask.ts` make the vinyl Ghost figure from the supplied front photograph. The back and hidden surfaces are inferred. `src/deadpool.ts` reads the prepared model's neck and arm joints. `src/bobble.ts` advances the damped springs at 120 Hz. `src/dashboard.ts` renders only the selected figure in two draw calls. Lens effects and bloom run after compositing the entire cabin.
- `src/render.ts` runs Three.js and WebGL 2. `src/bloom.ts` adapts the [Babylon.js bloom shaders](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/defaultRenderingPipeline) to the same graphics context. The highlight mask feeds two sizes of Gaussian blur. Headlights and both indicator lamps project light onto the scene before bloom.
- The main light casts dynamic shadows using a filtered depth map, updated every frame. At night, headlights cast shadows from a shared central projection. Sunlight uses a stable orthographic projection. Quality settings scale the resolution and the detail of small foliage.
- `src/rain.ts` renders depth-tested rain streaks in a single instanced draw. `src/shaders/tape.frag` uses the depth buffer and camera-space velocity to estimate travel during a short exposure. It composites reflections, motion blur, raindrops, wipers and the cabin into one exposure. Screen-space reflections can only show objects visible in the camera.
- Bloom and `src/shaders/sensor.frag` process the whole exposure. Focus falls off toward the edges and on objects close to the lens. Bodywork, the dashboard and the bobblehead share the road's colour response, chromatic aberration, horizontal jitter and grain. The camera stamp is drawn last.
- `src/motor.js`, `src/acoustics.ts` and `src/sound.ts` synthesize the engine, tyres, impacts, weather, switches, siren and surf with Web Audio. Traffic has separate engine and horn pitches, stereo placement, and Doppler shifts from the speed of approach.

## Models and credits

The six traffic vehicles in [fleet.glb](public/forest/fleet.glb) come from the supplied `scene.glb`. Its metadata contains no author or licence information. The original scene is only needed to regenerate the asset with `node tools/prepare-fleet.mjs "path/to/scene.glb"`. This checks the source hash, separates and scales the vehicles, closes the ambulance's side and rear doors, fits the wheels, glass and lights, and packs the textures for WebGL.

[Deadpool Pinball Bobblehead](https://sketchfab.com/3d-models/deadpool-pinball-bobblehead-48a52b7f44f14adea8cc973a8a0e1830) by [EBisLit](https://sketchfab.com/ebislit) is credited under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) in the supplied model. The adaptation separates connected parts, keeps both eyes attached to the mask, adds a neck joint, weights the three coils and adds a short animation. The original textures are repacked and reduced for the browser. The model's source and attribution are embedded in the adapted GLB.

The processed GLB is included in `public/forest/deadpool.glb`. To rebuild it from the original upload, run `node tools/prepare-deadpool.mjs "path/to/deadpool_pinball_bobblehead.glb"` and then `npm run ghost`. The converter is specific to this model.

The prepared game assets are included. Trees use [EZ Tree](https://github.com/dgreenheck/ez-tree) under MIT. Ground plants, rocks, scanned surfaces and skies use [Poly Haven](https://polyhaven.com/license) CC0 assets. See [credits and source links](public/forest/Credits.txt) and the adjacent license files.

Optional asset preprocessing requires Python with `requests` and `truststore`, plus the npm dependencies. The command `npm run assets` downloads original files into `work/`, checks their hashes and uses meshoptimizer and Sharp to rebuild the browser assets. It is unnecessary for normal development.
