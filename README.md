# IRONWEAVE — Warehouse Robotics Digital Twin

An independent, browser-based robotics engineering prototype by **Pranav Chirag Patel**. IRONWEAVE follows a case from a warehouse work order through autonomous dispatch, routing, pickup, transport, delivery, incident recovery and service commissioning. It combines a true interactive WebGL warehouse, an explainable optimization engine, concept mechanical CAD, analytical sizing, and hardware-independent control logic.

**Live demo:** https://ironweave-robotics-twin.vercel.app/  
**Repository:** https://github.com/pranavp2418/ironweave-robotics-twin

> Educational simulation, not a deployed warehouse system, production robotics control platform or safety-certified design. No affiliation with Symbotic, Boston Dynamics, or any other robotics vendor. The AI layer is heuristic optimization and graph search; there is no trained ML model. All operational metrics come from simulated runs.

## Try it in two minutes

1. Open **Live operations**. Eight autonomous mobile robots (AMRs) execute virtual pick/putaway orders across 24 inventory faces, two inbound and two outbound docks. Orbit the true 3D scene, select a robot, and inspect telemetry.
2. Generate 10 orders or choose **Demand surge**. Close the cross-aisle and watch collision-aware route replanning. Use **Heat** to inspect traffic.
3. Inject a LiDAR fault on a robot. The unit stops, its mission is held, and the fault is logged. Recover it; test the latched global E-stop.
4. Visit **CAD & mechanics**. Orbit/explode the concept assembly, vary geometry, load, speed, acceleration and grade. Run **Auto-size design** to search feasible combinations, apply the envelope to new assignments, and export the design JSON or current conceptual STL mesh.
5. Visit **Service & safety** to stage a simulated firmware upgrade on an idle unit and run six acceptance checks.
6. Visit **Performance** and benchmark FIFO against adaptive dispatch on identical initial seeds.

## Architecture

```text
  Work-order generator + virtual inventory / WMS
                 │ (reserve units, SKU, destination, priority)
                 ▼
  Adaptive task assignment (distance + battery + risk − urgency − aging)
                 │
                 ▼
  A* routing with congestion penalty / occupancy interlocks
                 │
                 ▼
  AMR state machine → move → pick → deliver → release inventory reservation
                 │                  │
                 ├─ fault / E-stop ─┴─ recovery / charge / simulated service
                 │
                 ▼
  Telemetry + audit events + performance experiment
                 │
       WebGL digital twin and operator console
                 ▲
     CAD design envelope → payload and speed constraints
```

## Engineering artifact layout

| Path | Purpose |
|---|---|
| `web/` | Zero-dependency browser application. Pure JavaScript engine, WebGL renderer and responsive operator UI. |
| `web/assets/iw-amr-01.step` | 26-part CadQuery assembly in STEP format. |
| `web/assets/iw-amr-01.stl` | Baseline triangulated geometry, mm. |
| `web/assets/iw-amr-01.urdf` | ROS-style concept robot description: base, wheels, LiDAR and lift. |
| `web/assets/bom.csv` | Quantity-accurate concept bill of materials, no supplier claims. |
| `engineering/cad/generate.py` | Parametric CAD source and variant exporter. |
| `engineering/robot/controller.hpp` | C++17 drive-control model with differential kinematics, acceleration bounds, watchdog and latched fault inhibit. |
| `engineering/robot/controller_test.cpp` | C++ controller assertions and odometry check. |
| `docs/engineering.md` | Calculations, dimensions, interfaces, limitations and validation. |
| `docs/commissioning.md` | Risk analysis, fault recovery, release and project acceptance plan. |
| `tests/` | Deterministic simulation, validation, browser smoke test. |
| `web/assets/validation.json` | Reproducible baseline benchmark data. |

## Reproducible model results

For seed 42, 360 simulated seconds, 63 generated orders (identical demand):

| Metric | FIFO | Adaptive |
|---|---:|---:|
| Completed orders | 35 | 58 |
| Average completed-order cycle | 56 s | 45 s |
| Congestion wait steps | 1,537 | 475 |
| Queued orders at end | 20 | 0 |
| Simulated energy | 40.7 Wh | 56.9 Wh |
| Cell collisions | 0 | 0 |

This is one deterministic scenario, not evidence of production gains. The adaptive policy trades more simulated energy use for higher completion. Re-run from Performance or `npm run benchmark`.

## Run locally

Requirements: Node.js 20+ and Python 3.11+ (for optional local serving/CAD), C++17 compiler for controller tests. No npm runtime dependency, external services, account or API key.

```sh
npm test
npm run benchmark
npm run build
npm run serve          # http://localhost:8080
g++ -std=c++17 -O2 -Wall -Wextra engineering/robot/controller_test.cpp -o /tmp/iw-controller
/tmp/iw-controller
```

To regenerate actual mechanical CAD from a design exported by the web app:

```sh
python -m venv .cad-env
source .cad-env/bin/activate
pip install -r engineering/cad/requirements.txt
python engineering/cad/generate.py --out web/assets
python engineering/cad/generate.py --config ironweave-amr-design.json --out variants/my-design
```

The web scene is a live procedural concept representation, not a STEP geometry importer. The downloadable baseline STEP/STL are checked CAD outputs. The current variant STL is a browser-generated concept mesh; export parameters and rerun CadQuery for a custom B-rep STEP variant. Motor, battery, structural and sensor components are representative placeholders. No electrical schematic, stress FEA, actuator calibration, SLAM, certified safety PLC, hardware integration or physical tests are claimed.

## Why this project

The system is designed to be explainable at an interview: orders, routing, mechanical calculations, control interfaces, fault handling, measurable operations, and acceptance checks are all linked rather than being separate disconnected demos.
