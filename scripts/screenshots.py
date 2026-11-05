"""Screenshot main screens at phone/tablet/desktop widths; report console errors and horizontal overflow.
Usage: npx ng build --configuration development && python3 scripts/screenshots.py"""
import http.server, threading, functools, json, os, sys
from playwright.sync_api import sync_playwright

ROOT = 'dist/otm/browser'
OUT = 'shots'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def do_GET(s):
        p = s.translate_path(s.path.split('?')[0])
        if not os.path.exists(p) or os.path.isdir(p): s.path = '/index.html'
        return super().do_GET()
    def log_message(s,*a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 4300), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()

USER = {"id":"usr-test-01","name":"Test Account","email":"test@victoria.gov.ph","role":"admin","status":"active","designation":"Test User","createdAt":"Nov 4, 2026","dashboards":["scholarship","travel_order","scheduling"]}
WIDTHS = {'phone':390,'tablet':820,'desktop':1366}
SCREENS = ['login','portal','dashboard-staff','dashboard-staff?section=application','dashboard-staff?section=exam','dashboard-staff?section=scholars','dashboard-staff?section=payout','travel-order','scheduling']
issues = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for wn, w in WIDTHS.items():
        ctx = b.new_context(viewport={'width':w,'height':900}, reduced_motion='reduce')
        ctx.add_init_script(f"localStorage.setItem('victoria_meap_user', {json.dumps(json.dumps(USER))}); localStorage.setItem('victoria_meap_token','t'); sessionStorage.setItem('otm-intro','1');")
        pg = ctx.new_page()
        errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
        for s in SCREENS:
            errs.clear()
            pg.goto(f'http://127.0.0.1:4300/{s}'); pg.wait_for_timeout(2500)
            name = s.replace('?section=','-').replace('/','_')
            pg.screenshot(path=f'{OUT}/{wn}_{name}.png', full_page=False)
            ov = pg.evaluate("""() => { const w=document.documentElement.clientWidth; const bad=[];
              document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width>0 && r.right>w+2 && getComputedStyle(e).position!=='fixed'){ let p=e.parentElement,clipped=false; while(p&&p!==document.body){const o=getComputedStyle(p).overflowX; if(o==='auto'||o==='scroll'||o==='hidden'){clipped=true;break} p=p.parentElement} if(!clipped) bad.push(e.tagName.toLowerCase()+'.'+(e.className||'').toString().split(' ')[0]+' right='+Math.round(r.right))}});
              return {sw:document.documentElement.scrollWidth,w,bad:bad.slice(0,5)} }""")
            if ov['sw']>ov['w']+1 or ov['bad']: issues.append(f"[{wn}] {s}: scrollWidth {ov['sw']} > {ov['w']}  {ov['bad']}")
            for e in errs: issues.append(f"[{wn}] {s}: console error: {e[:200]}")
        ctx.close()
    b.close()
print('\n'.join(issues) if issues else 'No console errors or overflow found.')
