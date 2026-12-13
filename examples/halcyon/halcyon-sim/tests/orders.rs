//! Orders as the HTTP API and the browser build both receive them: a route
//! name and a JSON body, parsed by one function.
use halcyon_sim::{parse_order, Allocation, Command, Facing};
use serde_json::json;

#[test]
fn parses_every_order_the_stations_send() {
    assert_eq!(
        parse_order(
            "allocation",
            json!({"shields": 40, "weapons": 45, "engines": 5, "sensors": 0})
        ),
        Ok(Command::SetAllocation(Allocation {
            shields: 40,
            weapons: 45,
            engines: 5,
            sensors: 0
        }))
    );
    assert_eq!(
        parse_order("course", json!({"heading": 90.0, "throttle": 0.5})),
        Ok(Command::SetCourse {
            heading: 90.0,
            throttle: 0.5
        })
    );
    assert_eq!(
        parse_order("target", json!({"contact": "K-1"})),
        Ok(Command::SetTarget {
            contact: Some("K-1".into())
        })
    );
    assert_eq!(parse_order("fire-beams", json!({})), Ok(Command::FireBeams));
    assert_eq!(
        parse_order("fire-torpedo", json!(null)),
        Ok(Command::FireTorpedo)
    );
    assert_eq!(
        parse_order("shield-reinforce", json!({"facing": "fore"})),
        Ok(Command::ReinforceShield {
            facing: Some(Facing::Fore)
        })
    );
    assert_eq!(
        parse_order("overload", json!({"on": true})),
        Ok(Command::SetOverload { on: true })
    );
    assert_eq!(
        parse_order("clock", json!({"paused": false, "speed": 4})),
        Ok(Command::SetClock {
            paused: Some(false),
            speed: Some(4)
        })
    );
}

#[test]
fn says_what_is_wrong_with_a_bad_order() {
    assert!(parse_order("course", json!({"heading": "north"}))
        .unwrap_err()
        .contains("expected f64"));
    assert_eq!(
        parse_order("warp", json!({})).unwrap_err(),
        "unknown order warp"
    );
}
