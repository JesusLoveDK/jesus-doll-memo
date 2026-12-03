# 플랫폼별 점검(사파리 엔진). 리눅스의 WebKitGTK로 아이폰 사파리, 맥 사파리, 아이패드 크기를 흉내 내어
# 앱의 기본 흐름과 어느 매니페스트를 받는지 보고 스크린샷을 남긴다. 진짜 사파리가 아니라 같은 엔진(WebKit)이다.
# 기본 흐름 뒤에 이 엔진에서 따로 볼 것을 더 본다: 완료한 줄이 떠올라 내려가는 움직임, 고치기·지우고 되돌리기, 달력의 모든 날이 눌리는지,
# 테마가 남는지, 그리고 같은 저장소를 쓰는 창 둘이 서로의 내용을 덮어쓰지 않는지(창 두 개).
# WebKitGTK는 터치 화면을 흉내 내지 못한다. 그래서 아이패드는 태블릿 배율(--pad-zoom)을 직접 넣어 엔진이 배율을 바르게 그리는지만 본다.
#
# 쓰는 법(우분투 24.04 기준):
#   sudo apt-get install gir1.2-webkit2-4.1 python3-gi python3-gi-cairo xvfb
#   node tests/serve.cjs 8125 &              # 저장소를 /jesus-doll-memo/ 경로로 내어 준다
#   xvfb-run -a /usr/bin/python3 tests/platforms-webkit.py [결과 폴더] [포트]
# 하나라도 어긋나면 끝 코드가 1이다.
import json, os, sys, tempfile, time
import gi
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, WebKit2

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'jdm-webkit'))
PORT = sys.argv[2] if len(sys.argv) > 2 else '8125'
BASE = f'http://localhost:{PORT}/jesus-doll-memo/'
os.makedirs(OUT, exist_ok=True)
SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15'
SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'
PROFILES = {
    'iphone-safari': {'size': (390, 844), 'ua': SAFARI_IPHONE, 'expect': {'manifest': 'manifest.webmanifest'}},
    'mac-safari': {'size': (440, 752), 'ua': SAFARI_MAC, 'expect': {'manifest': 'manifest.mac.webmanifest'}},
    'ipad-size-zoom': {'size': (820, 1180), 'ua': SAFARI_MAC, 'zoom': '1.4', 'expect': {'pad': '560x969'}},
    'iphone-se-safari': {'size': (375, 667), 'ua': SAFARI_IPHONE, 'expect': {'manifest': 'manifest.webmanifest'}},
    'iphone-landscape': {'size': (734, 343), 'ua': SAFARI_IPHONE, 'expect': {'manifest': 'manifest.webmanifest'}},
}

def pump(sec):
    end = time.time() + sec
    while time.time() < end: Gtk.main_iteration_do(False); time.sleep(0.005)

def call(wv, body):
    box = {}
    def done(view, result, _):
        try: box['v'] = json.loads(view.call_async_javascript_function_finish(result).to_json(0) or 'null')
        except Exception as e: box['e'] = str(e)
    wv.call_async_javascript_function(body, -1, None, None, None, None, done, None)
    end = time.time() + 20
    while not box and time.time() < end: Gtk.main_iteration_do(False); time.sleep(0.005)
    if 'e' in box: raise RuntimeError(box['e'])
    return box.get('v')

def load(wv, start):
    state = {'done': False}
    h = wv.connect('load-changed', lambda v, ev: state.update(done=state['done'] or ev == WebKit2.LoadEvent.FINISHED))
    start(); end = time.time() + 20
    while not state['done'] and time.time() < end: Gtk.main_iteration_do(False); time.sleep(0.005)
    wv.disconnect(h)
    for _ in range(200):  # 준비가 끝날 때까지(desk의 data-boot가 지워질 때까지)
        if call(wv, "return !document.getElementById('desk').hasAttribute('data-boot');"): return True
        pump(0.05)
    return False

def snap(wv, path):
    box = {}
    wv.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, lambda v, r, _: box.update(s=v.get_snapshot_finish(r)), None)
    while not box: Gtk.main_iteration_do(False); time.sleep(0.005)
    box['s'].write_to_png(path)

report, bad = {}, 0
for name, p in PROFILES.items():
    d = tempfile.mkdtemp(prefix='jdm-wk-' + name + '-')
    mgr = WebKit2.WebsiteDataManager(base_data_directory=d + '/data', base_cache_directory=d + '/cache')
    # 바깥 주소(웹 글꼴)는 닿지 않는 프록시로 보내 바로 실패하게 한다. 인터넷이 막힌 곳에서 오래 기다리지 않게 하려는 것이다
    mgr.set_network_proxy_settings(WebKit2.NetworkProxyMode.CUSTOM, WebKit2.NetworkProxySettings.new('http://127.0.0.1:9', ['localhost', '127.0.0.1']))
    wctx = WebKit2.WebContext.new_with_website_data_manager(mgr)
    wv = WebKit2.WebView.new_with_context(wctx)
    wv.get_settings().set_user_agent(p['ua'])
    win = Gtk.OffscreenWindow(); win.set_default_size(*p['size']); win.add(wv); win.show_all()
    r = {'engine': 'WebKitGTK %d.%d.%d' % (WebKit2.get_major_version(), WebKit2.get_minor_version(), WebKit2.get_micro_version()), 'checks': {}, 'problems': []}
    c = r['checks']
    def want(k, got, exp):
        c[k] = got
        if exp is not None and got != exp: r['problems'].append(f'{k}: {got!r} (맞는 값 {exp!r})')
    try:
        want('booted', load(wv, lambda: wv.load_uri(BASE)), True)
        if p.get('zoom'):
            call(wv, f"document.documentElement.style.setProperty('--pad-zoom', '{p['zoom']}'); return 1;"); pump(0.3)
        env = call(wv, """const a = document.getElementById('app').getBoundingClientRect();
          return { manifest: document.querySelector('link[rel=manifest]').getAttribute('href'),
                   pad: Math.round(a.width) + 'x' + Math.round(a.height), overflowX: document.documentElement.scrollWidth > innerWidth };""")
        want('manifest', env['manifest'], p['expect'].get('manifest')); want('pad', env['pad'], p['expect'].get('pad')); want('overflowX', env['overflowX'], False)
        flow = call(wv, """const inp = document.getElementById('todo-input');
          inp.value = '사파리 엔진 점검'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          inp.value = '두 번째 할 일'; document.querySelector('[data-act=add]').click();
          document.querySelector('#todo-list .row [data-act=toggle]').click();
          return [document.querySelectorAll('#todo-list .row').length, document.getElementById('todo-count').textContent];""")
        want('flow', flow, [2, '완료 1 / 2'])
        pump(0.6); snap(wv, f'{OUT}/{name}-todo.png')
        load(wv, wv.reload); pump(0.4)
        # 완료한 첫 번째 할 일은 아래 묶음으로 내려가 있다(FEATURES.doneLast)
        want('afterReload', call(wv, "return [...document.querySelectorAll('#todo-list .row')].map((li) => li.classList.contains('done'));"), [False, True])
        want('swControlling', call(wv, "return !!(navigator.serviceWorker && navigator.serviceWorker.controller);"), True)
        call(wv, "document.getElementById('tab-memo').click(); const m = document.getElementById('memo-text'); m.value = '메모 저장 확인'; m.dispatchEvent(new Event('input', { bubbles: true })); return 1;")
        pump(0.8); load(wv, wv.reload); pump(0.3)
        want('memoAfterReload', call(wv, "return document.getElementById('memo-text').value;"), '메모 저장 확인')
        # 이 엔진에서 더 보는 것. 기다리는 시간은 js/config.js의 TIMING.doneSink와 css/tokens.css의 --sink-move보다 넉넉히 잡았다
        more = call(wv, """const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const rows = () => [...document.querySelectorAll('#todo-list .row')].map((r) => r.querySelector('.txt').textContent + (r.classList.contains('done') ? '✓' : '')).join(' | ');
          const out = {}; document.getElementById('tab-todo').click(); await wait(100);
          const inp = document.getElementById('todo-input');
          inp.value = '세 번째 할 일'; document.querySelector('[data-act=add]').click(); await wait(100);
          // 완료: 떠올라 내려간다
          [...document.querySelectorAll('#todo-list .row')].find((r) => r.textContent.includes('세 번째')).querySelector('[data-act=toggle]').click();
          let lifted = false; for (let i = 0; i < 40 && !lifted; i++) { await wait(25); lifted = !!document.querySelector('#todo-list .row.sinking'); }
          out.lifted = lifted; await wait(2600);  // 내려가는 시간과 옅은 색이 가시는 시간에, 끝났다는 신호가 늦을 때의 여유(TIMING.sinkGuard)까지
          out.settled = !document.querySelector('#todo-list .sinking, #todo-list .moving, #todo-list .landed'); out.afterSink = rows();
          // 고치기, 지우고 되돌리기
          const row = () => [...document.querySelectorAll('#todo-list .row')].find((r) => r.textContent.includes('두 번째'));
          row().querySelector('[data-act=edit]').click(); await wait(100);
          const ed = document.querySelector('.txt-edit'); ed.value = '두 번째 할 일 고침'; ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(150);
          out.edited = rows();
          [...document.querySelectorAll('#todo-list .row')].find((r) => r.textContent.includes('고침')).querySelector('[data-act=del]').click(); await wait(150);
          out.deleted = rows(); document.getElementById('toast-act').click(); await wait(200); out.restored = rows();
          // 달력: 가려지는 날이 없다
          document.getElementById('tab-cal').click(); await wait(200);
          const top = (e) => { e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!h && (h === e || e.contains(h)); };
          const cells = [...document.querySelectorAll('#cal-grid button.cell')]; out.calHidden = cells.filter((c) => !top(c)).length; out.calCells = cells.length >= 28;
          out.sumColor = getComputedStyle(document.getElementById('sum-info')).color;
          const d = document.scrollingElement; out.overflow = d.scrollWidth > innerWidth || d.scrollHeight > innerHeight;
          window.__jdm.fn.setTheme('snow'); document.getElementById('tab-todo').click(); await wait(500);
          return out;""")
        want('sinkLifted', more['lifted'], True); want('sinkSettled', more['settled'], True)
        want('afterSink', more['afterSink'], '두 번째 할 일 | 사파리 엔진 점검✓ | 세 번째 할 일✓')
        want('edited', more['edited'], '두 번째 할 일 고침 | 사파리 엔진 점검✓ | 세 번째 할 일✓')
        want('deleted', more['deleted'], '사파리 엔진 점검✓ | 세 번째 할 일✓'); want('restored', more['restored'], more['edited'])
        want('calCells', more['calCells'], True); want('calHidden', more['calHidden'], 0); want('overflow', more['overflow'], False); want('sumColor', more['sumColor'], None)
        snap(wv, f'{OUT}/{name}-after.png')
        # 창 두 개: 같은 저장소를 쓰는 둘째 창을 열어, 서로 적은 것이 서로에게 보이고 저장소에 함께 남는지 본다
        wv2 = WebKit2.WebView.new_with_context(wctx); wv2.get_settings().set_user_agent(p['ua'])
        win2 = Gtk.OffscreenWindow(); win2.set_default_size(*p['size']); win2.add(wv2); win2.show_all()
        want('secondBooted', load(wv2, lambda: wv2.load_uri(BASE)), True)
        want('secondTheme', call(wv2, "return document.getElementById('desk').dataset.theme;"), 'snow')
        add = "const inp = document.getElementById('todo-input'); inp.value = %s; document.querySelector('[data-act=add]').click(); return 1;"
        texts = "return [...document.querySelectorAll('#todo-list .row .txt')].map((x) => x.textContent).sort().join(' | ');"
        call(wv, add % "'첫 창에서 적은 일'"); pump(1.2)
        want('seenInSecond', '첫 창에서 적은 일' in call(wv2, texts), True)
        call(wv2, add % "'둘째 창에서 적은 일'"); pump(1.2)
        both = call(wv, texts)
        want('seenInFirst', '첫 창에서 적은 일' in both and '둘째 창에서 적은 일' in both, True)
        stored = call(wv2, "const k = Object.keys(localStorage).find((x) => x.startsWith('jdm:data')), d = JSON.parse(localStorage.getItem(k)).days; return Object.values(d).flatMap((x) => x.items.map((i) => i.text)).sort().join(' | ');")
        want('storedBoth', '첫 창에서 적은 일' in stored and '둘째 창에서 적은 일' in stored and '두 번째 할 일 고침' in stored, True)
        win2.destroy()
    except Exception as e:
        r['problems'].append('멈춤: ' + str(e))
    report[name] = r; bad += len(r['problems'])
    print(('어긋남' if r['problems'] else '통과') + f"  {name}  {c.get('manifest')} 메모지 {c.get('pad')}" + ''.join('\n    - ' + x for x in r['problems']), flush=True)
    win.destroy()

json.dump(report, open(f'{OUT}/report-webkit.json', 'w'), ensure_ascii=False, indent=1)
print(f'결과: {OUT}/report-webkit.json')
sys.exit(1 if bad else 0)
