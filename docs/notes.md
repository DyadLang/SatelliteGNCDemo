# Technical notes

These notes record what we learned about the turn of a small satellite that measures its attitude with a star tracker. They are for an engineer who wants to check, change or reuse the work. The equations and gains of the flight software are in [`algorithm_description.md`](algorithm_description.md).

## The failure depends on the angle of the turn

The star tracker gives no attitude above 4.01°/s (0.07 rad/s). The flight software accepts 5 s without an attitude, then stops the turn. Both rules are reasonable alone. Together, they make a fast turn slow.

The guidance speeds up at α = 0.5°/s², coasts at the limit ω and slows down. If the satellite reaches ω, the time above the star tracker limit L is

`t_above = θ/ω - ω/α + 2(ω - L)/α`

With ω = 5°/s, `t_above` is 5 s at a turn of θ = 55°. We flew turns on both sides of this value:

| Turn at 5°/s | Time above 4.01°/s | Stops | On target |
|---:|---:|---:|---:|
| 52.2° (standard mission) | 4.3 s | 0 | 26.6 s |
| 55.7° | 5.0 s | 0 | 27.2 s |
| 56.7° | 5.2 s | 1 | 34.3 s |
| 92.6° | 8.8 s | 1 | 43.3 s |

**The standard mission does not show the problem.** At 5°/s, it is on target in 26.6 s with no stop, and looks better than at 2°/s. The failure appears only in longer turns. For a random release attitude, the equation predicts that 95% of the turns are longer than 55°. In the simulation, 190 of 200 random missions stopped.

Select test cases from the time constants of the fault logic, not only from the nominal mission.

## Why the limit is 3°/s and not 4°/s

At 4°/s, the 153° turn takes 52.0 s instead of 62.7 s, with no stop. We rejected it because the margin is only 0.01°/s. The turn rate overshoots by 0.05°/s when the acceleration ends, so the star tracker loses the stars for 1.1 s. This occurred in 198 of 200 random missions. The software tolerates it, but a small change in the star tracker or the thrusters could remove the margin.

At 3°/s, the highest turn rate in 1,000 random missions was 3.06°/s.

## What the stops cost

With an ideal star tracker, the 153° turn at 5°/s takes 46.6 s and 6.1 g of propellant. With the real limit, it takes 71.7 s and 15.6 g. Each of the three stops brakes the satellite, waits and accelerates again. Propellant pays for changes of turn rate, not for angle, so the repeated starts dominate.

This also explains why a higher limit used more propellant. From the start of the turn, 2, 3 and 4°/s use 1.9, 2.5 and 3.2 g. The first 2.2 g only stops the spin from the release.

In 12 of 200 random missions at 5°/s, the propellant was more than the 20 g limit. All 200 were still on target within the time limit, so a check of the arrival time alone would pass a design that fails.

## Model decisions

- **Rigid body.** Inertia is 10, 8 and 6 kg m². The control bandwidth is 0.71 rad/s. This is acceptable only if the first bending mode of the panels is much higher, which we have not checked.
- **Averaged thrust.** Each thruster gives a constant force over the 0.1 s cycle, in proportion to its open time. This gives the correct impulse, but no ripple inside a cycle. Valves open and close with no delay.
- **Star tracker limit as a step.** A real star tracker becomes noisier as the images smear, then loses the solution. The step puts too much weight on the exact value of 4.01°/s, which is an assumption, not data from a product.
- **Gyro with noise and constant offset only.** There is no scale factor error. This matters for the first next step below.

## Numerical detail

- The equations of motion are solved with an adaptive method, with relative and absolute tolerances of 1e-9. The software runs every 0.1 s and holds its commands between cycles.
- The star tracker is sampled every 0.1 s, so the solver does not need to find the exact time when the turn rate crosses the limit.
- **Use an angle formula that is correct for large turns.** An earlier version calculated the angle between two attitudes as twice the length of the vector part of the quaternion. This is correct only for small angles: it gave 111° for a turn of 153°. The mission limits use small angles and were not affected, but the plots were wrong. `2 atan2(|v|, |s|)` is correct at all angles. The integral of the turn rate found the error.

## Verification

- With no torque, the turn rate agrees with the exact solution for a free rigid body to 1e-12°/s after 10 minutes. The direction of the angular momentum moves by 5e-8°.
- The time of the turn agrees with `θ/ω + ω/α`: 56.9 s for 153° at 3°/s, in the equation and in the simulation.
- **Not verified:** nothing is compared with flight data or hardware. The thruster, sensor and sunlight parameters are typical values that we selected.

## To change it

- **Turn rate limit** (`slew_rate`): stay below the star tracker limit by more than the overshoot of 0.05°/s.
- **Waiting time** (`patience`, in cycles of 0.1 s): it sets the angle where the stops start.
- **Acceleration** (`slew_accel`): the thrusters limit it. A higher value shortens the turn and increases the overshoot.

## Next steps

None of these is done.

1. **Continue the turn on the gyro.** The 5 s wait causes the stops, but by hand calculation, gyro noise adds only about 0.002° in 25 s. Add a gyro scale factor error first, because it grows with the angle and sets the true limit. This shows whether a longer wait makes 5°/s safe, which is a better design question than the choice of a turn rate. It needs a scale factor from a gyro data sheet.
2. **Replace the step in the star tracker with noise that increases with turn rate.** This shows whether 3°/s keeps its margin with a real sensor. It needs accuracy against turn rate from a data sheet.
3. **Add flexible panels.** Each start and stop can excite them, so the stops at 5°/s could also damage the pointing. It needs the frequency and damping of the first mode.
