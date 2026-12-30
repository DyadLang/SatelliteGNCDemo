# The flight software in detail

How the models are built, how the C code is made and checked, and the results at the default limit of 2°/s.
The equations are in [`algorithm_description.md`](./algorithm_description.md).

## Start with the simple loop

`TestFullGNCSim` flies the same kind of turn with ideal torque and no timing, noise or
thrusters. It shows guidance, navigation and control as four blocks:

![Profile, controller, spacecraft and observer](./layout/TestFullGNC.png)

A Luenberger observer estimates how fast the craft turns by running a small model of it
beside the real one, so the controller can damp a spin nobody measures.
[`simple-loop.md`](./simple-loop.md) explains the design.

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

## From Dyad blocks to flight code

Each cycle, `FlightSoftware` rejects bad measurements, estimates attitude and gyro offset
with a Kalman filter, picks a mode (detumble, slew, settle, hold or safe), plans the turn,
computes the torque and shares it among the eight jets.

![Diagram of the flight software](../media/diagrams/FlightSoftware.png)

```sh
dyad compile .
julia +dyad-3.6.0 --project=. scripts/generate_flight_code.jl
```

This writes the C to [`flight/generated/`](../flight/generated) and compiles it. The result
is a 57 kB library that needs no Julia, and it remembers everything in one struct.

**Tracing it.** Every equation in `gnc.c` has a comment naming its Dyad signal, and
[`trace.csv`](../flight/generated/trace.csv) gives the C line, the component and the Dyad source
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

![Angle from target, turn rate, gyro offset error and propellant over the 80 s mission](./images/mission.png)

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
