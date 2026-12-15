#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::sync::{Mutex, atomic::{AtomicU64, Ordering}};
#[cfg(target_os = "windows")]
mod windows_music;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopInfo { platform: &'static str, version: &'static str, protocol: u32, music_bridge: bool }
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct MusicTrack { source: String, source_id: String, artist: String, title: String, playing: bool, album: Option<String>, album_image: Option<String>, duration: Option<f64>, position: Option<f64> }
#[derive(serde::Serialize)]
struct MusicSource { id: String, name: String, playing: bool }
#[derive(serde::Serialize)]
struct MusicSnapshot { enabled: bool, permission: bool, unavailable: bool, track: Option<MusicTrack>, sources: Vec<MusicSource> }
impl MusicSnapshot {
    fn empty(enabled: bool, unavailable: bool) -> Self { Self { enabled, permission: false, unavailable, track: None, sources: Vec::new() } }
}
// Odd = consent enabled; even = disabled. No persistence or history.
// A generation change invalidates an in-flight read even after disable/re-enable.
static CONSENT: AtomicU64 = AtomicU64::new(0);
static READ_LOCK: Mutex<()> = Mutex::new(());
fn check_origin(window: &tauri::WebviewWindow) -> Result<(), &'static str> {
    let url = window.url().map_err(|_| "MSS_ORIGIN_UNAVAILABLE")?;
    if window.label() != "main" || url.scheme() != "https"
        || url.host_str() != Some("multisports-scoring.pages.dev")
        || url.port_or_known_default() != Some(443)
        || !url.username().is_empty() || url.password().is_some() {
        return Err("MSS_ORIGIN_DENIED");
    }
    Ok(())
}
#[tauri::command]
fn desktop_info(window: tauri::WebviewWindow) -> Result<DesktopInfo, &'static str> {
    check_origin(&window)?;
    Ok(DesktopInfo { platform: if cfg!(target_os = "windows") { "windows" } else { "unsupported" }, version: env!("CARGO_PKG_VERSION"), protocol: 1, music_bridge: cfg!(target_os = "windows") })
}
#[tauri::command]
fn desktop_music_set_enabled(window: tauri::WebviewWindow, enabled: bool) -> Result<(), &'static str> {
    check_origin(&window)?;
    if !cfg!(target_os = "windows") { return Err("MSS_MUSIC_UNSUPPORTED"); }
    let _ = CONSENT.fetch_update(Ordering::SeqCst, Ordering::SeqCst, |n| {
        ((n % 2 == 1) != enabled).then_some(n.wrapping_add(1))
    });
    Ok(())
}
#[tauri::command]
async fn desktop_music_snapshot(window: tauri::WebviewWindow, preferred_source_id: Option<String>, previous_source_id: Option<String>) -> Result<MusicSnapshot, &'static str> {
    check_origin(&window)?;
    let generation = CONSENT.load(Ordering::SeqCst);
    if generation % 2 == 0 { return Ok(MusicSnapshot::empty(false, false)); }
    let preferred: String = preferred_source_id.unwrap_or_default().chars().take(256).collect();
    let previous: String = previous_source_id.unwrap_or_default().chars().take(256).collect();
    let data = tauri::async_runtime::spawn_blocking(move || {
        let _lock = READ_LOCK.try_lock().map_err(|_| "MSS_MUSIC_BUSY")?;
        if CONSENT.load(Ordering::SeqCst) != generation { return Err("MSS_MUSIC_CANCELLED"); }
        #[cfg(target_os = "windows")]
        { Ok(windows_music::snapshot(&preferred, &previous).unwrap_or_else(|_| MusicSnapshot::empty(true, true))) }
        #[cfg(not(target_os = "windows"))]
        { let _ = (preferred, previous); Ok(MusicSnapshot::empty(true, true)) }
    }).await.map_err(|_| "MSS_MUSIC_WORKER_FAILED")??;
    check_origin(&window)?;
    if CONSENT.load(Ordering::SeqCst) != generation { return Err("MSS_MUSIC_CANCELLED"); }
    Ok(data)
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![desktop_info, desktop_music_set_enabled, desktop_music_snapshot])
        .run(tauri::generate_context!())
        .expect("MSS Desktop startup failed");
}
