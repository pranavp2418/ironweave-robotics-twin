# Engineering specification · IW-AMR-01 / IW-FC-01

## Scope
A conceptual case-handling warehouse twin. The virtual facility uses a 23 × 15 grid with 1.25 m cells (28.75 × 18.75 m), 48 occupied rack cells, 24 pick faces, two receiving and two shipping stations, eight individual charger cells and eight AMRs. Rack interiors are impassable. Each mission moves one case.

### Requirements and model decisions
| ID | Requirement | Implementation |
|---|---|---|
| SYS-01 | Fulfill pick / putaway orders and preserve accounting | Reservation ledger and state transitions |
| SYS-02 | Avoid same-cell collisions and edge swaps in the grid | Two-phase occupancy interlock |
| SYS-03 | Replan around an excluded cell and congested routes | A* and decaying heat penalties |
| SYS-04 | Hold mission during fault; recover without duplication | Latched state and retained work order |
| SYS-05 | Compare assignment policies under identical demand | Seeded independent 360-step runs |
| SYS-06 | Design envelope affects new mission assignment | Payload gating; discretized speed credit |
| SYS-07 | Service only a non-working, healthy unit | Staged dwell, validated version update |
| SYS-08 | CAD model and BOM reusable outside browser | CadQuery solids, STEP, STL, URDF, CSV |
| SYS-09 | Inspect runtime status, export evidence | JSON event log, CSV order export, telemetry |

## Mechanics and mechatronics
Baseline chassis 720 × 920 mm, wheel radius 120 mm, unloaded concept mass 58 kg, maximum conceptual payload 60 kg, battery 48 V × 20 Ah = 960 Wh, dual geared motor concept (12:1, 82% assumed efficiency). CAD solids represent packaging, not verified hardware. The full exported assembly including wheels is wider than the chassis. CAD coordinates are mm, browser sizing values SI.

Analytical model:
- Total mass = chassis + payload.
- Tractive force F = m[a + g(Crr + effective grade)], approximation for low slopes and constant acceleration.
- Shaft torque per motor = F r/(2 G η), equal drive load and no slip.
- Wheel RPM = 60v/(2πr); motor RPM = G × wheel RPM.
- Cruise power = [mg(Crr + grade)v]/η + 32 W conceptual auxiliaries.
- Estimated runtime = 0.8 × battery Wh / cruise W.
- Stopping distance = v × 0.15 s latency + v²/(2 × 0.85 m/s² assumed deceleration).
- Weighted center-of-gravity height = (58 × 0.13 + payload × 0.46)/(58 + payload).
- Analytical transverse tip margin = ((width/2 − 0.04)g)/(CoG height × (acceleration + g grade)).
  The formula is a simplified worst-direction quasi-static ratio; it is not a validated tip model.

Envelope criteria: payload ≤ 60 kg; shaft torque ≤ 1.8 N·m; computed stop distance ≤ 1.20 m; tip margin ≥ 1.5. These are chosen conceptual targets, not legal or industry safety limits. Real systems require motor curves, braking verification, contact dynamics, mechanical analysis, thermal testing, hardware safety-rated devices and hazard analysis.

Design optimization: enumerates width, length, wheel radius, acceleration and speed candidates below the requested speed. Rejects packaging and mechanical constraints, minimizes a transparent weighted score (footprint, torque, cruise power, deviation from requested speed/acceleration). This is deterministic engineering optimization, not generative ML. Exports parameter JSON for regeneration with CadQuery.

C++ controller: vL=(v−ωb/2)/r, vR=(v+ωb/2)/r; bounded velocity and acceleration; proportional wheel-limit normalization; explicit reset required after heartbeat, lidar, thermal, voltage, permit, invalid-input or emergency-stop latch. Midpoint differential odometry integration provided. Hardware actuation is not connected. It is a separate executable model, not compiled into the browser's discrete movement engine.

## Software and robot behavior
- Fixed time step = 1 simulated second. At the default 1.25 m/s grid speed, one cell per tick.
- Start occupancy and accepted destinations are reserved until the next tick. Conservative behavior prevents swaps but may wait; it is not global optimal multi-agent pathfinding.
- A* uses admissible Manhattan heuristic, Manhattan neighbors, fixed obstacles and bounded congestion cost. Occupied destinations are blocked; when no path is currently available the robot waits and retries. Aging dispatch priority improves fairness but does not formally prove liveness.
- Pick reserves available inventory at task creation. On pickup physical virtual count decreases and reservation releases. Putaway reserves destination capacity, then increases inventory on drop.
- Adaptive assignment computes a heuristic score; the FIFO comparison assigns in arrival order.
- Faults transition to FAULT and hold task. Recovery requires acknowledgment and released simulated fleet stop. At simulated E-stop time advances but mission state is frozen. Real fault clearance requires safety procedures not represented here.
- Risk estimate is derived from SOC, motor temperature and wait steps; it is not probability calibration or an ML diagnosis.
- State of charge is intentionally accelerated for demo. Reported energy uses simplified motor/aux power over modeled time, so SOC and energy are not a calibrated battery model.
- Firmware service is a modeled dwell/version change and not a real firmware update.
- CAD envelope caps new dispatch payload and discrete travel speed. Existing assigned loads remain held as-is; this is not a live reconfiguration of physical equipment.
- No PLC, sensors, cloud DB or backend needed. All state runs in browser memory and resets on reload. No data sent to a server.

## Validation and future work
Node's test runner checks path legality, deterministic benchmark, five seeded runs (3,000 steps), occupancy, edge swaps, inventory bounds/conservation, fault and global E-stop state, dynamic obstruction, upgrade and design gating. The C++ executable checks acceleration, steer, sensor latch, explicit reset, heartbeat, E-stop, invalid inputs and odometry. CAD kernel verifies positive-volume valid part topology.

Future work: time-expanded reservations, explicit deadlock backoff, ROS 2/Gazebo physics, sensor simulation, closed-loop control on real encoders, measured battery model, validated motor/gear selection, structural FEA and certification process. Do not deploy to a live machine.
