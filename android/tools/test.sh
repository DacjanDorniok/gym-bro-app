#!/bin/bash
# Emulator test of the test build. Leaves screenshots and a log in $OUT.
OUT=${OUT:-/tmp/out}; mkdir -p $OUT; P=com.dacjandorniok.gymbro.test; D=$(dirname $0)
log() { echo "$(date +%T) $@" | tee -a $OUT/test.log; }
shot() { timeout 15 adb exec-out screencap -p > $OUT/$1.png; }
js() { timeout 15 node $D/cdp.mjs "$1" 2>&1 | tee -a $OUT/test.log; }
state() { adb shell run-as $P cat shared_prefs/training.xml > $OUT/$1.xml 2>&1; }
connect() { for i in $(seq 1 20); do S=$(adb shell cat /proc/net/unix | grep -o 'webview_devtools_remote_[0-9]*' | tail -1 | tr -d '\r'); [ -n "$S" ] && adb forward tcp:9222 localabstract:$S > /dev/null && curl -s -m 5 localhost:9222/json | grep -q webSocket && return; sleep 1; done; log "no webview"; }
tapdesc() { # tap the element with this content description
  for i in 1 2 3 4; do timeout 14 adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull -q /sdcard/ui.xml $OUT/ui.xml > /dev/null 2>&1
    XY=$(python3 - "$1" "$OUT/ui.xml" <<'PY'
import re,sys
try: s=open(sys.argv[2],encoding='utf8').read()
except Exception: sys.exit()
for n in re.findall(r'<node [^>]*>',s):
    if f'content-desc="{sys.argv[1]}"' in n or f'text="{sys.argv[1]}"' in n:
        a=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',n)[1]))); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
PY
); [ -n "$XY" ] && { adb shell input tap $XY; log "tap '$1' at $XY"; return 0; }; sleep 1; done; log "NOT FOUND '$1'"; return 1; }

adb reverse tcp:4173 tcp:4173
adb install -r "$1" | tee -a $OUT/test.log
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
timeout 40 adb shell am start -W -n $P/com.dacjandorniok.gymbro.MainActivity | tee -a $OUT/test.log; sleep 8; connect
js "localStorage.setItem('gb-local-accounts', JSON.stringify([{id:'local-t',email:'t@example.com',name:'Test',salt:'x',hash:'x'}])); localStorage.setItem('gb-local-session','local-t'); location.reload(); 'account'"; sleep 6; connect
js "$(cat $D/seed.js)"; sleep 6; connect
js "JSON.stringify({bridge:!!window.GymBroNative, sat:document.documentElement.style.cssText, nav:!!document.querySelector('.nav'), h:innerHeight})"; shot 01_home; state 01_idle
log "--- widget"
js "window.GymBroNative.postMessage(JSON.stringify({type:'addWidget'})); 'pin'"; sleep 4; shot 02_pin; tapdesc "Add to home screen" || tapdesc "ADD TO HOME SCREEN" || tapdesc "Add automatically"; sleep 3
adb shell input keyevent HOME; sleep 3; shot 03_widget_idle
log "--- start from the widget"; tapdesc "Start training"; sleep 5; shot 04_live; state 04_live; js "document.querySelector('.screen.live')?.innerText.replace(/\n/g,' ')"
adb shell input keyevent HOME; sleep 2; shot 05_widget_live
tapdesc "More weight"; sleep 1; shot 06_widget_changed; state 06
tapdesc "Log 132.5 kg × 5"; sleep 2; shot 07_widget_rest; state 07
log "--- lock screen"; adb shell input keyevent SLEEP; sleep 2; adb shell input keyevent WAKEUP; sleep 3; shot 08_lock; adb shell dumpsys notification --noredact > $OUT/notif1.txt
sleep 16; shot 09_lock_rest_over; state 09; adb shell dumpsys notification --noredact > $OUT/notif2.txt
adb shell input swipe 540 1500 540 1900 300; sleep 2; shot 10_lock_expand
tapdesc "Complete set" || tapdesc "Same as last" || tapdesc "Log 132.5 kg × 5"; sleep 2; shot 11_lock_done; state 11
adb shell input keyevent 82; sleep 1; adb shell input swipe 540 1800 540 400 200; sleep 2; adb shell cmd statusbar expand-notifications; sleep 2; shot 12_shade; adb shell cmd statusbar collapse; sleep 1
log "--- back in the app"; adb shell am start -n $P/com.dacjandorniok.gymbro.MainActivity > /dev/null; sleep 4; connect; shot 13_app; js "document.querySelector('.screen.live')?.innerText.replace(/\n/g,' ')"
adb shell input keyevent BACK; sleep 2; js "'after back: '+(document.querySelector('.screen.live')?'live':'tabs')"; shot 14_back
adb shell input keyevent HOME; sleep 2; shot 15_widget_pullup; tapdesc "Skip rest"; sleep 1; for i in 1 2 3; do tapdesc "Same as last"; sleep 1; tapdesc "Skip rest"; sleep 1; done; shot 16_widget_done; state 16
tapdesc "Finish"; sleep 4; connect; shot 17_finish; js "document.querySelector('.dialog')?.innerText.replace(/\n/g,' ')"; js "[...document.querySelectorAll('.dialog .btn')][0]?.click(); 'finish'"; sleep 3; shot 18_summary; js "document.querySelector('.screen:last-of-type')?.innerText.replace(/\n/g,' ').slice(0,300)"; state 18
adb shell input keyevent HOME; sleep 2; shot 19_widget_after
adb logcat -d > $OUT/logcat_full.txt; grep -E "AndroidRuntime|gymbro|RemoteViews|AppWidget" $OUT/logcat_full.txt | tail -200 > $OUT/logcat.txt; rm $OUT/logcat_full.txt
grep -c "FATAL EXCEPTION" $OUT/logcat.txt | xargs echo crashes: | tee -a $OUT/test.log
exit 0
