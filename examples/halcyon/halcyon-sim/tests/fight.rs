//! The M0 exit criterion as tests: one ship, one fight, and the power you
//! allocate decides it (examples/halcyon/DESIGN.md §10).

use halcyon_sim::{Allocation, Command, Domain, Facing, Outcome, Sim, ENEMY_ID};

/// A captain who closes to six kilometres, holds there facing the enemy and
/// fires whenever the beams can. Only the power allocation differs between
/// the two policies below.
fn fight(seed: u64, allocation: Allocation, reinforce: Option<Facing>) -> (Outcome, u64) {
    let mut sim = Sim::new(seed);
    sim.submit(Command::SetAllocation(allocation))
        .expect("allocation within capacity");
    sim.submit(Command::ReinforceShield { facing: reinforce })
        .unwrap();
    sim.submit(Command::SetTarget {
        contact: Some(ENEMY_ID.to_string()),
    })
    .unwrap();
    for _ in 0..600 {
        let bearing = sim.bearing_to(ENEMY_ID).unwrap_or(0.0);
        let throttle = if sim.distance_to(ENEMY_ID).unwrap_or(99.0) > 6.0 {
            1.0
        } else {
            0.0
        };
        let _ = sim.submit(Command::SetCourse {
            heading: bearing,
            throttle,
        });
        if sim.beams_ready() {
            let _ = sim.submit(Command::FireBeams);
        }
        sim.step();
        if sim.outcome() != Outcome::Engaged {
            return (sim.outcome(), sim.tick());
        }
    }
    (sim.outcome(), sim.tick())
}

const BALANCED: Allocation = Allocation {
    shields: 20,
    weapons: 20,
    engines: 30,
    sensors: 20,
};
const FIGHTING: Allocation = Allocation {
    shields: 40,
    weapons: 45,
    engines: 5,
    sensors: 0,
};

#[test]
fn power_allocation_decides_the_fight() {
    for seed in [1, 7, 42, 1234, 9001] {
        let (naive, _) = fight(seed, BALANCED, None);
        let (smart, _) = fight(seed, FIGHTING, Some(Facing::Fore));
        assert_eq!(
            naive,
            Outcome::Defeat,
            "seed {seed}: a balanced allocation should lose"
        );
        assert_eq!(
            smart,
            Outcome::Victory,
            "seed {seed}: shields and weapons forward should win"
        );
    }
}

#[test]
fn the_same_seed_and_orders_replay_exactly() {
    assert_eq!(
        fight(42, FIGHTING, Some(Facing::Fore)),
        fight(42, FIGHTING, Some(Facing::Fore))
    );
    let mut a = Sim::new(3);
    let mut b = Sim::new(3);
    for _ in 0..50 {
        a.step();
        b.step();
    }
    assert_eq!(a.view(Domain::Contacts), b.view(Domain::Contacts));
}

#[test]
fn an_allocation_over_capacity_is_refused_in_character() {
    let mut sim = Sim::new(1);
    let err = sim
        .submit(Command::SetAllocation(Allocation {
            shields: 50,
            weapons: 50,
            engines: 10,
            sensors: 0,
        }))
        .unwrap_err();
    assert!(
        err.reason.contains("don't have the power"),
        "{}",
        err.reason
    );
}

#[test]
fn commands_apply_at_the_next_tick_boundary() {
    let mut sim = Sim::new(1);
    let before = sim.view(Domain::Power);
    let at = sim.submit(Command::SetAllocation(FIGHTING)).unwrap();
    assert_eq!(at, sim.tick() + 1);
    assert_eq!(
        sim.view(Domain::Power),
        before,
        "nothing changes before the tick"
    );
    sim.step();
    assert_eq!(sim.view(Domain::Power)["allocation"]["weapons"], 45);
}

#[test]
fn firing_without_a_charge_is_refused() {
    let mut sim = Sim::new(1);
    let err = sim.submit(Command::FireBeams).unwrap_err();
    assert!(err.reason.contains("charging"), "{}", err.reason);
}

#[test]
fn overloading_the_reactor_heats_it_until_it_scrams() {
    let mut sim = Sim::new(1);
    sim.submit(Command::SetOverload { on: true }).unwrap();
    let mut scrammed = false;
    for _ in 0..120 {
        sim.step();
        if sim.view(Domain::Power)["scram"].as_u64().unwrap_or(0) > 0 {
            scrammed = true;
            break;
        }
    }
    assert!(scrammed, "a reactor left overloaded must shut down");
    assert_eq!(
        sim.view(Domain::Power)["capacity"],
        0,
        "a scrammed reactor delivers nothing"
    );
}

#[test]
fn pausing_stops_the_clock_but_still_takes_orders() {
    let mut sim = Sim::new(1);
    sim.submit(Command::SetClock {
        paused: Some(true),
        speed: None,
    })
    .unwrap();
    sim.step(); // applies the pause
    let t = sim.tick();
    sim.submit(Command::SetAllocation(FIGHTING)).unwrap();
    sim.step();
    assert_eq!(sim.tick(), t, "a paused ship does not advance");
    assert_eq!(
        sim.view(Domain::Power)["allocation"]["weapons"],
        45,
        "but orders still apply"
    );
}

#[test]
fn only_changed_domains_are_reported() {
    let mut sim = Sim::new(1);
    sim.submit(Command::SetClock {
        paused: Some(true),
        speed: None,
    })
    .unwrap();
    sim.step();
    let snapshot = sim.snapshot();
    sim.submit(Command::SetAllocation(FIGHTING)).unwrap();
    sim.step();
    let changed = sim.changed_since(&snapshot);
    assert!(changed.contains(&Domain::Power));
    assert!(
        !changed.contains(&Domain::Contacts),
        "paused: nothing moved"
    );
}

#[test]
fn a_new_engagement_waits_for_the_captain() {
    let mut sim = Sim::awaiting_orders(42);
    assert!(sim.paused());
    assert_eq!(sim.tick(), 0);
    for _ in 0..10 {
        sim.step();
    }
    assert_eq!(
        sim.tick(),
        0,
        "the clock does not run until it is ordered to"
    );
}
