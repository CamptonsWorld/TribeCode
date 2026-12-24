# open-android.sh <package> <name of the picture>
adb wait-for-device
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb install -r app.apk; adb logcat -c
adb shell am start -W -n "$1/com.google.androidbrowserhelper.trusted.LauncherActivity"; sleep 45
adb shell dumpsys activity activities | grep topResumedActivity | head -1
adb exec-out screencap -p > shot.png; convert shot.png -resize 420x -quality 70 shot.jpg
echo "PICTURE $2"; base64 < shot.jpg | tr -d '\n' | fold -w 4000; echo; echo "PICTURE END"
if adb logcat -d | grep -A 60 "FATAL EXCEPTION" | grep AndroidRuntime | grep . ; then echo "::error::The app closed itself."; exit 1; fi
