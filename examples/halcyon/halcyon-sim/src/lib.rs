//! Halcyon's ship simulation (examples/halcyon/DESIGN.md §3, §4, §8).
//!
//! The authority on everything that happens to the ship: one fixed step per
//! tick (one second of ship time), commands queued and applied at the next
//! tick boundary, a seeded RNG so a seed plus its orders replay exactly. No
//! I/O lives here — `main.rs` serves it over HTTP and signals the control
//! plane; this module only advances state and answers views of it.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, VecDeque};

/// The one hostile ship in M0's scripted encounter.
pub const ENEMY_ID: &str = "K-1";
/// Reactor output in normal running, power units.
pub const REACTOR_OUTPUT: u32 = 100;
/// Reactor output while overloaded.
pub const OVERLOAD_OUTPUT: u32 = 125;
/// Drawn by life support before anything else.
pub const LIFE_SUPPORT: u32 = 10;

const BEAM_RANGE: f64 = 8.0;
const BEAM_ARC: f64 = 60.0;
const BEAM_DAMAGE: f64 = 55.0;
const ENEMY_BEAM_RANGE: f64 = 7.0;
const ENEMY_BEAM_ARC: f64 = 45.0;
const ENEMY_STANDOFF: f64 = 5.0;
const ENEMY_BEAM_DAMAGE: f64 = 38.0;
const ENEMY_HULL: f64 = 120.0;
const TORPEDO_SPEED: f64 = 1.5;
const TORPEDO_DAMAGE: f64 = 30.0;
const SCRAM_TICKS: u32 = 20;
const LOG_LIMIT: usize = 40;

// ── Orders ──────────────────────────────────────────────────────────────────

/// Power to each system, in power units. Life support is drawn separately.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Allocation {
    pub shields: u32,
    pub weapons: u32,
    pub engines: u32,
    pub sensors: u32,
}

impl Allocation {
    pub fn total(&self) -> u32 {
        self.shields + self.weapons + self.engines + self.sensors
    }
}

impl Default for Allocation {
    fn default() -> Self {
        Allocation {
            shields: 25,
            weapons: 25,
            engines: 25,
            sensors: 15,
        }
    }
}

/// A shield facing, relative to the ship's heading.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Facing {
    Fore,
    Starboard,
    Aft,
    Port,
}

impl Facing {
    const ALL: [Facing; 4] = [Facing::Fore, Facing::Starboard, Facing::Aft, Facing::Port];

    fn index(self) -> usize {
        self as usize
    }

    /// The facing an attack arrives on, from its bearing relative to our heading.
    fn from_relative(angle: f64) -> Facing {
        let a = normalize(angle);
        if !(45.0..315.0).contains(&a) {
            Facing::Fore
        } else if a < 135.0 {
            Facing::Starboard
        } else if a < 225.0 {
            Facing::Aft
        } else {
            Facing::Port
        }
    }

    fn name(self) -> &'static str {
        match self {
            Facing::Fore => "fore",
            Facing::Starboard => "starboard",
            Facing::Aft => "aft",
            Facing::Port => "port",
        }
    }
}

/// Everything a station — person or AI officer — can order.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Command {
    SetAllocation(Allocation),
    SetCourse {
        heading: f64,
        throttle: f64,
    },
    SetTarget {
        contact: Option<String>,
    },
    FireBeams,
    FireTorpedo,
    ReinforceShield {
        facing: Option<Facing>,
    },
    SetOverload {
        on: bool,
    },
    SetClock {
        paused: Option<bool>,
        speed: Option<u32>,
    },
}

/// A refused order, worded for the bridge.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Rejection {
    pub reason: String,
}

fn refuse<T>(reason: impl Into<String>) -> Result<T, Rejection> {
    Err(Rejection {
        reason: reason.into(),
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    Engaged,
    Victory,
    Defeat,
}

/// The slices of state each station reads, and the control-plane key that
/// says one changed: `halcyon.dirty.<domain>` (ADR-132).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Domain {
    Status,
    Power,
    Helm,
    Shields,
    Weapons,
    Hull,
    Contacts,
    Log,
}

impl Domain {
    pub const ALL: [Domain; 8] = [
        Domain::Status,
        Domain::Power,
        Domain::Helm,
        Domain::Shields,
        Domain::Weapons,
        Domain::Hull,
        Domain::Contacts,
        Domain::Log,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            Domain::Status => "status",
            Domain::Power => "power",
            Domain::Helm => "helm",
            Domain::Shields => "shields",
            Domain::Weapons => "weapons",
            Domain::Hull => "hull",
            Domain::Contacts => "contacts",
            Domain::Log => "log",
        }
    }
}

// ── State ───────────────────────────────────────────────────────────────────

/// xorshift64* — small, seeded, and identical on every platform.
#[derive(Clone, Debug)]
struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }
    fn next_f64(&mut self) -> f64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        (x.wrapping_mul(0x2545_F491_4F6C_DD1D) >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// Efficiency of each system, 1.0 when intact; hull hits damage them.
#[derive(Clone, Copy, Debug)]
struct Systems {
    shields: f64,
    weapons: f64,
    engines: f64,
    sensors: f64,
}

#[derive(Clone, Debug)]
struct Ship {
    x: f64,
    y: f64,
    heading: f64,
    target_heading: f64,
    speed: f64,
    throttle: f64,
    allocation: Allocation,
    overload: bool,
    heat: f64,
    scram: u32,
    shields: [f64; 4],
    reinforce: Option<Facing>,
    beam_charge: f64,
    torpedoes: u32,
    target: Option<String>,
    hull: f64,
    systems: Systems,
}

#[derive(Clone, Debug)]
struct Enemy {
    x: f64,
    y: f64,
    heading: f64,
    speed: f64,
    shields: f64,
    hull: f64,
    beam_charge: f64,
    torpedo_fired: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Side {
    Ours,
    Theirs,
}

#[derive(Clone, Debug)]
struct Torpedo {
    id: String,
    x: f64,
    y: f64,
    heading: f64,
    side: Side,
}

#[derive(Clone, Debug, Serialize)]
struct LogEntry {
    tick: u64,
    level: &'static str,
    text: String,
}

/// The ship, its one opponent, and the clock.
#[derive(Clone, Debug)]
pub struct Sim {
    tick: u64,
    paused: bool,
    speed: u32,
    rng: Rng,
    queue: Vec<Command>,
    ship: Ship,
    enemy: Enemy,
    torpedoes: Vec<Torpedo>,
    next_torpedo: u32,
    log: VecDeque<LogEntry>,
    outcome: Outcome,
}

/// Views of every domain at one moment, for change detection.
pub type Snapshot = BTreeMap<Domain, Value>;

impl Sim {
    pub fn new(seed: u64) -> Self {
        let mut sim = Sim {
            tick: 0,
            paused: false,
            speed: 1,
            rng: Rng::new(seed),
            queue: Vec::new(),
            ship: Ship {
                x: 0.0,
                y: 0.0,
                heading: 0.0,
                target_heading: 0.0,
                speed: 0.0,
                throttle: 0.0,
                allocation: Allocation::default(),
                overload: false,
                heat: 0.0,
                scram: 0,
                shields: [100.0; 4],
                reinforce: None,
                beam_charge: 0.0,
                torpedoes: 4,
                target: None,
                hull: 100.0,
                systems: Systems {
                    shields: 1.0,
                    weapons: 1.0,
                    engines: 1.0,
                    sensors: 1.0,
                },
            },
            enemy: Enemy {
                x: 0.0,
                y: 18.0,
                heading: 180.0,
                speed: 0.0,
                shields: 100.0,
                hull: ENEMY_HULL,
                beam_charge: 40.0,
                torpedo_fired: false,
            },
            torpedoes: Vec::new(),
            next_torpedo: 1,
            log: VecDeque::new(),
            outcome: Outcome::Engaged,
        };
        sim.note(
            "info",
            "Contact bearing 000, eighteen kilometres. Configuration unknown.",
        );
        sim
    }

    pub fn tick(&self) -> u64 {
        self.tick
    }

    pub fn outcome(&self) -> Outcome {
        self.outcome
    }

    pub fn paused(&self) -> bool {
        self.paused
    }

    /// Clock multiplier: how many ticks the host runs per real second.
    pub fn speed(&self) -> u32 {
        self.speed
    }

    /// Bearing from our ship to a contact, degrees clockwise from north.
    pub fn bearing_to(&self, contact: &str) -> Option<f64> {
        let (x, y) = self.contact_position(contact)?;
        Some(bearing(self.ship.x, self.ship.y, x, y))
    }

    /// Range from our ship to a contact, kilometres.
    pub fn distance_to(&self, contact: &str) -> Option<f64> {
        let (x, y) = self.contact_position(contact)?;
        Some(distance(self.ship.x, self.ship.y, x, y))
    }

    pub fn beams_ready(&self) -> bool {
        self.ship.beam_charge >= 100.0
    }

    /// Validate an order and queue it for the next tick. Returns that tick.
    /// A new engagement, paused at tick 0 until the bridge orders the clock on.
    pub fn awaiting_orders(seed: u64) -> Self {
        let mut sim = Sim::new(seed);
        sim.paused = true;
        sim
    }

    pub fn submit(&mut self, command: Command) -> Result<u64, Rejection> {
        self.validate(&command)?;
        self.queue.push(command);
        Ok(self.tick + 1)
    }

    fn capacity(&self) -> u32 {
        if self.ship.scram > 0 {
            0
        } else if self.ship.overload {
            OVERLOAD_OUTPUT
        } else {
            REACTOR_OUTPUT
        }
    }

    fn available(&self) -> u32 {
        self.capacity().saturating_sub(LIFE_SUPPORT)
    }

    fn validate(&self, command: &Command) -> Result<(), Rejection> {
        if self.outcome != Outcome::Engaged {
            return refuse("The engagement is over, Captain.");
        }
        match command {
            Command::SetAllocation(a) => {
                let available = if self.ship.overload {
                    OVERLOAD_OUTPUT - LIFE_SUPPORT
                } else {
                    self.available()
                };
                if a.total() > available {
                    return refuse(format!(
                        "Captain, we don't have the power: {} requested, {} available after life support.",
                        a.total(),
                        available
                    ));
                }
            }
            Command::SetCourse { heading, throttle } => {
                if !heading.is_finite() || !throttle.is_finite() || !(0.0..=1.0).contains(throttle)
                {
                    return refuse(
                        "Helm can't plot that: heading must be a number, throttle between 0 and 1.",
                    );
                }
            }
            Command::SetTarget { contact: Some(id) } => {
                if self.contact_position(id).is_none() {
                    return refuse(format!("No contact {id} on sensors."));
                }
            }
            Command::SetTarget { contact: None } => {}
            Command::FireBeams => {
                if !self.beams_ready() {
                    return refuse(format!(
                        "Beams are still charging ({}%).",
                        self.ship.beam_charge.floor()
                    ));
                }
                self.firing_solution()?;
            }
            Command::FireTorpedo => {
                if self.ship.torpedoes == 0 {
                    return refuse("Torpedo bays are empty.");
                }
                if self.ship.target.is_none() {
                    return refuse("No target selected.");
                }
            }
            Command::ReinforceShield { .. } | Command::SetOverload { .. } => {}
            Command::SetClock { speed: Some(s), .. } if ![1, 2, 4].contains(s) => {
                return refuse("Clock speed must be 1, 2 or 4.");
            }
            Command::SetClock { .. } => {}
        }
        Ok(())
    }

    /// Range and arc check for the beams against the selected target.
    fn firing_solution(&self) -> Result<String, Rejection> {
        let Some(target) = self.ship.target.clone() else {
            return refuse("No target selected.");
        };
        let Some((x, y)) = self.contact_position(&target) else {
            return refuse(format!("No contact {target} on sensors."));
        };
        let range = distance(self.ship.x, self.ship.y, x, y);
        if range > BEAM_RANGE {
            return refuse(format!(
                "Target is out of beam range ({range:.1} km, need {BEAM_RANGE:.0})."
            ));
        }
        let off = angle_between(self.ship.heading, bearing(self.ship.x, self.ship.y, x, y));
        if off > BEAM_ARC {
            return refuse("Target is outside the beam arc. Bring us about.");
        }
        Ok(target)
    }

    fn contact_position(&self, id: &str) -> Option<(f64, f64)> {
        if id == ENEMY_ID && self.enemy.hull > 0.0 {
            return Some((self.enemy.x, self.enemy.y));
        }
        self.torpedoes
            .iter()
            .find(|t| t.id == id)
            .map(|t| (t.x, t.y))
    }

    /// Advance one tick. Orders apply first, so a paused ship still takes them.
    pub fn step(&mut self) {
        let orders = std::mem::take(&mut self.queue);
        for command in orders {
            self.apply(command);
        }
        if self.paused || self.outcome != Outcome::Engaged {
            return;
        }
        self.tick += 1;
        self.run_reactor();
        let delivered = self.delivered();
        self.run_helm(&delivered);
        self.run_shields(&delivered);
        self.ship.beam_charge = (self.ship.beam_charge + 0.2 * delivered.weapons).min(100.0);
        self.run_enemy();
        self.run_torpedoes();
        self.run_repairs();
        self.settle_outcome();
    }

    fn apply(&mut self, command: Command) {
        // Re-checked at the boundary: the world may have moved since submit.
        if let Err(r) = self.validate(&command) {
            self.note("warn", format!("Order held: {}", r.reason));
            return;
        }
        match command {
            Command::SetAllocation(a) => {
                self.ship.allocation = a;
                self.note(
                    "info",
                    format!(
                        "Power reallocated: shields {}, weapons {}, engines {}, sensors {}.",
                        a.shields, a.weapons, a.engines, a.sensors
                    ),
                );
            }
            Command::SetCourse { heading, throttle } => {
                self.ship.target_heading = normalize(heading);
                self.ship.throttle = throttle;
            }
            Command::SetTarget { contact } => {
                if let Some(id) = &contact {
                    self.note("info", format!("Target locked: {id}."));
                }
                self.ship.target = contact;
            }
            Command::FireBeams => self.fire_beams(),
            Command::FireTorpedo => {
                let Some(target) = self.ship.target.clone() else {
                    return;
                };
                let Some(heading) = self.bearing_to(&target) else {
                    return;
                };
                self.ship.torpedoes -= 1;
                self.launch(self.ship.x, self.ship.y, heading, Side::Ours);
                self.note(
                    "info",
                    format!("Torpedo away. {} remaining.", self.ship.torpedoes),
                );
            }
            Command::ReinforceShield { facing } => {
                self.ship.reinforce = facing;
                match facing {
                    Some(f) => self.note("info", format!("Reinforcing {} shield.", f.name())),
                    None => self.note("info", "Shields balanced."),
                }
            }
            Command::SetOverload { on } => {
                self.ship.overload = on;
                self.note(
                    if on { "warn" } else { "info" },
                    if on {
                        "Reactor overload engaged."
                    } else {
                        "Reactor to normal output."
                    },
                );
            }
            Command::SetClock { paused, speed } => {
                if let Some(p) = paused {
                    self.paused = p;
                }
                if let Some(s) = speed {
                    self.speed = s;
                }
            }
        }
    }

    fn fire_beams(&mut self) {
        let Ok(target) = self.firing_solution() else {
            return;
        };
        self.ship.beam_charge = 0.0;
        let accuracy = (0.75
            + 0.01 * self.ship.allocation.sensors as f64 * self.ship.systems.sensors)
            .min(0.95);
        if self.rng.next_f64() > accuracy {
            self.note("info", format!("Beams fired at {target}: a miss."));
            return;
        }
        let damage = BEAM_DAMAGE * (0.85 + 0.3 * self.rng.next_f64());
        let absorbed = damage.min(self.enemy.shields);
        self.enemy.shields -= absorbed;
        self.enemy.hull = (self.enemy.hull - (damage - absorbed)).max(0.0);
        self.note("info", format!("Beams hit {target} for {damage:.0}."));
    }

    fn run_reactor(&mut self) {
        if self.ship.scram > 0 {
            self.ship.scram -= 1;
            self.ship.heat = (self.ship.heat - 4.0).max(0.0);
            if self.ship.scram == 0 {
                self.note("info", "Reactor restarted.");
            }
            return;
        }
        if self.ship.overload {
            self.ship.heat += 1.5;
            if self.ship.heat >= 100.0 {
                self.ship.overload = false;
                self.ship.scram = SCRAM_TICKS;
                self.note(
                    "alert",
                    "Reactor SCRAM! Core temperature critical. All systems on batteries.",
                );
            }
        } else {
            self.ship.heat = (self.ship.heat - 3.0).max(0.0);
        }
    }

    /// Power reaching each system: the allocation, scaled down when the
    /// reactor cannot supply it, times each system's damage efficiency.
    fn delivered(&self) -> Systems {
        let a = self.ship.allocation;
        let factor = if a.total() == 0 {
            0.0
        } else {
            (self.available() as f64 / a.total() as f64).min(1.0)
        };
        let s = self.ship.systems;
        Systems {
            shields: a.shields as f64 * factor * s.shields,
            weapons: a.weapons as f64 * factor * s.weapons,
            engines: a.engines as f64 * factor * s.engines,
            sensors: a.sensors as f64 * factor * s.sensors,
        }
    }

    fn max_speed(&self, engines: f64) -> f64 {
        0.1 + 0.02 * engines
    }

    fn run_helm(&mut self, d: &Systems) {
        let turn = 2.0 + 0.15 * d.engines;
        self.ship.heading = turn_toward(self.ship.heading, self.ship.target_heading, turn);
        let wanted = self.ship.throttle * self.max_speed(d.engines);
        self.ship.speed += (wanted - self.ship.speed).clamp(-0.1, 0.1);
        let (dx, dy) = vector(self.ship.heading, self.ship.speed);
        self.ship.x += dx;
        self.ship.y += dy;
    }

    fn run_shields(&mut self, d: &Systems) {
        let base = 0.08 * d.shields;
        for f in Facing::ALL {
            let mult = match self.ship.reinforce {
                None => 1.0,
                Some(r) if r == f => 1.6,
                Some(_) => 0.8,
            };
            let s = &mut self.ship.shields[f.index()];
            *s = (*s + base * mult).min(100.0);
        }
    }

    fn run_enemy(&mut self) {
        if self.enemy.hull <= 0.0 {
            return;
        }
        let to_us = bearing(self.enemy.x, self.enemy.y, self.ship.x, self.ship.y);
        let range = distance(self.enemy.x, self.enemy.y, self.ship.x, self.ship.y);
        self.enemy.heading = turn_toward(self.enemy.heading, to_us, 6.0);
        self.enemy.speed = if range > ENEMY_STANDOFF { 0.9 } else { 0.0 };
        let (dx, dy) = vector(self.enemy.heading, self.enemy.speed);
        self.enemy.x += dx;
        self.enemy.y += dy;
        self.enemy.shields = (self.enemy.shields + 0.5).min(100.0);
        self.enemy.beam_charge = (self.enemy.beam_charge + 10.0).min(100.0);

        if self.enemy.beam_charge >= 100.0
            && range <= ENEMY_BEAM_RANGE
            && angle_between(self.enemy.heading, to_us) <= ENEMY_BEAM_ARC
        {
            self.enemy.beam_charge = 0.0;
            let damage = ENEMY_BEAM_DAMAGE * (0.85 + 0.3 * self.rng.next_f64());
            let from = bearing(self.ship.x, self.ship.y, self.enemy.x, self.enemy.y);
            self.take_hit(
                Facing::from_relative(from - self.ship.heading),
                damage,
                "Enemy beams",
            );
        }
        if !self.enemy.torpedo_fired && self.enemy.hull < 60.0 {
            self.enemy.torpedo_fired = true;
            self.launch(self.enemy.x, self.enemy.y, to_us, Side::Theirs);
            self.note("alert", "Torpedo launch from K-1! Inbound.");
        }
    }

    fn launch(&mut self, x: f64, y: f64, heading: f64, side: Side) {
        let id = format!("T-{}", self.next_torpedo);
        self.next_torpedo += 1;
        self.torpedoes.push(Torpedo {
            id,
            x,
            y,
            heading,
            side,
        });
    }

    fn run_torpedoes(&mut self) {
        let mut hits: Vec<(Side, f64, f64)> = Vec::new();
        let (sx, sy, ex, ey) = (self.ship.x, self.ship.y, self.enemy.x, self.enemy.y);
        self.torpedoes.retain_mut(|t| {
            let (tx, ty) = if t.side == Side::Ours {
                (ex, ey)
            } else {
                (sx, sy)
            };
            t.heading = bearing(t.x, t.y, tx, ty);
            let (dx, dy) = vector(t.heading, TORPEDO_SPEED);
            t.x += dx;
            t.y += dy;
            if distance(t.x, t.y, tx, ty) < 1.0 {
                hits.push((t.side, t.x, t.y));
                return false;
            }
            distance(t.x, t.y, tx, ty) < 40.0
        });
        for (side, x, y) in hits {
            match side {
                Side::Ours => {
                    let absorbed = TORPEDO_DAMAGE.min(self.enemy.shields);
                    self.enemy.shields -= absorbed;
                    self.enemy.hull = (self.enemy.hull - (TORPEDO_DAMAGE - absorbed)).max(0.0);
                    self.note("info", "Torpedo impact on K-1.");
                }
                Side::Theirs => {
                    let from = bearing(self.ship.x, self.ship.y, x, y);
                    self.take_hit(
                        Facing::from_relative(from - self.ship.heading),
                        TORPEDO_DAMAGE,
                        "Torpedo",
                    );
                }
            }
        }
    }

    fn take_hit(&mut self, facing: Facing, damage: f64, source: &str) {
        let shield = &mut self.ship.shields[facing.index()];
        let absorbed = damage.min(*shield);
        *shield -= absorbed;
        let through = damage - absorbed;
        if through <= 0.0 {
            self.note(
                "warn",
                format!("{source} on our {} shield ({damage:.0}).", facing.name()),
            );
            return;
        }
        self.ship.hull = (self.ship.hull - through).max(0.0);
        self.note(
            "alert",
            format!(
                "{source} through the {} shield! Hull hit for {through:.0}.",
                facing.name()
            ),
        );
        if through >= 8.0 && self.rng.next_f64() < 0.35 {
            let pick = (self.rng.next_f64() * 4.0) as usize;
            let s = &mut self.ship.systems;
            let (name, eff) = match pick {
                0 => ("Shield generators", &mut s.shields),
                1 => ("Beam emitters", &mut s.weapons),
                2 => ("Engines", &mut s.engines),
                _ => ("Sensors", &mut s.sensors),
            };
            *eff = (*eff - 0.2).max(0.3);
            let pct = (*eff * 100.0).round();
            self.note("alert", format!("{name} damaged, running at {pct}%."));
        }
    }

    fn run_repairs(&mut self) {
        let s = &mut self.ship.systems;
        for eff in [
            &mut s.shields,
            &mut s.weapons,
            &mut s.engines,
            &mut s.sensors,
        ] {
            *eff = (*eff + 0.005).min(1.0);
        }
    }

    fn settle_outcome(&mut self) {
        if self.enemy.hull <= 0.0 {
            self.outcome = Outcome::Victory;
            self.note("alert", "K-1 is breaking up. The engagement is won.");
        } else if self.ship.hull <= 0.0 {
            self.outcome = Outcome::Defeat;
            self.note("alert", "Hull breach across all decks. Halcyon is lost.");
        }
    }

    fn note(&mut self, level: &'static str, text: impl Into<String>) {
        self.log.push_back(LogEntry {
            tick: self.tick,
            level,
            text: text.into(),
        });
        while self.log.len() > LOG_LIMIT {
            self.log.pop_front();
        }
    }

    fn sensor_range(&self) -> f64 {
        10.0 + 0.4 * self.ship.allocation.sensors as f64 * self.ship.systems.sensors
    }

    // ── Views ─────────────────────────────────────────────────────────────

    /// What one station reads. Rounded so that noise below what any screen
    /// shows does not count as a change.
    pub fn view(&self, domain: Domain) -> Value {
        let s = &self.ship;
        match domain {
            Domain::Status => {
                let in_combat = self.enemy.hull > 0.0
                    && distance(s.x, s.y, self.enemy.x, self.enemy.y) <= self.sensor_range();
                json!({
                    "tick": self.tick,
                    "paused": self.paused,
                    "speed": self.speed,
                    "outcome": self.outcome,
                    "alert": if self.outcome != Outcome::Engaged { "normal" } else if in_combat { "battle" } else { "yellow" },
                })
            }
            Domain::Power => {
                let d = self.delivered();
                json!({
                    "capacity": self.capacity(),
                    "lifeSupport": LIFE_SUPPORT,
                    "available": self.available(),
                    "allocation": s.allocation,
                    "delivered": {
                        "shields": r1(d.shields), "weapons": r1(d.weapons),
                        "engines": r1(d.engines), "sensors": r1(d.sensors),
                    },
                    "overload": s.overload,
                    "heat": s.heat.round(),
                    "scram": s.scram,
                })
            }
            Domain::Helm => json!({
                "x": r2(s.x), "y": r2(s.y),
                "heading": s.heading.round(),
                "targetHeading": s.target_heading.round(),
                "speed": r2(s.speed),
                "throttle": r2(s.throttle),
                "maxSpeed": r2(self.max_speed(self.delivered().engines)),
            }),
            Domain::Shields => json!({
                "fore": s.shields[0].round(),
                "starboard": s.shields[1].round(),
                "aft": s.shields[2].round(),
                "port": s.shields[3].round(),
                "reinforce": s.reinforce,
            }),
            Domain::Weapons => {
                let solution = self.firing_solution();
                json!({
                    "beamCharge": s.beam_charge.floor(),
                    "beamsReady": self.beams_ready(),
                    "torpedoes": s.torpedoes,
                    "target": s.target,
                    "targetRange": s.target.as_deref().and_then(|t| self.distance_to(t)).map(r1),
                    "solution": solution.is_ok(),
                    "solutionReason": solution.err().map(|r| r.reason),
                })
            }
            Domain::Hull => json!({
                "hull": s.hull.round(),
                "systems": {
                    "shields": r2(s.systems.shields), "weapons": r2(s.systems.weapons),
                    "engines": r2(s.systems.engines), "sensors": r2(s.systems.sensors),
                },
            }),
            Domain::Contacts => {
                let mut contacts = Vec::new();
                if self.enemy.hull > 0.0 {
                    let range = distance(s.x, s.y, self.enemy.x, self.enemy.y);
                    let identified = range <= self.sensor_range();
                    contacts.push(json!({
                        "id": ENEMY_ID,
                        "kind": if identified { "cruiser" } else { "unknown" },
                        "allegiance": "hostile",
                        "identified": identified,
                        "x": r2(self.enemy.x), "y": r2(self.enemy.y),
                        "heading": self.enemy.heading.round(),
                        "range": r1(range),
                        "bearing": bearing(s.x, s.y, self.enemy.x, self.enemy.y).round(),
                        "shields": if identified { Some(self.enemy.shields.round()) } else { None },
                        "hull": if identified { Some(self.enemy.hull.round()) } else { None },
                    }));
                }
                for t in &self.torpedoes {
                    contacts.push(json!({
                        "id": t.id,
                        "kind": "torpedo",
                        "allegiance": if t.side == Side::Ours { "ours" } else { "hostile" },
                        "identified": true,
                        "x": r2(t.x), "y": r2(t.y),
                        "heading": t.heading.round(),
                        "range": r1(distance(s.x, s.y, t.x, t.y)),
                        "bearing": bearing(s.x, s.y, t.x, t.y).round(),
                        "shields": Value::Null,
                        "hull": Value::Null,
                    }));
                }
                json!({ "ship": { "x": r2(s.x), "y": r2(s.y), "heading": s.heading.round() }, "contacts": contacts })
            }
            Domain::Log => json!({ "entries": self.log.iter().rev().collect::<Vec<_>>() }),
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        Domain::ALL.iter().map(|d| (*d, self.view(*d))).collect()
    }

    /// Domains whose view differs from `before` — one `halcyon.dirty.<domain>` each.
    pub fn changed_since(&self, before: &Snapshot) -> Vec<Domain> {
        Domain::ALL
            .iter()
            .copied()
            .filter(|d| before.get(d) != Some(&self.view(*d)))
            .collect()
    }
}

// ── Orders as they arrive: a route name and a JSON body ────────────────────
// One parser for the HTTP API (main.rs) and the browser build (wasm/).

#[derive(Deserialize)]
struct Course {
    heading: f64,
    throttle: f64,
}

#[derive(Deserialize)]
struct Target {
    contact: Option<String>,
}

#[derive(Deserialize)]
struct Reinforce {
    facing: Option<Facing>,
}

#[derive(Deserialize)]
struct Overload {
    on: bool,
}

#[derive(Deserialize)]
struct Clock {
    paused: Option<bool>,
    speed: Option<u32>,
}

/// Parse an order from its route name (`allocation`, `fire-beams`, …) and
/// JSON body. `reset` is not an order to the ship and is handled by the host.
pub fn parse_order(order: &str, body: serde_json::Value) -> Result<Command, String> {
    let body = if body.is_null() {
        serde_json::json!({})
    } else {
        body
    };
    let err = |e: serde_json::Error| e.to_string();
    match order {
        "allocation" => serde_json::from_value::<Allocation>(body)
            .map(Command::SetAllocation)
            .map_err(err),
        "course" => serde_json::from_value::<Course>(body)
            .map(|c| Command::SetCourse {
                heading: c.heading,
                throttle: c.throttle,
            })
            .map_err(err),
        "target" => serde_json::from_value::<Target>(body)
            .map(|t| Command::SetTarget { contact: t.contact })
            .map_err(err),
        "fire-beams" => Ok(Command::FireBeams),
        "fire-torpedo" => Ok(Command::FireTorpedo),
        "shield-reinforce" => serde_json::from_value::<Reinforce>(body)
            .map(|r| Command::ReinforceShield { facing: r.facing })
            .map_err(err),
        "overload" => serde_json::from_value::<Overload>(body)
            .map(|o| Command::SetOverload { on: o.on })
            .map_err(err),
        "clock" => serde_json::from_value::<Clock>(body)
            .map(|c| Command::SetClock {
                paused: c.paused,
                speed: c.speed,
            })
            .map_err(err),
        other => Err(format!("unknown order {other}")),
    }
}

// ── Geometry: degrees clockwise from north, kilometres ─────────────────────

fn normalize(a: f64) -> f64 {
    a.rem_euclid(360.0)
}

fn bearing(x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    normalize((x2 - x1).atan2(y2 - y1).to_degrees())
}

fn distance(x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    ((x2 - x1).powi(2) + (y2 - y1).powi(2)).sqrt()
}

fn vector(heading: f64, length: f64) -> (f64, f64) {
    let r = heading.to_radians();
    (r.sin() * length, r.cos() * length)
}

/// Smallest angle between two headings, 0..=180.
fn angle_between(a: f64, b: f64) -> f64 {
    let d = normalize(b - a);
    if d > 180.0 {
        360.0 - d
    } else {
        d
    }
}

fn turn_toward(from: f64, to: f64, max: f64) -> f64 {
    let d = normalize(to - from);
    let signed = if d > 180.0 { d - 360.0 } else { d };
    normalize(from + signed.clamp(-max, max))
}

fn r1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

fn r2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn facings_follow_relative_bearing() {
        assert_eq!(Facing::from_relative(0.0), Facing::Fore);
        assert_eq!(Facing::from_relative(-30.0), Facing::Fore);
        assert_eq!(Facing::from_relative(90.0), Facing::Starboard);
        assert_eq!(Facing::from_relative(180.0), Facing::Aft);
        assert_eq!(Facing::from_relative(-90.0), Facing::Port);
    }

    #[test]
    fn turning_takes_the_short_way_round() {
        assert_eq!(turn_toward(350.0, 10.0, 5.0), 355.0);
        assert_eq!(turn_toward(10.0, 350.0, 5.0), 5.0);
        assert_eq!(turn_toward(0.0, 3.0, 5.0), 3.0);
    }

    #[test]
    fn bearings_are_clockwise_from_north() {
        assert_eq!(bearing(0.0, 0.0, 0.0, 1.0).round(), 0.0);
        assert_eq!(bearing(0.0, 0.0, 1.0, 0.0).round(), 90.0);
        assert_eq!(bearing(0.0, 0.0, 0.0, -1.0).round(), 180.0);
    }
}
