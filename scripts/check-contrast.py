"""WCAG contrast check on real rendered text. Run after a build: python3 scripts/check-contrast.py"""
import http.server, threading, json, os
from playwright.sync_api import sync_playwright
ROOT='dist/otm/browser'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def do_GET(s):
        p=s.translate_path(s.path.split('?')[0])
        if not os.path.exists(p) or os.path.isdir(p): s.path='/index.html'
        return super().do_GET()
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',4301),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
USER={"id":"u","name":"Test Account","email":"test@victoria.gov.ph","role":"admin","status":"active","designation":"Test User","createdAt":"x","dashboards":["scholarship","travel_order","scheduling"]}
JS="""() => {
 const parse=c=>{const m=c.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const p=m[1].split(/[ ,\\/]+/).map(Number);return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}};
 const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
 const blend=(f,b)=>({r:f.r*f.a+b.r*(1-f.a),g:f.g*f.a+b.g*(1-f.a),b:f.b*f.a+b.b*(1-f.a),a:1});
 const bg=el=>{let layers=[];for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c&&c.a>0){layers.push(c);if(c.a>=1)break}}
   let base={r:255,g:255,b:255,a:1};for(let i=layers.length-1;i>=0;i--)base=blend(layers[i],base);return base};
 const out={};
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){const n=w.currentNode;if(!n.nodeValue.trim())continue;const el=n.parentElement;const cs=getComputedStyle(el);
  if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity===0)continue;const r=el.getBoundingClientRect();if(r.width<2||r.height<2)continue;
  const fg=parse(cs.color);if(!fg)continue;const b=bg(el);const f=blend(fg,b);
  const L1=lum(f),L2=lum(b);const ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
  const size=parseFloat(cs.fontSize),bold=+cs.fontWeight>=700;const large=size>=24||(size>=18.66&&bold);const need=large?3:4.5;
  if(ratio<need){const k=el.tagName.toLowerCase()+'.'+(el.className&&el.className.baseVal===undefined?String(el.className).split(' ')[0]:'')+'|'+cs.color+'|'+getComputedStyle(el).backgroundColor;
   out[k]=out[k]||{n:0,ratio:+ratio.toFixed(2),need,text:n.nodeValue.trim().slice(0,30),size}; out[k].n++}}
 return out}"""
SCREENS=['login','portal','dashboard-staff','dashboard-staff?section=application','dashboard-staff?section=exam','dashboard-staff?section=scholars','dashboard-staff?section=payout','travel-order','scheduling']
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':1366,'height':900},reduced_motion='reduce')
    ctx.add_init_script(f"localStorage.setItem('victoria_meap_user',{json.dumps(json.dumps(USER))});localStorage.setItem('victoria_meap_token','t');")
    pg=ctx.new_page(); seen={}
    for s in SCREENS:
        pg.goto(f'http://127.0.0.1:4301/{s}'); pg.wait_for_timeout(2000)
        for k,v in pg.evaluate(JS).items():
            if k not in seen: seen[k]=dict(v,screen=s)
    for k,v in sorted(seen.items(), key=lambda kv: kv[1]['ratio']): print(f"{v['ratio']:>5} (need {v['need']}) {k}  “{v['text']}” {v['size']}px  [{v['screen']}] x{v['n']}")
    print('\n%d distinct low-contrast combos'%len(seen)); b.close()
