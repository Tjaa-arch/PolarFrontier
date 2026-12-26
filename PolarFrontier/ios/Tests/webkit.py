"""Check game, touch offsets and the bundled JS bridge in Playwright WebKit.
The native message handler is represented by a Python binding to the C++ ABI.
Requires a private network interface as well as the interop.py prerequisites.
"""
from contextlib import ExitStack
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
import tempfile
from threading import Thread

from playwright.sync_api import sync_playwright
from interop import ROOT, IOSDevice, build


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def tap(page, button):
    page.wait_for_function("k=>hits.some(b=>b.id===k)", arg=button)
    xy = page.evaluate("""k=>{
        const r=canvas.getBoundingClientRect(),b=hits.find(x=>x.id===k);
        return [r.left+(b.x+b.w/2)*scale,r.top+(b.y+b.h/2)*scale];
    }""",button)
    page.touchscreen.tap(*xy)


def dispatch(device, m):
    op = m['command']
    if op == 'poll':
        return json.dumps(device.call('poll'),ensure_ascii=False)
    if op == 'send':
        device.send(m['to'],m['data'])
    elif op == 'join':
        device.call('join '+m['ip'])
    else:
        device.call(op)
    return True


def main():
    with ExitStack() as resources:
        temp=resources.enter_context(tempfile.TemporaryDirectory())
        api=build(Path(temp))
        http=resources.enter_context(ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=ROOT/'web')))
        Thread(target=http.serve_forever,daemon=True).start()
        resources.callback(http.shutdown)
        pw=resources.enter_context(sync_playwright())
        browser=pw.webkit.launch(executable_path=pw.webkit.executable_path,headless=True)
        resources.callback(browser.close)
        errors=[]
        pages=[]
        init="""window.webkit={messageHandlers:{polar:{postMessage:m=>window.testNative(m)}}};
        """+(ROOT/'ios/App/Bridge.js').read_text()
        for width,height in [(844,390),(1024,768)]:
            device=IOSDevice(api)
            resources.callback(device.finish)
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
            resources.callback(page.close)
            page.on('pageerror', lambda e:errors.append(str(e)))
            page.expose_function('testNative',lambda m,d=device:dispatch(d,m))
            page.add_init_script(init)
            page.goto(f'http://127.0.0.1:{http.server_port}/index.html')
            page.wait_for_function('window.gameBack&&ready&&!!bridge')
            pages.append(page)
        host,guest=pages
        host.add_style_tag(content='#stage{left:47px;top:4px;width:calc(100% - 94px);height:calc(100% - 25px)}')
        host.wait_for_function('Math.abs(sw*scale-750)<1')
        tap(host,'act-tank')
        assert host.evaluate("view()[0].queue[0]==='tank'")
        host.set_viewport_size({'width':390,'height':844})
        host.wait_for_function("getComputedStyle(document.querySelector('#rotate')).display==='flex'&&modal==='pause'")
        host.set_viewport_size({'width':844,'height':390})
        host.wait_for_function("getComputedStyle(document.querySelector('#rotate')).display==='none'&&Math.abs(sw*scale-750)<1")
        tap(host,'resume')
        print('OK WebKit touch coordinates, portrait pause, landscape resume')
        for i,page in enumerate(pages):
            tap(page,'lan')
            tap(page,'lanRace'+str(i))
        tap(host,'host')
        host.wait_for_function('!!lan.ip')
        tap(guest,'join')
        for key in host.evaluate('lan.ip'):
            tap(guest,'key'+key)
        tap(guest,'connect')
        host.wait_for_function('lan.slots.length===2&&lan.ready()')
        tap(host,'startLan')
        for p in pages:
            p.wait_for_function("lan.playing&&game.s.races.join()==='0,1'")
        tap(guest,'act-tank')
        for p in pages:
            p.wait_for_function("game.side(1).some(b=>b.kind==='factory'&&b.queue[0]==='tank')")
        print('OK WebKit Bridge.js → C++ TCP → WebKit, guest production and snapshot')
        for k in ('pause','leave','confirmLeave'):
            tap(guest,k)
        host.wait_for_function("modal==='win'")
        tap(host,'returnSolo')
        assert host.evaluate("!lan.playing&&view()[0].queue[0]==='tank'")
        assert not errors,errors
        print('OK room closed and independent solo state restored')


if __name__=='__main__':
    main()
