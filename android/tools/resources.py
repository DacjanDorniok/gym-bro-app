"""Generates the Android resources from the web app's icons and fonts. Run from the repo root: python3 android/tools/resources.py"""
import json, os, re
from fontTools import merge, ttLib
from PIL import Image, ImageDraw
R = 'android/app/src/main/res/'; A = 'android/app/src/main/assets/fonts/'
for d in ['drawable', 'drawable-xxhdpi', 'layout', 'xml', 'values', 'values-v31', 'mipmap-xxxhdpi', 'mipmap-anydpi-v26']: os.makedirs(R + d, exist_ok=True)
os.makedirs(A, exist_ok=True)
def put(p, s): open(R + p, 'w').write('<?xml version="1.0" encoding="utf-8"?>\n' + s.strip() + '\n')
NS = 'xmlns:android="http://schemas.android.com/apk/res/android"'

# fonts: latin + latin-ext in one TTF, so Polish and German names work
for out, fam, w in [('chakra_600', 'chakra-petch', 600), ('chakra_700', 'chakra-petch', 700), ('inter_500', 'inter', 500), ('mono_500', 'jetbrains-mono', 500), ('mono_700', 'jetbrains-mono', 700)]:
    parts = []
    for sub in ['latin', 'latin-ext']:
        f = ttLib.TTFont(f'node_modules/@fontsource/{fam}/files/{fam}-{sub}-{w}-normal.woff2'); f.flavor = None
        for t in ['GSUB', 'GPOS', 'GDEF', 'STAT', 'DSIG', 'prep', 'fpgm', 'cvt ', 'gasp', 'hdmx', 'VDMX', 'LTSH']:
            if t in f: del f[t]
        p = f'/tmp/{out}-{sub}.ttf'; f.save(p); parts.append(p)
    m = merge.Merger().merge(parts); m.save(A + out + '.ttf')

# icons
src = open('src/ui/icons.ts').read(); icons = {}
for k, v in re.findall(r'"([\w-]+)": ("(?:[^"\\]|\\.)*")', src): icons[k] = json.loads(v)
def vector(name, icon, color, stroke=1.75, size=24, inset=0):
    paths = ''
    for d in re.findall(r'<path ([^>]*)/>', icons[icon]):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', d)); fill = f'android:fillColor="{color}" ' if a.get('fill') == 'currentColor' else ''
        paths += f'<path android:pathData="{a["d"]}" {fill}android:strokeColor="{color}" android:strokeWidth="{stroke}" android:strokeLineCap="square"/>'
    if inset: paths = f'<group android:translateX="{inset}" android:translateY="{inset}">{paths}</group>'
    v = 24 + 2 * inset
    put(f'drawable/{name}.xml', f'<vector {NS} android:width="{size}dp" android:height="{size}dp" android:viewportWidth="{v}" android:viewportHeight="{v}">{paths}</vector>')
D, L = '#FF040508', '#FFE7F2F6'
for i in ['repeat', 'check', 'plus', 'minus', 'skip', 'arrow-right']: vector('ic_' + i.replace('-', '_') + '_dark', i, D)
for i in ['plus', 'skip', 'arrow-right']: vector('ic_' + i.replace('-', '_') + '_light', i, L)
vector('ic_play_dark', 'play', D); vector('ic_plus_mint', 'plus', '#FF47D5AA'); vector('ic_logo', 'dumbbell', D); vector('ic_stat', 'dumbbell', '#FFFFFFFF', stroke=2.2)

# plain shapes
def shape(n, color, r, stroke=''): put(f'drawable/{n}.xml', f'<shape {NS}><solid android:color="{color}"/>{r}{stroke}</shape>')
c = lambda *v: '<corners ' + ' '.join(f'android:{k}="{x}dp"' for k, x in zip(['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'], v)) + '/>'
shape('bg_card', '#FF131A26', c(20, 20, 20, 20)); shape('bg_card_note', '#FF131A26', c(14, 14, 14, 14)); shape('bg_raised', '#FF1E2B40', c(10, 10, 10, 10)); shape('bg_rest', '#FF1E2B40', c(12, 12, 12, 12))
shape('bg_logo', '#FF47D5AA', c(6, 6, 6, 6)); put('drawable/bg_round.xml', f'<shape {NS} android:shape="oval"><solid android:color="#FF1E2B40"/></shape>'); put('drawable/bg_round_mint.xml', f'<shape {NS} android:shape="oval"><solid android:color="#FF47D5AA"/></shape>')
st = '<stroke android:width="1dp" android:color="#FFE7F2F6"/>'
for n, col in [('weight', '#FF47D5AA'), ('reps', '#FFA6D2E2')]: shape(f'bg_{n}_minus', col, c(10, 0, 0, 10), st); shape(f'bg_{n}_plus', col, c(0, 10, 10, 0), st)

# buttons with cut corners (Neon/Button, size S) as nine-patches at 3x
def button(name, fill, line):
    S, z = 3, 4; h = 40 * S; w = 40 * S; k = z * S
    im = Image.new('RGBA', (w * z, h * z), (0, 0, 0, 0)); 
    def poly(o):
        import math
        W, H, C, r = 40, 40, 10, 7; pts = []
        arc = lambda cx, cy, a0, a1: [(cx + (r - o) * math.cos(math.radians(a0 + (a1 - a0) * i / 24)), cy + (r - o) * math.sin(math.radians(a0 + (a1 - a0) * i / 24))) for i in range(25)]
        d = o * 0.414
        pts += arc(r, r, 180, 270) + [(W - C - d, o), (W - o, C + d)] + arc(W - r, H - r, 0, 90) + [(C + d, H - o), (o, H - C - d)]
        return [(x * k, y * k) for x, y in pts]
    dr = ImageDraw.Draw(im)
    if line: dr.polygon(poly(0), fill=line); dr.polygon(poly(1), fill=(0, 0, 0, 0)); 
    if fill:
        f = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(f).polygon(poly(1 if line else 0), fill=fill); im = Image.alpha_composite(im, f)
    im = im.resize((w, h), Image.LANCZOS); out = Image.new('RGBA', (w + 2, h + 2), (0, 0, 0, 0)); out.paste(im, (1, 1)); B = (0, 0, 0, 255)
    for i in range(1 + 14 * S, 1 + 26 * S): out.putpixel((i, 0), B); out.putpixel((0, i), B)
    for i in range(1, w + 1): out.putpixel((i, h + 1), B)
    for i in range(1, h + 1): out.putpixel((w + 1, i), B)
    out.save(f'{R}drawable-xxhdpi/{name}.9.png')
button('btn_primary', (71, 213, 170, 255), None); button('btn_secondary', (71, 213, 170, 36), (71, 213, 170, 255)); button('btn_outline', None, (78, 106, 162, 255))

# launcher icon
im = Image.open('public/icon-512-maskable.png').convert('RGBA'); im.resize((192, 192), Image.LANCZOS).save(R + 'mipmap-xxxhdpi/ic_launcher.png'); im.resize((432, 432), Image.LANCZOS).save(R + 'mipmap-xxxhdpi/ic_launcher_art.png')
put('mipmap-anydpi-v26/ic_launcher.xml', f'<adaptive-icon {NS}><background android:drawable="@mipmap/ic_launcher_art"/><foreground android:drawable="@android:color/transparent"/><monochrome android:drawable="@drawable/ic_mono"/></adaptive-icon>')
vector('ic_mono', 'dumbbell', '#FFFFFFFF', size=108, inset=16)

theme = lambda extra='': f'<resources><style name="App" parent="@android:style/Theme.Material.NoActionBar"><item name="android:windowBackground">#0A0E15</item><item name="android:colorPrimary">#0A0E15</item><item name="android:colorAccent">#47D5AA</item><item name="android:statusBarColor">#0A0E15</item><item name="android:navigationBarColor">#0A0E15</item>{extra}</style></resources>'
put('values/styles.xml', theme()); put('values-v31/styles.xml', theme('<item name="android:windowSplashScreenBackground">#0A0E15</item>'))
put('values/strings.xml', '<resources><string name="widget_about">Your running training: log sets, change weight and reps, and see your rest time.</string></resources>')
put('xml/training_widget.xml', f'<appwidget-provider {NS} android:minWidth="250dp" android:minHeight="280dp" android:minResizeWidth="180dp" android:minResizeHeight="50dp" android:targetCellWidth="4" android:targetCellHeight="4" android:resizeMode="horizontal|vertical" android:updatePeriodMillis="1800000" android:initialLayout="@layout/live_compact" android:previewLayout="@layout/preview" android:previewImage="@drawable/widget_preview" android:description="@string/widget_about" android:widgetCategory="home_screen|keyguard"/>')

# layouts
def T(tag, id=None, w='wrap_content', h='wrap_content', body='', **k):
    a = f'android:layout_width="{w}" android:layout_height="{h}"'
    if id: a = f'android:id="@+id/{id}" ' + a
    a += ''.join(f' android:{n}="{v}"' for n, v in k.items())
    return f'<{tag} {a}>{body}</{tag}>' if body else f'<{tag} {a}/>'
dp = lambda n: f'{n}dp'
row = lambda body, **k: T('LinearLayout', k.pop('id', None), k.pop('w', 'match_parent'), k.pop('h', 'wrap_content'), body, orientation='horizontal', gravity=k.pop('gravity', 'center_vertical'), **k)
col = lambda body, **k: T('LinearLayout', k.pop('id', None), k.pop('w', 'match_parent'), k.pop('h', 'wrap_content'), body, orientation='vertical', **k)
img = lambda id, **k: T('ImageView', id, k.pop('w', 'wrap_content'), k.pop('h', 'wrap_content'), **k)
gap = lambda w=1, h=1: T('ImageView', None, dp(w), dp(h), importantForAccessibility='no')
chrono = lambda id, size, color, **k: T('Chronometer', id, k.pop('w', 'wrap_content'), k.pop('h', 'wrap_content'), textColor=color, textSize=dp(size), typeface='monospace', includeFontPadding='false', maxLines='1', **k)
VOLT, MUTED = '#FFDFD129', '#FF79A1CA'
def stepper(p, kind, full):
    bw = 90 if full else 38
    b = lambda side: T('ImageView', f'{p}_{side}', dp(bw), 'match_parent', background=f'@drawable/bg_{kind}_{side}', src=f'@drawable/ic_{side}_dark', scaleType='centerInside', padding=dp(8 if full else 9))
    mid = col(img(f'{p}_label') + gap(1, 6 if full else 1) + img(f'{p}_value'), w='0dp', layout_weight='1', gravity='center')
    lp = dict(w='match_parent', h='0dp') if full else dict(w='0dp', h='match_parent')
    return row(b('minus') + mid + b('plus'), layout_weight='1', background='@drawable/bg_raised', padding=dp(12 if full else 4), **lp)
def main_btn(g=8): return row(img('main_icon', w='16dp', h='16dp', importantForAccessibility='no') + gap(g) + img('main_label', importantForAccessibility='no'), id='main', w='0dp', h='40dp', layout_weight='1', gravity='center', background='@drawable/btn_primary')
second = row(img(None, w='16dp', h='16dp', src='@drawable/ic_plus_mint', importantForAccessibility='no') + gap(8) + img('second_label', importantForAccessibility='no'), id='second', w='0dp', h='40dp', layout_weight='1', gravity='center', background='@drawable/btn_secondary', layout_marginEnd='10dp', visibility='gone')
rnd = lambda id, icon, z=40, m=8: T('ImageView', id, dp(z), dp(z), background='@drawable/bg_round', src=f'@drawable/ic_{icon}_light', padding=dp((z - 20) // 2), layout_marginStart=dp(m))
buttons = lambda mt, z=40, m=8, g=8: row(second + main_btn(g) + row(rnd('add', 'plus', z, m) + rnd('skip', 'skip', z, m) + rnd('next', 'arrow_right', z, m), id='icons', w='wrap_content'), layout_marginTop=dp(mt))
less = lambda id: T('ImageView', id, '76dp', '40dp', background='@drawable/btn_outline', scaleType='center')

root = lambda body, pad, **k: f'<LinearLayout {NS} android:id="@+id/root" android:layout_width="match_parent" android:layout_height="{k.get("h", "match_parent")}" android:orientation="{k.get("o", "vertical")}" android:gravity="{k.get("g", "center_vertical")}" android:background="@drawable/bg_card" android:padding="{pad}dp">{body}</LinearLayout>'

full = root(
    row(T('ImageView', None, '26dp', '26dp', background='@drawable/bg_logo', src='@drawable/ic_logo', padding='5dp', importantForAccessibility='no') + gap(8) + T('FrameLayout', None, '0dp', 'wrap_content', img('plan'), layout_weight='1') + chrono('total', 17, MUTED)) +
    row(col(img('name') + gap(1, 2) + img('sub'), w='0dp', layout_weight='1') + img('position'), gravity='bottom', layout_marginTop='12dp') +
    T('FrameLayout', None, 'match_parent', '0dp',
      col(stepper('w', 'weight', True) + gap(1, 10) + stepper('r', 'reps', True), id='steppers', h='match_parent') +
      col(chrono('rest_time', 52, VOLT, textStyle='bold') + gap(1, 4) + img('rest_next') + gap(1, 12) + row(less('rest_less') + gap(10) + less('rest_more'), w='wrap_content'), id='rest', h='match_parent', gravity='center', background='@drawable/bg_rest', visibility='gone'),
      layout_weight='1', layout_marginTop='12dp') +
    buttons(12), 16)
put('layout/live_full.xml', full)
compact = root(
    row(col(img('name') + img('sub'), w='0dp', layout_weight='1') + col(chrono('total', 15, MUTED) + img('position'), w='wrap_content', gravity='end')) +
    T('FrameLayout', None, 'match_parent', 'wrap_content',
      row(stepper('w', 'weight', False) + gap(8) + stepper('r', 'reps', False), id='steppers', h='52dp', layout_marginTop='8dp') +
      row(less('rest_less') + T('FrameLayout', None, '0dp', 'match_parent', chrono('rest_time', 34, VOLT, textStyle='bold', layout_gravity='center'), layout_weight='1') + less('rest_more'), id='rest', h='52dp', layout_marginTop='8dp', visibility='gone')) +
    buttons(8, 36, 6, 6), 12)
put('layout/live_compact.xml', compact)
small = root(col(img('name') + img('sub'), w='0dp', layout_weight='1') + chrono('small_rest', 20, VOLT, textStyle='bold', layout_marginEnd='12dp', visibility='gone') +
    T('FrameLayout', 'main', '36dp', '36dp', img('main_icon', w='18dp', h='18dp', layout_gravity='center', importantForAccessibility='no'), background='@drawable/bg_round_mint'), 0, o='horizontal').replace('android:padding="0dp"', 'android:paddingStart="14dp" android:paddingEnd="8dp" android:paddingTop="4dp" android:paddingBottom="4dp"')
put('layout/live_small.xml', small)
# shown in the widget picker
put('layout/preview.xml', f'<ImageView {NS} android:layout_width="match_parent" android:layout_height="match_parent" android:src="@drawable/widget_preview" android:scaleType="fitCenter"/>')
w1 = os.environ.get('WIDGET_PREVIEW')
if w1: Image.open(w1).convert('RGBA').save(R + 'drawable-xxhdpi/widget_preview.png')
print('ok')
