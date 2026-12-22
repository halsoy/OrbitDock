//! Real plugin process + MiraBox wire protocol + local mock game, with no physical hardware.
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use sc_telemetry_mock::MockServer;
use sc_telemetry_proto::v1::{
    ActorCrewRole, ActorFrame, ActorLocomotionState, ActorState, FrameHeader, GameFrame, GameState,
    TelemetryStreamResponse, TriggerGameActionStatus,
};
use serde_json::{json, Value};
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::{tungstenite::Message, WebSocketStream};

const UUID: &str = sd_protocol::streamdock::UUID;
const REGISTRATION_TOKEN: &str = "0123456789ABCDEFGHIJKLMNOPQRSTUV";
const WAIT: Duration = Duration::from_secs(10);

async fn send(socket: &mut WebSocketStream<TcpStream>, value: Value) {
    socket.send(Message::text(value.to_string())).await.unwrap();
}

async fn receive(
    socket: &mut WebSocketStream<TcpStream>,
    predicate: impl Fn(&Value) -> bool,
) -> Value {
    tokio::time::timeout(WAIT, async {
        loop {
            let frame = socket.next().await.expect("plugin is connected").unwrap();
            if let Message::Text(text) = frame {
                let value: Value = serde_json::from_str(&text).unwrap();
                if predicate(&value) {
                    return value;
                }
            }
        }
    })
    .await
    .expect("expected MiraBox response before timeout")
}

#[tokio::test]
async fn mirabox_executable_round_trips_telemetry_actions_and_inspector_to_mock_game() {
    let game = MockServer::builder()
        .actions([
            ("v_lights", "lights_controller"),
            ("v_toggle_all_doors", "seat_general"),
        ])
        .passphrase("orbitdock-functional-test")
        .trigger_status(TriggerGameActionStatus::Ok)
        .hang()
        .start()
        .await;
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let bundle = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../com.cloudimperiumgames.stardeck.sdPlugin");
    let executable_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join(format!("../../target/roundtrip-{}", std::process::id()));
    std::fs::create_dir_all(&executable_dir).unwrap();
    let executable = executable_dir.join("orbitdock.exe");
    std::fs::copy(env!("CARGO_BIN_EXE_sc-streamdeck"), &executable).unwrap();
    let mut child = tokio::process::Command::new(&executable)
        .args([
            "-port",
            &port.to_string(),
            "-pluginUUID",
            REGISTRATION_TOKEN,
            "-registerEvent",
            "registerPlugin",
            "-info",
            &json!({"application":{"platform":"windows","version":"3.10"},
                "devices":[{"id":"n3","name":"N3 E_112E","type":0,"size":{"columns":3,"rows":2}}]})
            .to_string(),
        ])
        .env("SC_STREAMDECK_PLUGIN_DIR", &bundle)
        .current_dir(&bundle)
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let (stream, _) = tokio::time::timeout(WAIT, listener.accept())
        .await
        .unwrap()
        .unwrap();
    let mut socket = tokio_tungstenite::accept_async(stream).await.unwrap();
    let registration = receive(&mut socket, |v| v["event"] == "registerPlugin").await;
    assert_eq!(registration["uuid"], REGISTRATION_TOKEN);
    receive(&mut socket, |v| v["event"] == "getGlobalSettings").await;
    send(
        &mut socket,
        json!({"event":"didReceiveGlobalSettings","payload":{"settings":{
            "host":"127.0.0.1","port":game.addr().port(),"passphrase":"orbitdock-functional-test",
            "passphrase_from_game":false,"auto_profile_switch":false,"key_intro":"off"
        }}}),
    )
    .await;
    let action = format!("{UUID}.trigger");
    let settings = json!({"action_name":"v_lights","press_effect":"check"});
    send(
        &mut socket,
        json!({"event":"willAppear","action":action,"context":"lights","device":"n3",
        "payload":{"controller":"Keypad","settings":settings}}),
    )
    .await;
    game.wait_for_list_actions_calls(1, WAIT).await;
    game.wait_for_stream_opens(1, WAIT).await;
    assert!(
        game.counters().trigger_calls.is_empty(),
        "rendering must not send actions"
    );
    send(&mut socket, json!({"event":"keyDown","action":action,"context":"lights","device":"n3","payload":{"settings":settings}})).await;
    assert_eq!(game.wait_for_trigger_calls(1, WAIT).await, vec!["v_lights"]);
    receive(&mut socket, |v| {
        v["event"] == "showOk" && v["context"] == "lights"
    })
    .await;
    send(&mut socket, json!({"event":"keyUp","action":action,"context":"lights","device":"n3","payload":{"settings":settings}})).await;
    send(&mut socket, json!({"event":"propertyInspectorDidAppear","action":action,"context":"lights","device":"n3"})).await;
    let inspector = receive(&mut socket, |v| {
        v["event"] == "sendToPropertyInspector" && v["context"] == "lights"
    })
    .await;
    assert_eq!(inspector["action"], action);
    assert_eq!(inspector["payload"]["source"], "live");
    assert!(inspector["payload"]["actions"]
        .as_array()
        .unwrap()
        .iter()
        .any(|a| a["name"] == "v_lights"));

    // A display gauge can acquire a game action through an inspector settings update.
    // Press events may omit settings; the saved instance settings must still be used.
    let gauge = format!("{UUID}.gauge");
    send(&mut socket, json!({"event":"willAppear","action":gauge,"context":"doors-gauge","device":"n3",
        "payload":{"controller":"Keypad","settings":{"field_id":"doors_open","press_kind":"none"}}})).await;
    send(&mut socket, json!({"event":"didReceiveSettings","action":gauge,"context":"doors-gauge","device":"n3",
        "payload":{"controller":"Keypad","settings":{"field_id":"doors_open","press_kind":"game","press_action":"v_toggle_all_doors","press_effect":"check"}}})).await;
    send(&mut socket, json!({"event":"keyDown","action":gauge,"context":"doors-gauge","device":"n3","payload":{}})).await;
    assert_eq!(
        game.wait_for_trigger_calls(2, WAIT).await,
        vec!["v_lights", "v_toggle_all_doors"]
    );
    receive(&mut socket, |v| {
        v["event"] == "showOk" && v["context"] == "doors-gauge"
    })
    .await;
    send(
        &mut socket,
        json!({"event":"keyUp","action":gauge,"context":"doors-gauge","device":"n3","payload":{}}),
    )
    .await;
    let dial = format!("{UUID}.encoder-instruments");
    send(
        &mut socket,
        json!({"event":"willAppear","action":dial,"context":"instrument","device":"n3",
        "payload":{"controller":"Knob","settings":{}}}),
    )
    .await;
    let image = receive(&mut socket, |v| {
        v["event"] == "setImage" && v["context"] == "instrument"
    })
    .await;
    assert_eq!(image["payload"]["target"], 0);
    assert!(image["payload"]["image"]
        .as_str()
        .unwrap()
        .starts_with("data:image/png;base64,"));
    assert_eq!(
        game.counters().trigger_calls,
        vec!["v_lights", "v_toggle_all_doors"]
    );

    // Exercise automatic foot -> pilot -> foot transitions on a 293SV3.
    // The final foot transition uses a manual page-five override.
    send(&mut socket, json!({"event":"deviceDidConnect","device":"293sv3","deviceInfo":{"name":"293SV3_133D","type":0,"size":{"columns":5,"rows":3}}})).await;
    game.reconfigure(|behaviour| {
        behaviour.passphrase = Some("page-switch-test".into());
        behaviour.interval = Duration::from_millis(40);
        behaviour.after_frames = sc_telemetry_mock::AfterFrames::Freeze;
        behaviour.frames = (0..120)
            .map(|index| {
                let seated = (40..80).contains(&index);
                TelemetryStreamResponse {
                    header: Some(FrameHeader {
                        sequence: index + 1,
                        ..FrameHeader::default()
                    }),
                    game: Some(GameFrame {
                        state: GameState::InGame as i32,
                        ..GameFrame::default()
                    }),
                    actor: Some(ActorFrame {
                        state: Some(ActorState {
                            locomotion: if seated {
                                ActorLocomotionState::Seated
                            } else {
                                ActorLocomotionState::OnFoot
                            } as i32,
                            crew_role: if seated {
                                ActorCrewRole::Pilot
                            } else {
                                ActorCrewRole::Unspecified
                            } as i32,
                            ..ActorState::default()
                        }),
                        ..ActorFrame::default()
                    }),
                    ..TelemetryStreamResponse::default()
                }
            })
            .collect();
    });
    let mut globals = json!({"host":"127.0.0.1","port":game.addr().port(),"passphrase":"page-switch-test",
        "passphrase_from_game":false,"auto_profile_switch":true,"auto_profile_switch_prompted":true,
        "profile_on_launch":false,"profile_switch_delay":0,"profile_altitude_delay":0,"key_intro":"off"});
    send(
        &mut socket,
        json!({"event":"didReceiveGlobalSettings","payload":{"settings":globals}}),
    )
    .await;
    let foot = receive(&mut socket, |v| {
        v["event"] == "switchToProfile" && v["device"] == "293sv3" && v["payload"]["page"] == 3
    })
    .await;
    assert_eq!(foot["context"], REGISTRATION_TOKEN);
    assert_eq!(
        foot["payload"]["profile"],
        "OrbitDock 293S.streamDockProfile"
    );
    receive(&mut socket, |v| {
        v["event"] == "switchToProfile" && v["device"] == "293sv3" && v["payload"]["page"] == 1
    })
    .await;
    globals["profile_on_foot_page"] = json!("page:5");
    send(
        &mut socket,
        json!({"event":"didReceiveGlobalSettings","payload":{"settings":globals}}),
    )
    .await;
    receive(&mut socket, |v| {
        v["event"] == "switchToProfile" && v["device"] == "293sv3" && v["payload"]["page"] == 5
    })
    .await;
    assert_eq!(
        game.counters().trigger_calls,
        vec!["v_lights", "v_toggle_all_doors"],
        "page switching sends no extra game actions"
    );
    socket.close(None).await.unwrap();
    assert!(tokio::time::timeout(WAIT, child.wait())
        .await
        .unwrap()
        .unwrap()
        .success());
    game.shutdown().await;
    std::fs::remove_dir_all(executable_dir).unwrap();
}
