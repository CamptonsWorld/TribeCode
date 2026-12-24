//! The app's window: tauri.conf.json's own settings, plus what that file can't say.
//!   A page that wants a second window (window.open, a link inside a previewed website) opens in the person's own browser.
//!   This app shows one window, and without an answer here such a button did nothing at all.
//!   On a Mac the web view drops every download that nobody takes. Here it goes to the Downloads folder, and because Mac and
//!   Linux show nothing about a download by themselves, the page says where it went. (Windows shows its own list.)
//!   Linux has nobody who asks about the microphone, so the web view says no to every voice note: here it says yes. A page in
//!   a frame, like a game somebody made, still can't have it. (Windows and Mac ask the person.)
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{webview::NewWindowResponse, App, Context, WebviewWindowBuilder};
use tauri_plugin_shell::ShellExt;

/// Tauri makes the windows of tauri.conf.json by itself, unless they say not to.
pub fn make_it_ourselves(context: &mut Context) {
    for w in &mut context.config_mut().app.windows {
        w.create = false;
    }
}

pub fn open(app: &App) -> tauri::Result<()> {
    let Some(config) = app.config().app.windows.first().cloned() else { return Ok(()) };
    let handle = app.handle().clone();
    let last = Mutex::new(None::<Instant>);
    let window = WebviewWindowBuilder::from_config(app.handle(), &config)?.on_new_window(move |url, _features| {
        // one page for one press: a page that asks again and again doesn't fill the person's browser
        let again = last.lock().map(|mut t| t.replace(Instant::now()).is_some_and(|b| b.elapsed() < Duration::from_millis(400))).unwrap_or(false);
        if !again && matches!(url.scheme(), "http" | "https" | "mailto" | "tel") {
            #[allow(deprecated)] // the opener plugin does the same; this one is here already, for links
            let _ = handle.shell().open(url.as_str(), None);
        }
        NewWindowResponse::Deny
    });
    #[cfg(target_os = "linux")]
    let window = if std::env::var_os("TC_NO_MIC").is_some() { window } else { window.on_permission_request(|_webview, kind| {
        use tauri::webview::{PermissionKind::*, PermissionResponse::*};
        if matches!(kind, Microphone | Camera) { Allow } else { Default }
    }) };
    #[cfg(not(windows))]
    let window = window.on_download(|webview, event| {
        if let tauri::webview::DownloadEvent::Finished { success, .. } = event {
            let say = if success { "Saved to your Downloads folder" } else { "The download didn’t work. Try again." };
            let _ = webview.eval(format!("window.TribeApp && TribeApp.toast('{say}')"));
        }
        true
    });
    let native = std::env::var_os("TC_NATIVE_DROPS").is_some() || (cfg!(target_os = "linux") && std::env::var_os("TC_WEB_DROPS").is_none());
    let window = if native { window } else { window.disable_drag_drop_handler() };
    window.build()?;
    Ok(())
}
