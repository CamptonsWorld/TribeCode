//! Where a dropped folder lies on this computer. The page takes what is dropped on it (window.rs), and like any page it is
//! handed the files, not the place they came from. A project can live in the dropped folder itself, so the page asks for
//! that place right after a drop (app/ui/dropzone.js, realPaths):
//!   Windows: it hands the dropped files back to the web view, which knows their paths and tells us; the answer is the
//!            event "dropped".
//!   Mac:     what was dragged last still lies on the Mac's drag board; the answer is the command dropped_paths.
//!   Linux:   the app takes the drops itself, and Tauri's own event says the paths.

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
    Vec::new()
}

#[cfg(windows)]
pub fn tell_the_page(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use tauri::Emitter;
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, WebMessageReceivedEventHandler};
    use windows_core::{Interface, PWSTR};
    let page = window.clone();
    window.with_webview(move |view| {
        let heard = WebMessageReceivedEventHandler::create(Box::new(move |_, message| {
            let Some(message) = message else { return Ok(()) };
            let mut paths = Vec::new();
            unsafe {
                let (files, mut n) = (message.cast::<ICoreWebView2WebMessageReceivedEventArgs2>()?.AdditionalObjects()?, 0);
                files.Count(&mut n)?;
                for i in 0..n {
                    let mut path = PWSTR::null();
                    files.GetValueAtIndex(i)?.cast::<ICoreWebView2File>()?.Path(&mut path)?;
                    paths.push(take_pwstr(path));
                }
            }
            if !paths.is_empty() {
                let _ = page.emit("dropped", paths);
            }
            Ok(())
        }));
        let _ = unsafe { view.controller().CoreWebView2().and_then(|core| core.add_WebMessageReceived(&heard, &mut 0)) };
    })
}
