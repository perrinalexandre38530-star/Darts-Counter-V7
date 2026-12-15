fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["desktop_info", "desktop_music_set_enabled", "desktop_music_snapshot"])),
    ).expect("MSS desktop build configuration");
}
