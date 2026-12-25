A=$1; D=diag-$A.txt; P=com.dacjandorniok.gymbro
adb install -r GymBro-Android.apk > install-$A.txt 2>&1; tail -1 install-$A.txt > $D
for h in 8.8.8.8 github.com dacjandorniok.github.io; do echo "ping $h: $(timeout 12 adb shell ping -c1 -W5 $h 2>&1 | tail -2 | head -1)" >> $D; done
adb shell dumpsys webviewupdate | grep -i "current webview" >> $D; adb shell date >> $D; adb logcat -c
timeout 60 adb shell am start -W -n $P/.MainActivity > /dev/null 2>&1; sleep 30; timeout 20 adb exec-out screencap -p > open-$A.png
adb shell svc wifi disable; adb shell svc data disable; sleep 4; adb shell am force-stop $P; timeout 60 adb shell am start -W -n $P/.MainActivity > /dev/null 2>&1; sleep 15; timeout 20 adb exec-out screencap -p > offline-$A.png
adb shell svc wifi enable; adb shell svc data enable; sleep 25; timeout 20 adb exec-out screencap -p > again-$A.png
adb logcat -d | grep -E "GymBro|FATAL|chromium|gymbro" | tail -25 >> $D; exit 0
