# SatelliteGNCDemo

<img src="./assets/icon.svg" width="96" align="right"/>

![The satellite turning to face Earth while the page shows its mode, pointing error and turn rate](./docs/images/live.gif)

*Recorded from the live view, at about 9 times real time. [Fly it yourself](#fly-it-live).*

<!-- story:start sources=9873bf333fc0 body=026e0773e495 - generated from deck/deck.json; edit that and build the deck again -->
**Satellite Attitude Control: Effect of the Turn Rate.** One Dyad model of the satellite, its sensors and its flight software.

## Problem

The satellite turned too fast for its camera (the star tracker). Above 4.01°/s, the star tracker cannot measure direction. After 5 s without a measurement, the flight software stops the turn. A lower turn rate prevents the stop, but the turn takes more time.

`t_turn = θ / ω_max + ω_max / α`

Time t_turn, angle θ, turn rate limit ω_max and acceleration α. The equation does not include the star tracker.

**Significance**

- **Loss of direction.** Without the star tracker, the software uses only the gyro, which measures turn rate. The error of the calculated direction increases with time.
- **Propellant.** Each stop and each new start uses propellant from a fixed supply.
- **Late discovery.** A test of the turn alone does not show the stop. The sensor and the software cause it together.

**Requirement:** Select the turn rate limit (2, 3, 4 or 5°/s) with the shortest 153° turn, below 4.01°/s and with no stop. Random missions meet six limits.

## Model and analyses

**Satellite mission.** A 60 kg satellite with a star tracker, a gyro, eight thrusters and sunlight. The flight software operates 10 times each second.

![Satellite mission diagram](media/diagrams/GeoMission.png)

**Flight software.** Clocked blocks for navigation, modes, guidance and control. Dyad makes the C code from these blocks.

![Flight software diagram](media/diagrams/FlightSoftware.png)

1. **Turn rate study:** A 153° turn with a limit of 2, 3, 4 and 5°/s, and 200 random missions for each limit.
2. **Standard mission:** A 52° turn with a limit of 2°/s, with and without a loss of the star tracker.
3. **Random missions:** 1,000 missions at 3°/s, flown by the C code, with random mass, sensor errors and release.
4. **Free rotation:** Comparison with the exact solution for 10 minutes.

## Live demonstration

Do this in the dashboard:

> Run the analysis FlyLive. Select Release again. When the clock shows 0:15, select Blind star tracker for 20 s.

**Before.** The star tracker operates during the full turn.

**After.** Saved result. After 5 s without the star tracker, the software stops the turn. When the star tracker operates again, the turn continues.

## Verification

At 3°/s, all 1,000 random missions met the six limits.

| Result | Value |
|---|---|
| Highest turn rate during a turn (max 4.01) | 3.06 °/s |
| Largest propellant use (max 20) | 7.3 g |

**Reference:** Free rotation agrees with the exact solution to 0.000001° after 10 minutes.

**Limits:** Simulation of a rigid satellite, with no comparison with flight data. The C code is not qualified for flight.

## Conclusion

**Of the four limits, 3°/s gives the shortest 153° turn that meets the requirement.**

| Result | Value |
|---|---|
| On target at 3°/s. At 5°/s, the satellite is on target after 72 s. | 63 s |
| Propellant at 3°/s. The turn at 5°/s uses 15.6 g. | 4.7 g |
| Random missions at 3°/s that met all six mission limits, of 1,000 | 1,000 |

A higher limit does not always give an earlier arrival, because the star tracker loses the stars and the software stops the turn. At 4°/s, the satellite is on target after 52 s, but its turn rate is more than the star tracker limit. One model of the sensor and the software shows this effect during design. The study is for a rigid satellite.
<!-- story:end -->

Built with [Dyad](https://help.juliahub.com/dyad).

## Getting started

1. [Download and install Dyad Studio](https://juliahub.com/products/dyad-download), then sign
   in with a free JuliaHub account.
2. Get this demo, which is also part of the [DyadDemos](https://github.com/DyadLang/DyadDemos)
   collection:

   ```sh
   git clone https://github.com/DyadLang/SatelliteGNCDemo.git
   ```

3. Open the `SatelliteGNCDemo` folder in Dyad Studio. This demo needs Dyad 3.6.

For a tour first, download the [slides](./docs/demo-deck.html) and open them in a browser.

The turn rate limit is `slew_rate` in `dyad/flight_guidance.dyad`. It is 2°/s in this repository.
To fly another limit, change it, then follow [From Dyad blocks to flight code](#from-dyad-blocks-to-flight-code).

The 153° turn of the turn rate study starts from another attitude than the default mission:

```julia
using SatelliteGNCDemo: Simulator, fly, verify, MissionTruth, ReleaseTruth, TARGET, Vec3, qmul, turn

start = qmul(TARGET, turn(deg2rad(150), Vec3(0, 0, 1)))
verify(fly(Simulator(duration = 160.0), MissionTruth(release = ReleaseTruth(attitude = start))))
```

## Start with the simple loop

`TestFullGNCSim` flies the same kind of turn with ideal torque and no timing, noise or
thrusters. It shows guidance, navigation and control as four blocks:

![Profile, controller, spacecraft and observer](./docs/layout/TestFullGNC.png)

A Luenberger observer estimates how fast the craft turns by running a small model of it
beside the real one, so the controller can damp a spin nobody measures.
[`notes.md`](./notes.md) explains the design.

## The full mission

`GeoAcquisition` runs `GeoMission`, which has these parts:

| Component | What it models |
|---|---|
| `Spacecraft` | 60 kg body in geostationary orbit, attitude as a quaternion, gravity-gradient torque |
| `SolarPressure` | force and torque from sunlight |
| `ThrusterCluster`, `Thruster` | eight one-way 0.5 N jets, valve pulses, propellant |
| `SkyView`, `StarTracker` | attitude 10 times a second; blinded by fast spin or an outage |
| `Gyro` | turn rate with noise and an unknown offset |
| `SignalSampler`, `SignalHold` | the crossings between continuous time and the 10 Hz clock |
| `FlightSoftware` | the flight software as Dyad blocks |
| `FlightComputer` | runs the C once a cycle |

One of the last two flies each mission, chosen by `backend`.

```julia
using SatelliteGNCDemo
using SatelliteGNCDemo: Simulator, fly, disperse, verify

sim = Simulator(duration = 160.0)               # compiles the model and the C once
verify(fly(sim))                                # the nominal satellite
verify(fly(sim, disperse(7)))                   # random satellite number 7
verify(fly(sim; outage = (15.0, 35.0)))         # star tracker blind for 20 s
```

## Fly it live

In Dyad Studio, run the `FlyLive` analysis. It opens the live view in a tab. The first run
takes longer, because it compiles the model.

The Dyad satellite is the environment, and the generated C code flies it. You can:

- click anywhere, Earth or the Sun to point the antenna there;
- hit the satellite with debris, or blind its star tracker;
- break thrusters, which the software is not told about.

To use a browser instead, run this and open <http://localhost:8321>:

```sh
julia +dyad-3.6.0 --project=. scripts/fly_live.jl
```

The page only draws and sends commands, and the server accepts connections from your own
computer only. If you work on a remote machine, forward port 8321.

## From Dyad blocks to flight code

Each cycle, `FlightSoftware` rejects bad measurements, estimates attitude and gyro offset
with a Kalman filter, picks a mode (detumble, slew, settle, hold or safe), plans the turn,
computes the torque and shares it among the eight jets.

```sh
dyad compile .
julia +dyad-3.6.0 --project=. scripts/generate_flight_code.jl
```

This writes the C to [`flight/generated/`](./flight/generated) and compiles it. The result
is a 57 kB library that needs no Julia, and it remembers everything in one struct.

**Tracing it.** Every equation in `gnc.c` has a comment naming its Dyad signal, and
[`trace.csv`](./flight/generated/trace.csv) gives the C line, the component and the Dyad source
line for each. Parameters keep their Dyad names: `control.Kp` becomes `control_Kp`.

**Checking it.** The same mission can fly either one. Flying the C, here or in the live
view, needs a C compiler (`cc`):

```julia
Simulator(backend = "model")       # the Dyad blocks: model-in-the-loop
Simulator(backend = "generated")   # the C made from them: software-in-the-loop (the default)
```

| Check | Result |
|---|---|
| Generated C against the Dyad blocks, same measurements | identical to the last bit |
| Satellite's path with either one flying | identical to the last bit |
| Generated C built by gcc, clang and for ARM64 (emulated) | identical over 6600 cycles |
| Thruster pulses, added up from the jet positions | give the torque asked for, and no net force |
| Lines of the C step function run by these checks | all 791 |
| MISRA C:2012, checked with cppcheck | 25 findings, listed below |
| Committed C against a fresh export | identical |

`scripts/check_flight_code.jl` measures the coverage and lists the MISRA findings. 24 are
rule 14.4, conditions the checker does not recognise as Boolean. The other is rule 8.7, about
the default parameters being visible to other files. None has been formally justified.

## Results at the default limit of 2°/s

The nominal mission:

![Angle from target, turn rate, gyro offset error and propellant over the 80 s mission](./docs/images/mission.png)

The spin is stopped in 4 s, the turn is flown at a steady 2°/s, and the craft is on
station 36 s after release, having used under 5 g of propellant.

`julia +dyad-3.6.0 --project=. scripts/monte_carlo.jl 1000 6 generated` varies mass,
inertia, thruster strength and alignment, sensor noise, gyro offset, sunlight and the
tumble at release.
All 1000 cases met every requirement:

| Requirement | Limit | Median | Worst | Worst case | Failures |
|---|---:|---:|---:|---:|---:|
| Time from release to on station | 150 s | 76.8 | 102 | 505 | 0 |
| Pointing error on station | 0.1 deg | 0.0193 | 0.0395 | 528 | 0 |
| Residual rate on station | 0.05 deg/s | 0.0219 | 0.0351 | 401 | 0 |
| Distance from the planned path while slewing | 0.5 deg | 0.0555 | 0.175 | 622 | 0 |
| Attitude estimate error on station | 0.02 deg | 0.00239 | 0.00389 | 72 | 0 |
| Propellant used | 20 g | 3.54 | 5.94 | 328 | 0 |

| Check | Result |
|---|---|
| One flight software cycle, on a desktop CPU | under 1 µs typical; a cycle lasts 100 ms |
| Simulation speed | an 80 s mission in about 0.1 s, once compiled |

A failed case is reproducible from its number alone.

## Limits

- The craft is rigid: no flexing panels or sloshing propellant.
- Thrusters open and close instantly, and their force is averaged over each 0.1 s cycle.
- The software points the craft; it does not control the orbit.
- All testing and timing was on a desktop computer, not a flight processor. Neither the C nor
  the tool that writes it has been qualified for flight.

## Tests

`Pkg.test()` checks the simple models against known answers, then flies the nominal, varied
and outage missions, and disturbs a live one. It exports the C again, compares it with the Dyad
blocks, and checks that the jets deliver the torque requested. CI runs these tests, and a
1000-case campaign every night.

## Further reading

- [`docs/algorithm_description.md`](./docs/algorithm_description.md): the equations and
  numbers behind each part of the flight software
- [`notes.md`](./notes.md): the simple loop
- The live view uses [three.js](https://threejs.org) (MIT) and coastlines from
  [Natural Earth](https://www.naturalearthdata.com) (public domain)
- [`docs/layout/LAYOUT_NOTES.md`](./docs/layout/LAYOUT_NOTES.md): how the diagrams are laid out
- [Dyad 3.6 validation report](./docs/upgrade-3.6-validation.md): versions, checks and the
  comparison with 3.5
- The approach follows Nik Descher's JuliaCon 2026 talk,
  [From Design to Orbit: Julia-Powered GNC for GEO Satellites](https://www.youtube.com/watch?v=i4ZV06SoTcM)
