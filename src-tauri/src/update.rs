// Fetches a newer version for the page (public/update.js), which only says which one: the address is made here.
use sha2::{Digest, Sha256};
use std::{fs, io::{Read, Write}, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_opener::OpenerExt;

const RELEASES: &str = "https://github.com/nicolorisitano82/borderdice/releases/download";
#[cfg(windows)]
const FILE: (&str, &str, &str) = ("Borderdice-windows-setup.exe", "Borderdice", "-setup.exe");
#[cfg(not(windows))]
const FILE: (&str, &str, &str) = ("Borderdice-mac.dmg", "Borderdice", ".dmg");
// a development build can be pointed at a server on this computer, to try an update without publishing one
fn releases() -> String {
    #[cfg(debug_assertions)]
    if let Ok(local) = std::env::var("BORDERDICE_RELEASES") {
        return local;
    }
    RELEASES.into()
}
const MAX: u64 = 200_000_000;

#[derive(Default)]
pub struct Ready(Mutex<Option<PathBuf>>);

fn get(url: &str) -> Result<ureq::http::Response<ureq::Body>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(!cfg!(debug_assertions))
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_global(Some(Duration::from_secs(900)))
        .user_agent("Borderdice")
        .build()
        .into();
    agent.get(url).call().map_err(|e| e.to_string())
}

fn is_version(v: &str) -> bool {
    let parts: Vec<_> = v.split('.').collect();
    parts.len() == 3 && parts.iter().all(|p| !p.is_empty() && p.len() < 6 && p.bytes().all(|b| b.is_ascii_digit()))
}

// Downloads a version, checks it and returns the name of the file in Downloads. The error "checksum" means a damaged file.
#[tauri::command(async)]
pub fn update_download(app: AppHandle, window: WebviewWindow, ready: State<Ready>, version: String) -> Result<String, String> {
    if !is_version(&version) {
        return Err("version".into());
    }
    let url = format!("{}/v{version}/{}", releases(), FILE.0);
    let sum = get(&format!("{url}.sha256"))?.into_body().read_to_string().map_err(|e| e.to_string())?;
    let expected = sum.split_whitespace().next().unwrap_or("").trim_start_matches('\\').to_lowercase();

    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let path = crate::free_path(&dir, &format!("{}-{version}{}", FILE.1, FILE.2));
    let part = path.with_extension("part");
    let fetch = || -> Result<String, String> {
        let answer = get(&url)?;
        let total = answer.headers().get("content-length").and_then(|n| n.to_str().ok()?.parse::<u64>().ok()).unwrap_or(0);
        let mut body = answer.into_body().into_reader().take(MAX);
        let mut file = fs::File::create(&part).map_err(|e| e.to_string())?;
        let (mut hash, mut buffer, mut done, mut shown) = (Sha256::new(), vec![0u8; 1 << 16], 0u64, 0u64);
        loop {
            let n = body.read(&mut buffer).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            hash.update(&buffer[..n]);
            file.write_all(&buffer[..n]).map_err(|e| e.to_string())?;
            done += n as u64;
            if total > 0 && done * 50 / total != shown {
                shown = done * 50 / total;
                let _ = window.eval(format!("dispatchEvent(new CustomEvent('update-progress', {{ detail: {} }}))", done as f64 / total as f64));
            }
        }
        file.sync_all().map_err(|e| e.to_string())?;
        Ok(hash.finalize().iter().map(|b| format!("{b:02x}")).collect())
    };
    let result = fetch().and_then(|got| if got == expected { fs::rename(&part, &path).map_err(|e| e.to_string()) } else { Err("checksum".into()) });
    if let Err(e) = result {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_owned();
    *ready.0.lock().unwrap() = Some(path);
    Ok(name)
}

// Opens what was downloaded and closes the app, so that it can be replaced.
#[tauri::command]
pub fn update_open(app: AppHandle, ready: State<Ready>) -> Result<(), String> {
    let path = ready.0.lock().unwrap().clone().ok_or("nothing")?;
    app.opener().open_path(path.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())?;
    app.exit(0);
    Ok(())
}
