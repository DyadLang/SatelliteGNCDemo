# SatelliteGNCDemo

<img src="./assets/icon.svg" width="96" align="right"/>

![The satellite turning to face Earth while the page shows its mode, pointing error and turn rate](./docs/images/live.gif)

*Recorded from the live view, at about 9 times real time. [Fly it yourself](#fly-it-live).*

<!-- story:start sources=f0fd8b0fd1be body=dddf5232584a - generated from deck/deck.json; edit that and build the deck again -->
**Satellite Attitude Control: Effect of the Turn Rate.** One Dyad model of the satellite, its sensors and its flight software.

## Problem

The satellite turned too fast for its camera (the star tracker). Above 4.01°/s, the star tracker cannot measure direction. After 5 s without a measurement, the flight software stops the turn. A lower turn rate prevents the stop, but the turn takes more time.

**Requirement:** Select the turn rate limit (2, 3, 4 or 5°/s) with the shortest 153° turn, below 4.01°/s and with no stop. Random missions meet six limits.

## Model

A 60 kg satellite with a star tracker, a gyro, eight thrusters and sunlight. The flight software operates 10 times each second.

![Satellite mission diagram](media/diagrams/GeoMission.png)

## Result

**Of the four limits, 3°/s gives the shortest 153° turn that meets the requirement.**

![Turn rate against time](media/readme-result.svg)

| Result | Value |
|---|---|
| On target at 3°/s. At 5°/s, the satellite is on target after 72 s. | 63 s |
| Propellant at 3°/s. The turn at 5°/s uses 15.6 g. | 4.7 g |
| Random missions at 3°/s that met all six mission limits, of 1,000 | 1,000 |

A higher limit does not always give an earlier arrival, because the star tracker loses the stars and the software stops the turn. At 4°/s, the satellite is on target after 52 s, but its turn rate is more than the star tracker limit. One model of the sensor and the software shows this effect during design. The study is for a rigid satellite.

**Limits:** Simulation of a rigid satellite, with no comparison with flight data. The C code is not qualified for flight.

**Technical notes:** [`docs/notes.md`](docs/notes.md) discusses the model, the decisions behind it and what we learned.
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
To fly another limit, change it, then follow [From Dyad blocks to flight code](./docs/flight-software.md#from-dyad-blocks-to-flight-code).

The 153° turn of the turn rate study starts from another attitude than the default mission:

```julia
using SatelliteGNCDemo: Simulator, fly, verify, MissionTruth, ReleaseTruth, TARGET, Vec3, qmul, turn

start = qmul(TARGET, turn(deg2rad(150), Vec3(0, 0, 1)))
verify(fly(Simulator(duration = 160.0), MissionTruth(release = ReleaseTruth(attitude = start))))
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

- [`docs/flight-software.md`](./docs/flight-software.md): the models, the C code and its checks, and the results of 1,000 random missions
  at the default limit
- [`docs/algorithm_description.md`](./docs/algorithm_description.md): the equations and
  numbers behind each part of the flight software
- [`docs/simple-loop.md`](./docs/simple-loop.md): the simple loop
- The live view uses [three.js](https://threejs.org) (MIT) and coastlines from
  [Natural Earth](https://www.naturalearthdata.com) (public domain)
- [`docs/layout/LAYOUT_NOTES.md`](./docs/layout/LAYOUT_NOTES.md): how the diagrams are laid out
- [Dyad 3.6 validation report](./docs/upgrade-3.6-validation.md): versions, checks and the
  comparison with 3.5
- The approach follows Nik Descher's JuliaCon 2026 talk,
  [From Design to Orbit: Julia-Powered GNC for GEO Satellites](https://www.youtube.com/watch?v=i4ZV06SoTcM)
