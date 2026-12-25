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
log "--- start from the widget"; tapdesc "Start training"; sleep 6; shot 04_live; state 04_live; js "document.querySelector('.screen.live')?.innerText.replace(/\n/g,' ')"

# From here a clock is ticking on screen, which uiautomator cannot handle: tap fixed places (Pixel 6, 1080x2400).
tap() { adb shell input tap $1 $2; log "tap $3"; }
MAIN="350 1342"; WPLUS="831 687"
val() { adb shell run-as $P cat shared_prefs/training.xml | python3 -c "
import sys,re,html,json
x=html.unescape(sys.stdin.read()); m=re.search(r'name=\"session\">(.*?)</string>',x,re.S)
s=json.loads(m[1]) if m else None
print('native:', None if not s else dict(cur=s['current'],sets=[[('x' if q['done'] else '-')+str(q['w'])+'x'+str(q['r']) for q in e['sets']] for e in s['entries']],rest=s.get('restUntil')), re.findall(r'name=\"(rev|acked)\" value=\"(\d+)\"',x))" | tee -a $OUT/test.log; }
adb shell input keyevent HOME; sleep 2; shot 05_widget_live
tap $WPLUS "more weight"; sleep 2; shot 06_widget_changed; val
tap $MAIN "log set"; sleep 2; shot 07_widget_rest; val
log "--- lock screen"; adb shell locksettings set-disabled false; adb shell input keyevent SLEEP; sleep 2; adb shell input keyevent WAKEUP; sleep 3; shot 08_lock; timeout 15 adb shell dumpsys window | grep -m2 -E "mDreamingLockscreen|isKeyguardShowing|showing=" | tee -a $OUT/test.log
sleep 18; shot 09_lock_rest_over; val; timeout 15 adb shell dumpsys notification --noredact > $OUT/notif2.txt; grep -E "channel=(live|rest_over)|android.title=" $OUT/notif2.txt | head -8 >> $OUT/test.log
sleep 4; adb shell input swipe 540 1150 540 1500 250; sleep 2; shot 10_lock_expand
log "--- unlock, app closed by the system"; adb shell input keyevent 82; sleep 1; adb shell input swipe 540 1900 540 400 200; sleep 2; adb shell input keyevent HOME; sleep 2; adb shell am kill $P; sleep 1; log "pid after kill: '$(adb shell pidof $P)'"; shot 11_home
tap $MAIN "same as last (set 2)"; sleep 3; shot 12_rest2; val
adb shell cmd statusbar expand-notifications; sleep 3; shot 13_shade_rest; adb shell cmd statusbar collapse; sleep 2
tap $MAIN "skip rest"; sleep 2; shot 14_pullup; val
adb shell cmd statusbar expand-notifications; sleep 3; shot 15_shade; adb shell cmd statusbar collapse; sleep 2
log "--- back in the app"; adb shell am start -n $P/com.dacjandorniok.gymbro.MainActivity > /dev/null; sleep 8; connect; shot 16_app; js "document.querySelector('.screen')?.innerText.replace(/\n/g,' ').slice(0,200)"; val
js "[...document.querySelectorAll('.btn')].find(b=>/resume/i.test(b.textContent)).click(); 'resume'"; sleep 2; js "document.querySelector('.screen.live')?.innerText.replace(/\n/g,' ')"
js "[...document.querySelectorAll('.btn')].find(b=>/complete set/i.test(b.textContent)).click(); 'complete in app'"; sleep 2; val; adb shell input keyevent BACK; sleep 2; js "'after back: '+(document.querySelector('.screen.live')?'live':'tabs')"; adb shell input keyevent HOME; sleep 2; shot 17_after_app
tap $MAIN "skip rest"; sleep 2; tap $MAIN "same as last"; sleep 2; val; tap $MAIN "skip rest"; sleep 2; shot 18_row; tap $MAIN "same as last"; sleep 2; shot 19_done; val
tap "800 1342" "" "finish"; sleep 5; connect; shot 20_finish; js "document.querySelector('.dialog')?.innerText.replace(/\n/g,' ')"; js "[...document.querySelectorAll('.dialog .btn')][0]?.click(); 'finish'"; sleep 3; shot 21_summary; js "document.querySelector('.app').innerText.replace(/\n/g,' ').slice(0,900)"; val
adb shell input keyevent HOME; sleep 2; shot 22_widget_after
adb logcat -d > $OUT/logcat_full.txt; grep -E "AndroidRuntime|gymbro|RemoteViews" $OUT/logcat_full.txt | tail -200 > $OUT/logcat.txt; rm $OUT/logcat_full.txt
log "crashes: $(grep -c 'FATAL EXCEPTION' $OUT/logcat.txt)"
exit 0
