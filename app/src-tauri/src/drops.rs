//! Where a dropped folder lies on this computer. The page takes what is dropped on it (window.rs), and like any page it is
//! handed the files, not the place they came from. A project can live in the dropped folder itself, so the page asks for
//! that place right after a drop (app/ui/dropzone.js, realPaths):
//!   Windows: it hands the dropped files back to the web view, which knows their paths and tells us; the answer is the
//!            event "dropped".
//!   Mac:     what was dragged last still lies on the Mac's drag board; the answer is the command dropped_paths.
//!   Linux:   the app takes the drops itself, and Tauri's own event says the paths.

pub static SAID: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());
fn say(s: String) { SAID.lock().unwrap().push(s); }
#[tauri::command]
pub fn dropped_paths() -> Vec<String> {
    #[cfg(target_os = "macos")]
    {
        use objc2_app_kit::{NSPasteboard, NSPasteboardNameDrag, NSPasteboardTypeFileURL};
        use objc2_foundation::NSURL;
        let (board, file) = unsafe { (NSPasteboard::pasteboardWithName(NSPasteboardNameDrag), NSPasteboardTypeFileURL) };
        let items = board.pasteboardItems();
        return items.iter().flatten().filter_map(|item| {
            let url = item.stringForType(file)?;
            NSURL::URLWithString(&url)?.filePathURL()?.path().map(|p| p.to_string())
        }).collect();
    }
    #[cfg(not(target_os = "macos"))]
    return SAID.lock().unwrap().drain(..).collect();
}

#[cfg(windows)]
pub fn tell_the_page(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use tauri::Emitter;
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebMessageReceivedEventHandler};
    use windows_core::{Interface, PWSTR};
    let page = window.clone();
    window.with_webview(move |view| {
        let heard = WebMessageReceivedEventHandler::create(Box::new(move |_, message| {
            say(format!("a message came: {}", message.is_some()));
            let Some(message) = message else { return Ok(()) };
            let mut paths = Vec::new();
            unsafe {
                let mut js = PWSTR::null(); say(format!("as json: {:?} {}", message.WebMessageAsJson(&mut js), if js.is_null() { String::new() } else { take_pwstr(js).chars().take(200).collect::<String>() }));
                match message.cast::<ICoreWebView2WebMessageReceivedEventArgs2>() {
                    Err(e) => say(format!("no Args2: {e:?}")),
                    Ok(m) => match m.AdditionalObjects() {
                        Err(e) => say(format!("no AdditionalObjects: {e:?}")),
                        Ok(files) => { let mut n = 0; say(format!("count {:?} {n}", files.Count(&mut n))); say(format!("n = {n}"));
                            for i in 0..n { match files.GetValueAtIndex(i) { Err(e) => say(format!("{i}: no value {e:?}")), Ok(v) => match v.cast::<ICoreWebView2File>() { Err(e) => say(format!("{i}: not a file {e:?}")), Ok(f) => { let mut path = PWSTR::null(); let r = f.Path(&mut path); let p = if path.is_null() { String::from("(null)") } else { take_pwstr(path) }; say(format!("{i}: {r:?} {p}")); paths.push(p); } } } }
                        }
                    }
                }
            }
            if !paths.is_empty() {
                let r = page.emit("dropped", paths); say(format!("told the page: {r:?}"));
            }
            Ok(())
        }));
        say(String::from("asked to listen")); let r = unsafe { view.controller().CoreWebView2().and_then(|core| core.add_WebMessageReceived(&heard, &mut 0)) }; say(format!("listening: {r:?}"));
    })
}
