//! Opt-in GSMTC metadata and explicit transport commands. No audio capture or network requests.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::{codecs::jpeg::JpegEncoder, ImageFormat, ImageReader, Limits};
use std::{io::Cursor, collections::BTreeMap};
use windows::{
    core::Result as WinResult,
    Media::Control::{GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as Properties,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status},
    Storage::Streams::DataReader,
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};
use super::{MusicSnapshot, MusicSource, MusicTrack};

struct Apartment;
impl Apartment {
    fn new() -> WinResult<Self> { unsafe { RoInitialize(RO_INIT_MULTITHREADED)?; } Ok(Self) }
}
impl Drop for Apartment { fn drop(&mut self) { unsafe { RoUninitialize(); } } }

fn bounded(s: String, n: usize) -> String { s.trim().chars().take(n).collect() }
fn own_source(id: &str) -> bool {
    let id = id.to_ascii_lowercase();
    id.contains("multisportsscoring") || id.contains("multisports-scoring") || id.contains("mss-desktop") || id.contains("msedgewebview2")
}
fn display_source(id: &str) -> String {
    let lower = id.to_ascii_lowercase();
    for (needle, name) in [("spotify", "Spotify"), ("deezer", "Deezer"), ("qobuz", "Qobuz"), ("tidal", "TIDAL"), ("plexamp", "Plexamp"), ("vlc", "VLC"), ("firefox", "Firefox"), ("chrome", "Chrome"), ("msedge", "Microsoft Edge"), ("music.ui", "Windows Media Player"), ("applemusic", "Apple Music")] {
        if lower.contains(needle) { return name.into(); }
    }
    bounded(id.rsplit(['\\', '/']).next().unwrap_or(id).to_string(), 120)
}
fn priority(status: Status) -> u8 {
    if status == Status::Playing { 3 } else if status == Status::Changing { 2 } else if status == Status::Paused { 1 } else { 0 }
}
// Prefer actual playback, then explicit preference, then previous source, then Windows' current session.
fn rank(priority: u8, id: &str, preferred: &str, previous: &str, current: bool) -> (u8, bool, bool, bool) {
    (priority, !preferred.is_empty() && id == preferred, !previous.is_empty() && id == previous, current)
}
fn cover(p: &Properties) -> Option<String> {
    let stream = p.Thumbnail().ok()?.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()?;
    if size == 0 || size > 4 * 1024 * 1024 { return None; }
    let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0).ok()?).ok()?;
    if reader.LoadAsync(size as u32).ok()?.get().ok()? != size as u32 { return None; }
    let mut bytes = vec![0; size as usize];
    reader.ReadBytes(&mut bytes).ok()?;
    let mut decoder = ImageReader::new(Cursor::new(bytes)).with_guessed_format().ok()?;
    match decoder.format()? { ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::WebP => (), _ => return None }
    let mut limits = Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    limits.max_alloc = Some(64 * 1024 * 1024);
    decoder.limits(limits);
    let small = decoder.decode().ok()?.thumbnail(128, 128).to_rgb8();
    let mut jpg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpg, 75).encode_image(&small).ok()?;
    let result = format!("data:image/jpeg;base64,{}", STANDARD.encode(jpg));
    (result.len() < 100_000).then_some(result)
}
fn seconds(ticks: i64) -> Option<f64> { (ticks >= 0).then_some(ticks as f64 / 10_000_000.0) }
fn actions(session: &Session) -> Vec<&'static str> {
    let Ok(info) = session.GetPlaybackInfo() else { return Vec::new() };
    let Ok(c) = info.Controls() else { return Vec::new() };
    let mut result = Vec::new();
    for (name, enabled) in [("play", c.IsPlayEnabled()), ("pause", c.IsPauseEnabled()), ("previous", c.IsPreviousEnabled()), ("next", c.IsNextEnabled()), ("stop", c.IsStopEnabled())] {
        if enabled.unwrap_or(false) { result.push(name); }
    }
    result
}
pub(super) fn command(id: &str, action: &str, allowed: impl Fn() -> bool) -> WinResult<bool> {
    if own_source(id) || !allowed() { return Ok(false); }
    let _apartment = Apartment::new()?;
    let manager = Manager::RequestAsync()?.get()?;
    let sessions = manager.GetSessions()?;
    // Fail closed on ambiguous app IDs (e.g. multiple tabs in the same browser).
    let mut target = None;
    for i in 0..sessions.Size()? {
        let s = sessions.GetAt(i)?;
        if bounded(s.SourceAppUserModelId()?.to_string_lossy(), 256) != id { continue; }
        if target.is_some() { return Ok(false); }
        target = Some(s);
    }
    let Some(s) = target else { return Ok(false) };
    if priority(s.GetPlaybackInfo()?.PlaybackStatus()?) == 0 || !actions(&s).contains(&action) || !allowed() { return Ok(false); }
    match action {
        "play" => s.TryPlayAsync()?.get(),
        "pause" => s.TryPauseAsync()?.get(),
        "previous" => s.TrySkipPreviousAsync()?.get(),
        "next" => s.TrySkipNextAsync()?.get(),
        "stop" => s.TryStopAsync()?.get(),
        _ => Ok(false),
    }
}
fn track(session: &Session, id: &str, playing: bool) -> Option<MusicTrack> {
    let p = session.TryGetMediaPropertiesAsync().ok().and_then(|op| op.get().ok());
    let title = p.as_ref().and_then(|m| m.Title().ok()).map(|s| bounded(s.to_string_lossy(), 300)).unwrap_or_default();
    if title.is_empty() && !playing { return None; }
    let artist = p.as_ref().and_then(|m| m.Artist().ok()).map(|s| bounded(s.to_string_lossy(), 300)).unwrap_or_default();
    let album = p.as_ref().and_then(|m| m.AlbumTitle().ok()).map(|s| bounded(s.to_string_lossy(), 300)).filter(|s| !s.is_empty());
    let mut duration = None;
    let mut position = None;
    if let Ok(t) = session.GetTimelineProperties() {
        if let (Ok(start), Ok(end)) = (t.StartTime(), t.EndTime()) {
            duration = seconds(end.Duration.saturating_sub(start.Duration)).filter(|x| *x > 0.0);
            position = t.Position().ok().and_then(|v| seconds(v.Duration.saturating_sub(start.Duration)));
            if let (Some(d), Some(pos)) = (duration, position) { position = Some(pos.min(d)); }
        }
    }
    Some(MusicTrack { source: display_source(id), source_id: id.into(), artist, title, playing, album, album_image: p.as_ref().and_then(cover), duration, position, actions: actions(session) })
}
pub(super) fn snapshot(preferred: &str, previous: &str) -> WinResult<MusicSnapshot> {
    let _apartment = Apartment::new()?;
    let manager = Manager::RequestAsync()?.get()?;
    let current = manager.GetCurrentSession().ok();
    let sessions = manager.GetSessions()?;
    let mut sources = BTreeMap::<String, MusicSource>::new();
    let mut candidates = Vec::new();
    let mut counts = BTreeMap::<String,usize>::new();
    for i in 0..sessions.Size()? {
        let Ok(s) = sessions.GetAt(i) else { continue };
        let Ok(raw_id) = s.SourceAppUserModelId() else { continue };
        let id = bounded(raw_id.to_string_lossy(), 256);
        if id.is_empty() || own_source(&id) { continue; }
        *counts.entry(id.clone()).or_default() += 1;
        let Ok(status) = s.GetPlaybackInfo().and_then(|p| p.PlaybackStatus()) else { continue };
        let p = priority(status);
        if p == 0 { continue; }
        let playing = p >= 2;
        sources.entry(id.clone()).and_modify(|v| v.playing |= playing).or_insert_with(|| MusicSource { id: id.clone(), name: display_source(&id), playing });
        let is_current = current.as_ref().map(|c| c == &s).unwrap_or(false);
        candidates.push((rank(p, &id, preferred, previous, is_current), id, s, playing));
    }
    candidates.sort_by(|a,b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    let track = candidates.iter().find_map(|(_,id,s,playing)| {
        let mut t = track(s,id,*playing)?;
        if counts.get(id) != Some(&1) { t.actions.clear(); }
        Some(t)
    });
    Ok(MusicSnapshot { enabled: true, permission: true, unavailable: false, track, sources: sources.into_values().collect() })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn ranking() {
        assert!(rank(3,"a","b","b",false)>rank(1,"b","b","b",true));
        assert!(rank(3,"b","b","a",false)>rank(3,"a","b","a",true));
        assert!(rank(3,"a","","",true)>rank(3,"b","","",false));
        assert!(rank(3,"b","","b",false)>rank(3,"a","","b",true));
        assert!(own_source("Microsoft.MSEdgeWebView2.exe"));
        assert!(!own_source("Chrome"));
        assert_eq!(seconds(10_000_000),Some(1.0));
        assert_eq!(seconds(-1),None);
    }
}
