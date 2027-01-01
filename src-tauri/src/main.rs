// Borderdice for the desktop: a window around the same page as the website, with its files inside.
// The page gets no access to the system (there are no capabilities): what it needs is done here, and the
// only things it can ask for are the two steps of an update.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod update;

use std::path::{Path, PathBuf};
use tauri::{
    webview::{DownloadEvent, NewWindowResponse},
    AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_opener::OpenerExt;

// the page itself: tauri://localhost on a Mac, http://tauri.localhost on Windows
fn ours(url: &Url) -> bool {
    matches!(url.scheme(), "tauri" | "about" | "blob" | "data") || url.host_str() == Some("tauri.localhost")
}

// links to other sites open in the browser
fn outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

// "name.pdf", or "name (1).pdf" if it is taken
fn free_path(dir: &Path, name: &str) -> PathBuf {
    let file = Path::new(name);
    let stem = file.file_stem().and_then(|s| s.to_str()).unwrap_or("borderdice");
    let ext = file.extension().and_then(|s| s.to_str()).map(|e| format!(".{e}")).unwrap_or_default();
    (0..)
        .map(|n| dir.join(if n == 0 { format!("{stem}{ext}") } else { format!("{stem} ({n}){ext}") }))
        .find(|p| !p.exists())
        .unwrap()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(update::Ready::default())
        .invoke_handler(tauri::generate_handler![update::update_download, update::update_open])
        .setup(|app| {
            let (links, windows, files) = (app.handle().clone(), app.handle().clone(), app.handle().clone());
            let saved = std::sync::Mutex::new(None::<PathBuf>); // a Mac does not say where a finished download is
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Borderdice")
                .inner_size(1280.0, 840.0)
                .min_inner_size(380.0, 600.0)
                .on_navigation(move |url| {
                    let stay = ours(url);
                    if !stay {
                        outside(&links, url);
                    }
                    stay
                })
                .on_new_window(move |url, _| {
                    outside(&windows, &url);
                    NewWindowResponse::Deny
                })
                // the newspaper and the armistice go to Downloads, then their folder opens
                .on_download(move |_, event| {
                    match event {
                        DownloadEvent::Requested { destination, .. } => {
                            if let Ok(dir) = files.path().download_dir() {
                                let name = destination.file_name().and_then(|n| n.to_str()).unwrap_or("borderdice").to_owned();
                                *destination = free_path(&dir, &name);
                            }
                            *saved.lock().unwrap() = Some(destination.clone());
                        }
                        DownloadEvent::Finished { path, success: true, .. } => {
                            if let Some(p) = path.or_else(|| saved.lock().unwrap().take()) {
                                let _ = files.opener().reveal_item_in_dir(p);
                            }
                        }
                        _ => {}
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Borderdice could not start");
}
