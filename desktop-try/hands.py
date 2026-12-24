"""A real mouse and keyboard, pictures of the screen, and a window files can be dragged from: Windows, Mac and Linux. Pillow only."""
import os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); WIN, MAC = sys.platform == "win32", sys.platform == "darwin"
if WIN:
    import ctypes; U = ctypes.windll.user32
    try: ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception: U.SetProcessDPIAware()
    def mouse(kind, x, y):
        U.SetCursorPos(int(x), int(y))
        if kind == "move": U.mouse_event(0x0001, 0, 0, 0, 0)
        if kind == "down": U.mouse_event(0x0002, 0, 0, 0, 0)
        if kind == "up": U.mouse_event(0x0004, 0, 0, 0, 0)
    def key(name): k = {"esc": 0x1B, "enter": 0x0D}[name]; U.keybd_event(k, 0, 0, 0); time.sleep(.05); U.keybd_event(k, 0, 2, 0)
elif MAC:
    import Quartz as Q; held = [False]
    def mouse(kind, x, y):
        t = {"move": Q.kCGEventLeftMouseDragged if held[0] else Q.kCGEventMouseMoved, "down": Q.kCGEventLeftMouseDown, "up": Q.kCGEventLeftMouseUp}[kind]
        if kind != "move": held[0] = kind == "down"
        e = Q.CGEventCreateMouseEvent(None, t, (x, y), Q.kCGMouseButtonLeft)
        if kind != "move": Q.CGEventSetIntegerValueField(e, Q.kCGMouseEventClickState, 1)
        Q.CGEventPost(Q.kCGHIDEventTap, e)
    def key(name):
        k = {"esc": 53, "enter": 36}[name]
        for down in (True, False): Q.CGEventPost(Q.kCGHIDEventTap, Q.CGEventCreateKeyboardEvent(None, k, down)); time.sleep(.05)
else:
    x_ = lambda *a: subprocess.run(["xdotool", *map(str, a)], capture_output=True)
    def mouse(kind, x, y):
        x_("mousemove", int(x), int(y))
        if kind != "move": x_("mouse" + kind, 1)
    def key(name): x_("key", {"esc": "Escape", "enter": "Return"}[name])
def windows():
    try:
        if WIN: return subprocess.run(["powershell", "-Command", "Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { $_.ProcessName + ': ' + $_.MainWindowTitle }"], capture_output=True, text=True, timeout=40).stdout.split("\n")[:12]
        if MAC: return [f"{w.get('kCGWindowOwnerName')}: {w.get('kCGWindowName', '')} {dict(w['kCGWindowBounds']).get('Width')}x{dict(w['kCGWindowBounds']).get('Height')} level {w.get('kCGWindowLayer')}" for w in Q.CGWindowListCopyWindowInfo(Q.kCGWindowListOptionOnScreenOnly, 0) if w.get('kCGWindowLayer', 0) < 25][:12]
        ids = subprocess.run(["xdotool", "search", "--onlyvisible", "--name", "."], capture_output=True, text=True).stdout.split(); return [subprocess.run(["xdotool", "getwindowname", i, "getwindowgeometry", i], capture_output=True, text=True).stdout.replace("\n", " ").strip()[:120] for i in ids][:12]
    except Exception as e: return str(e)
def answer():
    """The Mac's own questions (microphone, local network): press Allow, like the person would."""
    said = []
    if MAC:
        for w in Q.CGWindowListCopyWindowInfo(Q.kCGWindowListOptionOnScreenOnly, 0):
            if w.get("kCGWindowOwnerName") in ("UserNotificationCenter", "UserNotificationCenterAgent"):
                b = dict(w["kCGWindowBounds"]); click(b["X"] + b["Width"] * .727, b["Y"] + b["Height"] - 31); said.append(f"{b['Width']:.0f}x{b['Height']:.0f}"); time.sleep(1.2)
    return said
def cancel_print():
    """The Mac's print window hangs on ours: press its Cancel."""
    if MAC:
        for w in Q.CGWindowListCopyWindowInfo(Q.kCGWindowListOptionOnScreenOnly, 0):
            b = dict(w["kCGWindowBounds"])
            if w.get("kCGWindowOwnerName") == "TribeCode" and not w.get("kCGWindowName") and 700 < b["Width"] < 860: click(b["X"] + b["Width"] * .824, b["Y"] + b["Height"] - 31); return "Cancel pressed"
def click(x, y): mouse("move", x, y); time.sleep(.15); mouse("down", x, y); time.sleep(.08); mouse("up", x, y); time.sleep(.15)
def drag(x1, y1, x2, y2, before_up=None):
    mouse("move", x1, y1); time.sleep(.3); mouse("down", x1, y1); time.sleep(.3)
    for i in range(1, 6): mouse("move", x1 + (3 if x2 >= x1 else -3) * i, y1 + (3 if y2 >= y1 else -3) * i); time.sleep(.06)
    sx, sy = x1 + (15 if x2 >= x1 else -15), y1 + (15 if y2 >= y1 else -15)
    for i in range(1, 31): mouse("move", sx + (x2 - sx) * i / 30, sy + (y2 - sy) * i / 30); time.sleep(.03)
    for i in range(10): mouse("move", x2 + i % 3 * 2, y2 + i % 2 * 2); time.sleep(.07)
    if before_up: before_up()
    mouse("up", x2, y2); time.sleep(.9)
def picture(file):
    from PIL import ImageGrab
    im = ImageGrab.grab() if WIN or MAC else ImageGrab.grab(xdisplay=os.environ["DISPLAY"])
    im = im.convert("RGB"); w = 1100
    if im.width > w: im = im.resize((w, im.height * w // im.width))
    im.save(file, quality=62); return im.size
PS = """Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing
$f = New-Object Windows.Forms.Form; $f.FormBorderStyle = 'None'; $f.StartPosition = 'Manual'; $f.Location = New-Object Drawing.Point(%d, %d); $f.Size = New-Object Drawing.Size(140, 70); $f.TopMost = $true; $f.BackColor = 'Gold'
$l = New-Object Windows.Forms.Label; $l.Text = 'FILES'; $l.Dock = 'Fill'; $f.Controls.Add($l); $files = [string[]]@(%s)
$l.Add_MouseDown({ $d = New-Object Windows.Forms.DataObject; $d.SetData([Windows.Forms.DataFormats]::FileDrop, $files); $r = $l.DoDragDrop($d, 'Copy'); [Console]::Out.WriteLine("drag ended: $r"); [Console]::Out.Flush() })
$f.Add_Shown({ [Console]::Out.WriteLine('ready'); [Console]::Out.Flush() }); [Windows.Forms.Application]::Run($f)"""
SWIFT = """import Cocoa
class V: NSView, NSDraggingSource {
  func draggingSession(_ s: NSDraggingSession, sourceOperationMaskFor c: NSDraggingContext) -> NSDragOperation { return .copy }
  func draggingSession(_ s: NSDraggingSession, endedAt p: NSPoint, operation o: NSDragOperation) { print("drag ended: \\(o.rawValue)"); fflush(stdout) }
  override func acceptsFirstMouse(for e: NSEvent?) -> Bool { return true }
  override func draw(_ r: NSRect) { NSColor.systemYellow.setFill(); r.fill() }
  override func mouseDragged(with e: NSEvent) {
    let items = CommandLine.arguments.dropFirst(3).map { (f: String) -> NSDraggingItem in let i = NSDraggingItem(pasteboardWriter: NSURL(fileURLWithPath: f)); i.setDraggingFrame(NSRect(x: 0, y: 0, width: 32, height: 32), contents: NSWorkspace.shared.icon(forFile: f)); return i }
    beginDraggingSession(with: items, event: e, source: self)
  }
}
let a = NSApplication.shared; a.setActivationPolicy(.accessory)
let x = Double(CommandLine.arguments[1])!, y = Double(CommandLine.arguments[2])!, h = NSScreen.main!.frame.height
let w = NSWindow(contentRect: NSRect(x: x, y: h - y - 70, width: 140, height: 70), styleMask: [.borderless], backing: .buffered, defer: false); w.level = .floating; w.contentView = V(); w.orderFrontRegardless(); print("ready"); fflush(stdout); a.run()"""
def files_window(x, y, files):
    if WIN:
        p = os.path.join(HERE, "src.ps1"); open(p, "w", encoding="utf-8-sig").write(PS % (x, y, ", ".join("'" + f.replace("'", "''") + "'" for f in files))); cmd = ["powershell", "-STA", "-ExecutionPolicy", "Bypass", "-File", p]
    elif MAC:
        p = os.path.join(HERE, "src.swift"); b = p[:-6]; open(p, "w").write(SWIFT)
        if not os.path.exists(b): subprocess.run(["swiftc", "-o", b, p], check=True)
        cmd = [b, str(x), str(y), *files]
    else: cmd = ["/usr/bin/python3.12", os.environ.get("DRAGSRC", os.path.join(HERE, "dragsrc.py")), str(x), str(y), *files]
    q = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True); assert "ready" in q.stdout.readline(); time.sleep(.8); return q
