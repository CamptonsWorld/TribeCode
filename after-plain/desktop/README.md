# Computer app

GitHub builds this for you (Actions > Computer app). The installers are under Releases.

It is a small window that opens https://tribecode.org/app/, so it needs a connection, and it shows the newest version of your page every time.

## Opening it the first time

These builds are not signed, so the computer asks before it runs them. That is expected.

- **Windows**: "Windows protected your PC" appears. Choose More info, then Run anyway.
- **Mac** (Apple chip): open it once, close the warning, then go to System Settings > Privacy & Security and choose Open Anyway.
- **Linux**: the .AppImage needs "Allow running as a program" in its Properties; the .deb installs as usual.

To remove the warnings you need your own Windows certificate and Apple developer account. TribeCode never holds those.
