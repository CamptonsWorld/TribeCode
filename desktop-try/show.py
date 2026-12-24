"""The pictures as text in the job's log: PIC name / P|base64 / END (GitHub's artifacts can't be fetched from everywhere)."""
import base64, pathlib, sys, textwrap
for f in sorted(pathlib.Path(sys.argv[1]).glob("*.jpg")):
    b = base64.b64encode(f.read_bytes()).decode(); print(f"PIC {f.name} {len(b)}")
    for i in range(0, len(b), 3000): print("P|" + b[i:i + 3000])
    print("END", flush=True)
