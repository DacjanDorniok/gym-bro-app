adb install -r GymBro-Android.apk > install-$1.txt 2>&1
timeout 60 adb shell am start -W -n com.dacjandorniok.gymbro/.MainActivity >> install-$1.txt 2>&1
sleep 25; timeout 20 adb exec-out screencap -p > open-$1.png
adb shell svc wifi disable; adb shell svc data disable; sleep 3; adb shell am force-stop com.dacjandorniok.gymbro; timeout 60 adb shell am start -W -n com.dacjandorniok.gymbro/.MainActivity >> install-$1.txt 2>&1; sleep 12; timeout 20 adb exec-out screencap -p > offline-$1.png
adb logcat -d | grep -E "FATAL|AndroidRuntime" | tail -20 > crash-$1.txt; exit 0
