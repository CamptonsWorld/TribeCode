adb wait-for-device
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell dumpsys package com.android.chrome | grep versionName | head -1
for v in before nor8 r8; do
  echo "=== $v"; ls -la $v.apk; adb logcat -c; adb install -r $v.apk
  adb shell am start -W -n io.github.example.$v/com.google.androidbrowserhelper.trusted.LauncherActivity | grep -E "Status|Activity"; sleep 35
  adb shell dumpsys activity activities | grep -E "topResumedActivity" | head -2; adb logcat -d | grep -E "AndroidRuntime: |TWALauncher|TwaLauncher|TWAProvider" | cut -c1-330 | head -50
  adb exec-out screencap -p > shot.png; convert shot.png -resize 420x -quality 70 shot.jpg; echo "PICTURE android-$v"; base64 < shot.jpg | tr -d '\n' | fold -w 4000; echo; echo "PICTURE END"
  adb shell am force-stop io.github.example.$v; adb shell input keyevent HOME; sleep 2
done
