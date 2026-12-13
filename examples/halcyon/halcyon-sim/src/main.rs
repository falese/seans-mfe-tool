//! halcyon-sim: serves the ship simulation over HTTP and tells the control
//! plane which domains changed (examples/halcyon/DESIGN.md §8, ADR-132).
//!
//! - `GET /api/<domain>` — one view per station; each MFE's BFF is generated
//!   from `specs/halcyon-sim.yaml`, which describes these routes.
//! - `POST /api/commands/<order>` — validated, then applied at the next tick.
//!   Always answers 200 with `{ accepted, applyAtTick?, reason? }`, so a
//!   refusal reaches the station as data, in the bridge's own words.
//! - Every `SIGNAL_MS`, one `halcyon.dirty.<domain>` STATE_UPDATE per changed
//!   domain goes to the daemon, which echoes it to every shell; MFEs whose
//!   `refetchOn` lists the key refetch through their BFF.
//!
//! Env: `HALCYON_SIM_PORT` (default 5201), `HALCYON_DAEMON_URL` (e.g.
//! `http://localhost:4504/graphql`; unset = no signalling), `HALCYON_SEED`.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use halcyon_sim::{Allocation, Command, Domain, Facing, Sim, Snapshot};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{sync::Arc, time::Duration};
use tokio::sync::Mutex;
use tower_http::cors::CorsLayer;

const SIGNAL_MS: u64 = 500;

struct Ship {
    sim: Sim,
    seed: u64,
}

type Shared = Arc<Mutex<Ship>>;

#[tokio::main]
async fn main() {
    let port: u16 = env_or("HALCYON_SIM_PORT", 5201);
    let seed: u64 = env_or("HALCYON_SEED", 42);
    let ship: Shared = Arc::new(Mutex::new(Ship {
        sim: Sim::awaiting_orders(seed),
        seed,
    }));

    tokio::spawn(run_clock(ship.clone()));
    if let Ok(url) = std::env::var("HALCYON_DAEMON_URL") {
        tokio::spawn(run_signals(ship.clone(), url));
    }

    let app = Router::new()
        .route("/health", get(|| async { Json(json!({ "status": "ok" })) }))
        .route("/api/:domain", get(view))
        .route("/api/commands/:order", post(order))
        .layer(CorsLayer::permissive())
        .with_state(ship);

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port))
        .await
        .expect("bind port");
    eprintln!(
        "{{\"event\":\"STARTUP\",\"service\":\"halcyon-sim\",\"port\":{port},\"seed\":{seed}}}"
    );
    axum::serve(listener, app).await.expect("serve");
}

fn env_or<T: std::str::FromStr>(key: &str, default: T) -> T {
    std::env::var(key)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// One tick per `1000 / speed` ms. Paused, the loop still steps so queued
/// orders apply, but the simulation does not advance.
async fn run_clock(ship: Shared) {
    loop {
        let wait = {
            let mut s = ship.lock().await;
            s.sim.step();
            if s.sim.paused() {
                200
            } else {
                1000 / u64::from(s.sim.speed().max(1))
            }
        };
        tokio::time::sleep(Duration::from_millis(wait)).await;
    }
}

/// Sends `halcyon.dirty.<domain>` for each domain changed since the last
/// signal. Coalesced to `SIGNAL_MS`, so at 4× speed a domain still costs at
/// most two signals a second.
async fn run_signals(ship: Shared, daemon: String) {
    let client = reqwest::Client::new();
    let mut last: Snapshot = ship.lock().await.sim.snapshot();
    loop {
        tokio::time::sleep(Duration::from_millis(SIGNAL_MS)).await;
        let (changed, tick) = {
            let s = ship.lock().await;
            let changed = s.sim.changed_since(&last);
            last = s.sim.snapshot();
            (changed, s.sim.tick())
        };
        for domain in changed {
            if let Err(e) = signal(&client, &daemon, domain, tick).await {
                eprintln!(
                    "{{\"event\":\"SIGNAL_FAILED\",\"domain\":\"{}\",\"error\":{:?}}}",
                    domain.as_str(),
                    e.to_string()
                );
            }
        }
    }
}

/// One STATE_UPDATE through the daemon's `sendMessage` mutation — the same
/// envelope `updateControlPlaneState` builds (ADR-054, ADR-057).
async fn signal(
    client: &reqwest::Client,
    daemon: &str,
    domain: Domain,
    tick: u64,
) -> Result<(), reqwest::Error> {
    let key = format!("halcyon.dirty.{}", domain.as_str());
    let id = format!("{}-{tick}", key.replace('.', "-"));
    let message = json!({
        "direction": "ACTION",
        "kind": "ACTION",
        "payload": {
            "id": id,
            "componentId": "halcyon-sim",
            "actionType": "STATE_UPDATE",
            "stateKey": key,
            "data": { "tick": tick, "domain": domain.as_str() },
            "timestamp": now_iso(),
            "context": { "sessionId": "halcyon", "application": "halcyon-sim" },
        },
        "metadata": { "correlationId": id, "acknowledged": false, "error": null },
    });
    client
        .post(daemon)
        .json(&json!({
            "query": "mutation($m:String!){sendMessage(message:$m)}",
            "variables": { "m": message.to_string() },
        }))
        .send()
        .await?
        .error_for_status()?;
    Ok(())
}

fn now_iso() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    iso_utc(secs)
}

/// Unix seconds as `YYYY-MM-DDTHH:MM:SSZ` (Howard Hinnant's civil-from-days).
fn iso_utc(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rem / 3_600,
        rem % 3_600 / 60,
        rem % 60
    )
}

#[cfg(test)]
mod tests {
    use super::iso_utc;

    #[test]
    fn iso_utc_formats_known_instants() {
        assert_eq!(iso_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(iso_utc(951_782_400), "2000-02-29T00:00:00Z");
        assert_eq!(iso_utc(1_765_620_000), "2025-12-13T10:00:00Z");
    }
}

async fn view(
    State(ship): State<Shared>,
    Path(domain): Path<String>,
) -> Result<Json<Value>, StatusCode> {
    let domain = Domain::ALL
        .into_iter()
        .find(|d| d.as_str() == domain)
        .ok_or(StatusCode::NOT_FOUND)?;
    Ok(Json(ship.lock().await.sim.view(domain)))
}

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

#[derive(Deserialize)]
struct Reset {
    seed: Option<u64>,
}

async fn order(
    State(ship): State<Shared>,
    Path(order): Path<String>,
    body: Option<Json<Value>>,
) -> Json<Value> {
    let body = body.map(|Json(v)| v).unwrap_or_else(|| json!({}));
    let mut s = ship.lock().await;

    if order == "reset" {
        let seed = serde_json::from_value::<Reset>(body)
            .ok()
            .and_then(|r| r.seed)
            .unwrap_or(s.seed);
        s.sim = Sim::awaiting_orders(seed);
        s.seed = seed;
        return Json(json!({ "accepted": true, "applyAtTick": 0 }));
    }

    let parsed: Result<Command, String> = match order.as_str() {
        "allocation" => serde_json::from_value::<Allocation>(body)
            .map(Command::SetAllocation)
            .map_err(|e| e.to_string()),
        "course" => serde_json::from_value::<Course>(body)
            .map(|c| Command::SetCourse {
                heading: c.heading,
                throttle: c.throttle,
            })
            .map_err(|e| e.to_string()),
        "target" => serde_json::from_value::<Target>(body)
            .map(|t| Command::SetTarget { contact: t.contact })
            .map_err(|e| e.to_string()),
        "fire-beams" => Ok(Command::FireBeams),
        "fire-torpedo" => Ok(Command::FireTorpedo),
        "shield-reinforce" => serde_json::from_value::<Reinforce>(body)
            .map(|r| Command::ReinforceShield { facing: r.facing })
            .map_err(|e| e.to_string()),
        "overload" => serde_json::from_value::<Overload>(body)
            .map(|o| Command::SetOverload { on: o.on })
            .map_err(|e| e.to_string()),
        "clock" => serde_json::from_value::<Clock>(body)
            .map(|c| Command::SetClock {
                paused: c.paused,
                speed: c.speed,
            })
            .map_err(|e| e.to_string()),
        other => Err(format!("unknown order {other}")),
    };

    match parsed {
        Err(e) => Json(json!({ "accepted": false, "reason": format!("Malformed order: {e}") })),
        Ok(command) => match s.sim.submit(command) {
            Ok(tick) => Json(json!({ "accepted": true, "applyAtTick": tick })),
            Err(r) => Json(json!({ "accepted": false, "reason": r.reason })),
        },
    }
}
