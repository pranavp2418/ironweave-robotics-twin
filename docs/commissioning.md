# Commissioning & lifecycle playbook — simulation

This design is for the virtual prototype. It is not a replacement for site safety procedures or applicable standards.

## Project execution stages
| Gate | Outcome | Evidence |
|---|---|---|
| G0 Requirements | Confirm functional constraints, inventory/data schema | SYS-01 to SYS-09 |
| G1 Mechanical baseline | CAD source, export and BOM reviewed | STEP/STL/URDF, CAD topology JSON |
| G2 Software integration | Deterministic WMS and fleet workflows | Node tests, controller assertions |
| G3 Dry-run acceptance | Model interlocks and conservation demonstrated | Service page checks, scenario replay |
| G4 Fault and upgrade | Diagnose simulation events, recover and validate upgrade | Event log export, service gate |
| G5 Operations handover | Compare baseline/adaptive and communicate tradeoffs | Benchmark JSON, order CSV |

### Risk register (concept FMEA)
| Mode | Effect | Detection modeled | Mitigation modeled | Residual gap |
|---|---|---|---|---|
| LiDAR heartbeat timeout | Loss of localization confidence | Injected sensor fault | Robot motion gate, retain mission, explicit acknowledgment | No sensor measurement or safety-rating |
| Drive overtemperature | Drive unavailable | Synthetic temperature threshold | Latched inhibition & recovery | No physical thermal model |
| Undervoltage | Mission interrupted | Estimated SOC threshold | Charge dispatch, fault latch | Accelerated battery model |
| Network heartbeat loss | Commands stale | Injected event / C++ watchdog | Drive inhibit, explicit reset | No network transport or real controller |
| Blocked aisle | Congestion, delayed orders | Dynamic exclusion cell | A* replanning, cell reservations | No continuous collision geometry |
| Duplicate pick or drop | Inventory discrepancy | Conservation assertions | Reservation and task state | No persistent WMS / idempotency across crashes |
| Unsafe upgrade | Robot available mid-service | Service gate | Exclude unit from dispatch during dwell | No signed packages, hardware rollback, live acceptance |

## Demo incident
1. Select an active robot and inject a LiDAR heartbeat timeout.
2. In the inspector, verify FAULT, zero modeled motion, retained mission and the critical event.
3. Observe other robots replan around the held robot.
4. In Service & safety, acknowledge recovery. The robot resumes its existing mission.
5. Latched fleet E-stop blocks every robot. Release before recovering local faults.
6. Export runtime audit evidence.

## Simulated upgrade rollout
Select an idle or charging unit, validate availability, stage 2.5.0, wait for service completion and observe it reenter the assignment pool. The service gate rejects a busy, faulted, or fleet-stopped unit. This models the project coordination concept only; there is no device firmware, signature, flashing or production rollback.

## Interview walkthrough
Lead with one case and one robot. Show order creation, adaptive assignment, A* path, receipt/delivery accounting, and the operator's event record. Then deliberately disrupt one aisle or robot, explain the state transition:

IDLE → TO_PICK → PICKING → TO_DROP → DROPPING → IDLE  
Any unit may enter FAULT; recovery resumes a held pickup or delivery mission. Low SOC selects a charge route. Idle healthy units may enter SERVICE.

Close on CAD: choose load, run auto-sizing, export parameters, apply envelope, and show the effect on new work-order dispatch. Explain why discrete safety checks are not proof of physical safety and what hardware validation would be required.
