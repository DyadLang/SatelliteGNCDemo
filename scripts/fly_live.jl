# Watch the flight software fly the satellite, and disturb it, in a web browser.
#
#     julia +dyad-3.6.0 --project=. scripts/fly_live.jl [port]
#
# In Dyad Studio, run the analysis `FlyLive` instead: it shows the same view in a tab.
# The simulation flies the C code generated from Dyad, so it needs a C compiler.
using SatelliteGNCDemo

println("Preparing the simulation (about a minute)...")
view = SatelliteGNCDemo.fly_live(SatelliteGNCDemo.Simulator(duration = 1e7); port = parse(Int, get(ARGS, 1, "8321")))
println("Open $(SatelliteGNCDemo.address(view))   (Ctrl-C stops)")
Base.exit_on_sigint(false)
try
    wait(view.task)
catch err
    err isa InterruptException || rethrow()
end
