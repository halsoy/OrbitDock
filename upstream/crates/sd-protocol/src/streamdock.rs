//! MiraBox host boundary. The telemetry and rendering engine stays host-independent.
use crate::{Inbound, Outbound};
use serde_json::{json, Value};

pub const UUID: &str = "com.community.orbitdock";
const ORIGINAL: &str = "com.cloudimperiumgames.stardeck";

/// Stream Dock supplies a generated registration token as `-pluginUUID`.
/// Identify the published executable independently of that token.
pub fn is_host(plugin_uuid: &str) -> bool {
    let executable = std::env::current_exe().unwrap_or_default();
    is_host_executable(plugin_uuid, &executable.to_string_lossy())
}

fn is_host_executable(plugin_uuid: &str, executable: &str) -> bool {
    plugin_uuid == UUID
        || executable
            .rsplit(['/', '\\'])
            .next()
            .is_some_and(|name| name.eq_ignore_ascii_case("orbitdock.exe"))
}

fn translate(value: &mut Value, from: &str, to: &str) {
    match value {
        Value::String(s) if s.starts_with(from) => *s = s.replacen(from, to, 1),
        Value::Array(items) => items.iter_mut().for_each(|v| translate(v, from, to)),
        Value::Object(items) => items.values_mut().for_each(|v| translate(v, from, to)),
        _ => {}
    }
}

/// Device names, rather than Elgato's overlapping type numbers, identify MiraBox models.
pub fn device(info: &mut Value) {
    let name = info["name"].as_str().unwrap_or("").to_uppercase();
    let (kind, columns, rows) = if name.contains("N3") {
        (303, 3, 2)
    } else if name.contains("N1") {
        (301, 3, 5)
    } else if name.contains("293") {
        (293, 5, 3)
    } else {
        return;
    };
    info["type"] = json!(kind);
    info["size"] = json!({"columns":columns,"rows":rows});
}

pub fn registration(raw: &str) -> Result<Value, serde_json::Error> {
    let mut value: Value = serde_json::from_str(raw)?;
    if let Some(devices) = value.get_mut("devices").and_then(Value::as_array_mut) {
        for info in devices {
            device(info);
        }
    }
    Ok(value)
}

pub fn inbound(raw: &str) -> Result<Inbound, serde_json::Error> {
    let mut value: Value = serde_json::from_str(raw)?;
    translate(&mut value, UUID, ORIGINAL);
    if value["event"] == "deviceDidConnect" {
        device(&mut value["deviceInfo"]);
    }
    if matches!(
        value["payload"]["controller"].as_str(),
        Some("Knob" | "Information")
    ) {
        value["payload"]["controller"] = json!("Encoder");
    }
    // Older host releases omit controller on lifecycle notifications.
    if value["action"]
        .as_str()
        .is_some_and(|a| a.contains(".encoder-"))
        && value["payload"].is_object()
    {
        value["payload"]["controller"] = json!("Encoder");
    }
    serde_json::from_value(value)
}

pub fn outbound(command: &Outbound) -> Result<Option<String>, serde_json::Error> {
    let mut value = serde_json::to_value(command)?;
    translate(&mut value, ORIGINAL, UUID);
    match value["event"].as_str().unwrap_or("") {
        "setFeedbackLayout" | "didReceiveConfigurationContext" | "didInvokeMethod" => {
            return Ok(None)
        }
        "setFeedback" => {
            let Some(image) = value["payload"]["instrument"].as_str().map(str::to_owned) else {
                return Ok(None);
            };
            value["event"] = json!("setImage");
            value["payload"] = json!({"image":image,"target":0});
        }
        "setImage" | "setTitle" => {
            value["payload"]["target"] = json!(0);
            if value["event"] == "setTitle" && value["payload"]["title"].is_null() {
                value["payload"]["title"] = json!("");
            }
        }
        "switchToProfile" => {
            // Stream Dock's SDK explicitly numbers pages from 1.
            if let Some(page) = value["payload"]["page"].as_u64() {
                value["payload"]["page"] = json!(page + 1);
            }
            if let Some(profile) = value["payload"]["profile"].as_str() {
                let profile = profile.strip_prefix("profiles/").unwrap_or(profile);
                // Must exactly match Profiles[].Name in the MiraBox manifest.
                value["payload"]["profile"] = json!(match profile {
                    "OrbitDock 293S" | "OrbitDock N3" | "OrbitDock N1" => {
                        format!("{profile}.streamDockProfile")
                    }
                    _ => profile.to_owned(),
                });
            }
        }
        _ => {}
    }
    Ok(Some(serde_json::to_string(&value)?))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn generated_registration_tokens_do_not_disable_the_host_adapter() {
        for token in [
            "0123456789ABCDEFGHIJKLMNOPQRSTUV",
            "another-runtime-token",
            "",
        ] {
            assert!(is_host_executable(
                token,
                r"D:\custom path\plugins\orbitdock.exe"
            ));
            assert!(is_host_executable(token, "C:/plugins/OrbitDock.EXE"));
        }
        assert!(is_host_executable(UUID, "sc-streamdeck.exe"));
        assert!(!is_host_executable(
            "another-runtime-token",
            "sc-streamdeck.exe"
        ));
    }
    #[test]
    fn models_do_not_reuse_elgato_types() {
        for (name, kind) in [
            ("N3 E_112E", 303),
            ("N1 E_4B3B", 301),
            ("Stream Dock 293S", 293),
        ] {
            let mut v = json!({"name":name,"type":0});
            device(&mut v);
            assert_eq!(v["type"], kind);
        }
    }
    #[test]
    fn knob_lifecycle_and_uuid_are_translated() {
        let e = inbound(r#"{"event":"willAppear","action":"com.community.orbitdock.encoder-ship","context":"k","device":"n3","payload":{"controller":"Knob","settings":{}}}"#).unwrap();
        let Inbound::WillAppear(e) = e else { panic!() };
        assert_eq!(e.payload.controller, Some(crate::Controller::Encoder));
        assert_eq!(e.action, format!("{ORIGINAL}.encoder-ship"));
    }
    #[test]
    fn dial_art_uses_streamdock_images() {
        let cmd =
            Outbound::set_feedback("knob", json!({"instrument":"data:image/png;base64,AA=="}));
        let v: Value = serde_json::from_str(&outbound(&cmd).unwrap().unwrap()).unwrap();
        assert_eq!(v["event"], "setImage");
        assert_eq!(v["payload"]["target"], 0);
    }
    #[test]
    fn pages_are_one_based_only_on_the_wire() {
        let cmd = Outbound::SwitchToProfile {
            context: ORIGINAL.into(),
            device: "n3".into(),
            payload: crate::SwitchToProfilePayload {
                profile: "profiles/OrbitDock N3".into(),
                page: Some(0),
            },
        };
        let v: Value = serde_json::from_str(&outbound(&cmd).unwrap().unwrap()).unwrap();
        assert_eq!(v["payload"]["page"], 1);
        assert_eq!(v["payload"]["profile"], "OrbitDock N3.streamDockProfile");
        assert_eq!(v["context"], UUID);
    }
}
