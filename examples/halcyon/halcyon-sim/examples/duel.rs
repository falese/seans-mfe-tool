//! Balance probe: plays the M0 duel under a few allocations and prints how each ends.
use halcyon_sim::{Allocation, Command, Domain, Facing, Outcome, Sim, ENEMY_ID};

fn main() {
    let cases = [
        (
            "balanced",
            Allocation {
                shields: 20,
                weapons: 20,
                engines: 30,
                sensors: 20,
            },
            None,
        ),
        (
            "fighting",
            Allocation {
                shields: 40,
                weapons: 45,
                engines: 5,
                sensors: 0,
            },
            Some(Facing::Fore),
        ),
        (
            "all-guns",
            Allocation {
                shields: 10,
                weapons: 70,
                engines: 10,
                sensors: 0,
            },
            None,
        ),
        (
            "turtle",
            Allocation {
                shields: 70,
                weapons: 15,
                engines: 5,
                sensors: 0,
            },
            Some(Facing::Fore),
        ),
    ];
    for (name, alloc, reinforce) in cases {
        for seed in [1u64, 42] {
            let mut sim = Sim::new(seed);
            sim.submit(Command::SetAllocation(alloc)).unwrap();
            sim.submit(Command::ReinforceShield { facing: reinforce })
                .unwrap();
            sim.submit(Command::SetTarget {
                contact: Some(ENEMY_ID.into()),
            })
            .unwrap();
            for _ in 0..600 {
                let b = sim.bearing_to(ENEMY_ID).unwrap_or(0.0);
                let t = if sim.distance_to(ENEMY_ID).unwrap_or(99.0) > 6.0 {
                    1.0
                } else {
                    0.0
                };
                let _ = sim.submit(Command::SetCourse {
                    heading: b,
                    throttle: t,
                });
                if sim.beams_ready() {
                    let _ = sim.submit(Command::FireBeams);
                }
                sim.step();
                if sim.outcome() != Outcome::Engaged {
                    break;
                }
            }
            let c = sim.view(Domain::Contacts);
            println!(
                "{name:9} seed {seed:3}: {:?} at tick {:3}  our hull {}  shields {}  enemy {}",
                sim.outcome(),
                sim.tick(),
                sim.view(Domain::Hull)["hull"],
                sim.view(Domain::Shields),
                c["contacts"]
                    .get(0)
                    .map(|e| format!(
                        "sh {} hull {} range {}",
                        e["shields"], e["hull"], e["range"]
                    ))
                    .unwrap_or_default()
            );
        }
    }
}
