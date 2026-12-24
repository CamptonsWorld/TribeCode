P=$1; D=$2; adb wait-for-device
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb install -r app.apk; adb shell pm list packages | grep -iE "chrome|webview"
adb shell am start -W -n $P/com.google.androidbrowserhelper.trusted.LauncherActivity; sleep 45
adb shell dumpsys activity activities | grep -E "ResumedActivity" | head -3; adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: " | head -8
adb exec-out screencap -p > shot.png; convert shot.png -resize 420x -quality 70 shot.jpg
echo "PICTURE android-$D"; base64 < shot.jpg | tr -d '\n' | fold -w 4000; echo; echo "PICTURE END"
