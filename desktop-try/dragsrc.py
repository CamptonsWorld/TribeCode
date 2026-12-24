"""A small window that files can be dragged from: python3.12 dragsrc.py x y file..."""
import sys, gi
gi.require_version('Gtk', '3.0'); gi.require_version('Gdk', '3.0')
from gi.repository import Gtk, Gdk, GLib
x, y, files = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3:]
w = Gtk.Window(type=Gtk.WindowType.POPUP); w.set_default_size(120, 60); w.move(x, y)
b = Gtk.EventBox(); b.add(Gtk.Label(label="FILES")); w.add(b)
b.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [], Gdk.DragAction.COPY); b.drag_source_add_uri_targets()
b.connect('drag-data-get', lambda _w, _c, data, _i, _t: data.set_uris([GLib.filename_to_uri(f) for f in files]))
b.connect('drag-end', lambda *_: print('drag ended', flush=True))
w.show_all(); print('ready', flush=True); Gtk.main()
