# Apex Rush

[Drive at Bayfront](https://nafis-tamim.github.io/apex-rush/)

![In-game cockpit view approaching the first corner at Bayfront](cockpit.webp)

An independent open-wheel browser racer. Drive car 27 around a fictional 2.98 km waterfront circuit with 14 corners. All game code, fonts, art and engine dependencies are served from this repository.

## Start a session

Select Arrows, Tilt or Wheel. Race setup switches between a single-lap sprint, three or five laps against seven computer drivers, and a solo time trial. Hold the accelerator during the five lights. The car launches at lights out. Set a faster time on the same surface and assist level to replace your personal best on this device.

| Action | Keyboard | Touch |
|---|---|---|
| Drive | Up or W | Hold Gas |
| Brake | Down, Space or S | Hold Brake |
| Steer | Left / Right or A / D | Arrows, rotate the wheel or tilt the phone |
| Energy deployment | Shift or E | Hold ERS while accelerating |
| Camera | C | Camera button |
| Recover | R | Pause → Recover car |
| Pause | Escape or P | Pause button |

Sport steers toward your chosen line and applies corner braking. Choose Guided for stronger assistance. In Pro you control the steering and braking directly. Automatic shifts, ABS, traction control and yaw damping remain active. Tilt needs a supported motion sensor, HTTPS and permission. Center recalibrates it. Landscape is recommended on mobile.

Choose Auto to adjust quality with frame time. Wet surfaces use planar reflections on Balanced, High and Ultra. Low omits reflections, bloom and light shafts. Ultra can be demanding, particularly on phones.

Browsers without WebGL 2 automatically use Portable graphics with Canvas 2D. This mode projects the same track and cars using artwork rendered from the 3D models. It keeps the simulation, event modes and controls, with simpler effects, fixed mirror scenery and a resolution cap. The full 3D effects and live rear camera require WebGL 2.

## Development

Serve the repository root over HTTP with `python3 -m http.server 8097` and visit http://localhost:8097. Use a recent browser with WebGL 2 for the full 3D renderer. Run the physics tests with `npm test` on Node.js 20 or later. No package installation or build step is required.

The simulation uses a fixed 120 Hz single-track model in track-relative coordinates. It models front and rear slip angles, combined lateral and longitudinal traction, downforce, drag, load transfer, braking and energy recovery. Opponents use a distance-based corner speed profile. This is a game model, with simplified collisions and a flat road. It has no licensed vehicle telemetry or manufacturer affiliation.

Rendering uses procedurally instanced scenery, textured physically based materials, dynamic cockpit instruments, a rear camera feed, wet-road planar projection, screen-space light scattering, emissive bloom and a color grading pass. Engine and tire sounds are synthesized locally with Web Audio.

## Credits

Original vehicle, track, game interface and generated menu and sky artwork for Apex Rush. Three.js r170 is distributed under MIT. The typefaces Barlow Condensed and Space Grotesk are distributed under the SIL Open Font License. License files are included.
