//! The Halcyon simulation for the browser: the same `halcyon-sim` the HTTP
//! service runs, behind the interface the serverless build's page needs.
//! Orders and views are JSON strings, as they are on the wire.
use halcyon_sim::{parse_order, Domain, Sim, Snapshot};
use serde_json::{json, Value};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Ship {
    sim: Sim,
    seed: u64,
    before: Snapshot,
}

impl Ship {
    fn fresh(seed: u64) -> Self {
        let sim = Sim::awaiting_orders(seed);
        let before = sim.snapshot();
        Ship { sim, seed, before }
    }

    /// The answer an order gets, as the HTTP service gives it.
    pub fn answer(&mut self, order: &str, body: &str) -> Value {
        let body: Value = serde_json::from_str(body).unwrap_or(Value::Null);
        if order == "reset" {
            let seed = body
                .get("seed")
                .and_then(Value::as_u64)
                .unwrap_or(self.seed);
            let before = std::mem::take(&mut self.before);
            *self = Ship::fresh(seed);
            // Keep the old views, so the next step reports everything that changed.
            self.before = before;
            return json!({ "accepted": true, "applyAtTick": 0 });
        }
        match parse_order(order, body) {
            Err(e) => json!({ "accepted": false, "reason": format!("Malformed order: {e}") }),
            Ok(command) => match self.sim.submit(command) {
                Ok(tick) => json!({ "accepted": true, "applyAtTick": tick }),
                Err(r) => json!({ "accepted": false, "reason": r.reason }),
            },
        }
    }

    /// Advance one tick; the domains whose view changed since the last call.
    pub fn advance(&mut self) -> Vec<&'static str> {
        self.sim.step();
        let changed = self.sim.changed_since(&self.before);
        self.before = self.sim.snapshot();
        changed.into_iter().map(Domain::as_str).collect()
    }
}

#[wasm_bindgen]
impl Ship {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Ship {
        Ship::fresh(u64::from(seed))
    }

    /// Submit an order (`allocation`, `course`, … or `reset`) with a JSON body.
    pub fn order(&mut self, order: &str, body: &str) -> String {
        self.answer(order, body).to_string()
    }

    /// Advance one tick (a paused ship only applies queued orders). Returns a
    /// JSON array of changed domains: each is `halcyon.dirty.<domain>`.
    pub fn step(&mut self) -> String {
        json!(self.advance()).to_string()
    }

    /// One domain's view as JSON, as `GET /api/<domain>` returns it.
    pub fn view(&self, domain: &str) -> String {
        Domain::ALL
            .into_iter()
            .find(|d| d.as_str() == domain)
            .map(|d| self.sim.view(d).to_string())
            .unwrap_or_else(|| "null".into())
    }

    pub fn speed(&self) -> u32 {
        self.sim.speed()
    }

    pub fn paused(&self) -> bool {
        self.sim.paused()
    }
}

#[cfg(test)]
mod tests {
    use super::Ship;

    #[test]
    fn answers_orders_and_reports_changed_domains() {
        let mut ship = Ship::fresh(42);
        assert!(ship.paused());
        let a = ship.answer(
            "allocation",
            r#"{"shields":40,"weapons":45,"engines":5,"sensors":0}"#,
        );
        assert_eq!(a["accepted"], true);
        assert!(ship.advance().contains(&"power"));
        let refused = ship.answer("fire-beams", "{}");
        assert_eq!(refused["accepted"], false);
        ship.answer("clock", r#"{"paused":false}"#);
        let changed = ship.advance();
        assert!(changed.contains(&"status"));
    }

    #[test]
    fn reset_reports_the_new_engagement_as_changed() {
        let mut ship = Ship::fresh(42);
        ship.answer("clock", r#"{"paused":false}"#);
        for _ in 0..30 {
            ship.advance();
        }
        assert_eq!(ship.answer("reset", "{}")["accepted"], true);
        assert!(ship.advance().contains(&"status"));
        assert_eq!(ship.sim.tick(), 0);
    }
}
