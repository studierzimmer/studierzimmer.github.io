const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/AdminPortal-CU-AW5th.js","assets/react-core-Dk0zBmTC.js","assets/QuietLoadingIndicator-BQnzvKrv.js","assets/QuietLoadingIndicator-DoM_G-_2.css","assets/index-DVZ-I5dW.js","assets/supabase-BimAfFLu.js","assets/motion-DkMZEdIu.js","assets/index-CnJtiW7n.css","assets/AdminThreeDModelManager-DOq9tIU_.js","assets/threeDModelRepository-BiC1gbdb.js","assets/AdminThreeDModelManager-BfX6C3rC.css","assets/characterRepository-Dff9z7yB.js","assets/WatchStudio-D4w_qSXd.js","assets/react-three-COvyFNem.js","assets/three-wDK9OnA6.js","assets/postprocessing-kWA2usdP.js","assets/SectionNavigation-Ctvv30qk.js","assets/SectionNavigation-B5M0Pz2o.css"])))=>i.map(i=>d[i]);
var Hr=Object.defineProperty;var Ur=(o,n,i)=>n in o?Hr(o,n,{enumerable:!0,configurable:!0,writable:!0,value:i}):o[n]=i;var Xe=(o,n,i)=>Ur(o,typeof n!="symbol"?n+"":n,i);import{r as e,R as On,j as c,d as ut,_ as Mr}from"./react-core-Dk0zBmTC.js";import{o as Kr,V as Gr,q as Zr,W as Jr,f as pn,C as ar,X as mn,Y as Pt,Z as Qr,_ as sr,$ as cr,a0 as eo}from"./index-DVZ-I5dW.js";import{B as Fn,b as lr,s as ur,a as to,r as no,l as dr,c as ro,u as oo,d as io}from"./bookCommentRepository-7JQK1hTx.js";import{p as ao}from"./page-flip.browser-BUiqKeyc.js";import{u as Tr,d as Dt,b as Tt,c as He,m as It}from"./motion-DkMZEdIu.js";import{a as so,S as co}from"./SectionNavigation-Ctvv30qk.js";import{Q as Ir}from"./QuietLoadingIndicator-BQnzvKrv.js";const lo=`{
  "name": "page-flip",
  "version": "2.0.7",
  "main": "dist/js/page-flip.browser.js",
  "browser": "dist/js/page-flip.browser.js",
  "author": "oleg.litovski9@gmail.com",
  "license": "MIT",
  "description": "Powerful, simple and flexible JS Library for creating realistic and beautiful page turning effect",
  "repository": {
    "type": "git",
    "url": "https://github.com/Nodlik/StPageFlip.git"
  },
  "publishConfig": {},
  "homepage": "https://nodlik.github.io/StPageFlip/",
  "dependencies": {},
  "devDependencies": {
    "@typescript-eslint/eslint-plugin": "^2.33.0",
    "@typescript-eslint/parser": "^2.33.0",
    "css-loader": "^3.5.3",
    "eslint": "^7.0.0",
    "eslint-plugin-typescript": "^0.14.0",
    "prettier": "^2.0.5",
    "rollup-plugin-postcss": "^3.1.1",
    "rollup-plugin-terser": "^6.1.0",
    "rollup-plugin-typescript2": "^0.27.1",
    "style-loader": "^1.2.1",
    "ts-loader": "^7.0.4",
    "typedoc": "^0.17.8",
    "typescript": "latest",
    "webpack": "^4.43.0",
    "webpack-cli": "^3.3.11"
  },
  "scripts": {
    "eslint": "eslint . --ext .ts",
    "build-global": "npx webpack",
    "build": "rollup -c"
  },
  "keywords": [
    "typescript",
    "page",
    "flip",
    "canvas",
    "book",
    "reader",
    "fold",
    "frontend",
    "javascript"
  ]
}
`;function uo(o){let n=null,i=!1,s=!1;const d=()=>{i||s||n!==null||!o.connected()||(n=o.request(p=>{n=null,!(i||s||!o.connected())&&(o.draw(p),o.busy()&&d())}))};return{wake:d,pause(p){s=p,s&&n!==null&&(o.cancel(n),n=null),s||d()},dispose(){i=!0,n!==null&&o.cancel(n),n=null}}}const fr="2.0.7";function fo(o,n,i,s,d=ao.PageFlip){const p=JSON.parse(lo).version;if(p!==fr)throw new Error(`Book engine ${p} needs a lifecycle compatibility review (expected ${fr}).`);const f=new d(o,n);let M=!1,y=null,v=null,P=null,w=!1,C=null,g=null;Object.defineProperty(f,"render",{configurable:!0,get:()=>y,set:R=>{if(!R||typeof R.render!="function"||typeof R.startAnimation!="function"||typeof R.update!="function"||typeof R.timer!="number"||!("animation"in R))throw new Error("Unsupported PageFlip renderer lifecycle; refusing an unmanaged animation loop.");y=R;const B=R.render.bind(R),W=R.startAnimation.bind(R);let me=0;v=uo({request:ne=>window.requestAnimationFrame(ne),cancel:ne=>window.cancelAnimationFrame(ne),connected:()=>o.isConnected,busy:()=>R.animation!==null||f.getState()!=="read",draw:ne=>{const N=Math.max(ne,me,R.animation?.startedAt??0);if(me=N,B(N),f.getState()==="read"&&(g?.(),C)){const G=C;C=null,f.updateFromHtml(G)}}}),R.start=()=>{R.update(),v?.wake()},R.startAnimation=(...ne)=>{R.timer=performance.now(),W(...ne),v?.wake()}}});const z=["flip","changeOrientation","changeState","init","update"];z.forEach(R=>f.on(R,B=>{M||(v?.wake(),s(R,B))}));const T=()=>{document.hidden?(P=performance.now(),v?.pause(!0)):(P!==null&&y?.animation&&(y.animation.startedAt+=performance.now()-P),P=null,v?.pause(!1))},D=()=>{if(M)return;M=!0,v?.dispose(),document.removeEventListener("visibilitychange",T),z.forEach(B=>f.off(B));const R=f.getUI();R?.removeHandlers?.(),R?.clear(),R?.destroy()};try{f.loadFromHTML(i);const R=f.getUI(),B=R.update.bind(R);R.update=()=>{if(!M){if(f.getState()!=="read"){w=!0;return}w=!1,B(),v?.wake()}},g=()=>{w&&R.update()},document.addEventListener("visibilitychange",T),document.hidden&&T()}catch(R){throw D(),R}return{engine:f,dispose:D,wake:()=>v?.wake(),update:R=>{M||(f.getState()!=="read"?C=R:f.updateFromHtml(R),v?.wake())}}}const po={flip:"onFlip",changeOrientation:"onChangeOrientation",changeState:"onChangeState",init:"onInit",update:"onUpdate"},mo=e.memo(e.forwardRef(function(n,i){const s=e.useRef(null),d=e.useRef([]),p=e.useRef(),f=e.useRef(n);f.current=n;const M=e.useRef(n.children),y=e.useMemo(()=>On.Children.map(n.children,(v,P)=>On.isValidElement(v)?On.cloneElement(v,{ref:w=>{d.current[P]=w}}):v),[n.children]);return e.useImperativeHandle(i,()=>({pageFlip:()=>p.current?.engine}),[]),e.useLayoutEffect(()=>{const{children:v,className:P,style:w,...C}=f.current;return p.current=fo(s.current,C,d.current.filter(Boolean),(g,z)=>{const T=f.current[po[g]];T?.(z)}),()=>{p.current?.dispose(),p.current=void 0}},[]),e.useLayoutEffect(()=>{M.current!==n.children&&(M.current=n.children,p.current?.update(d.current.filter(Boolean)))},[n.children]),c.jsx("div",{ref:s,className:n.className,style:n.style,children:y})})),jr=e.createContext(null);class ho{constructor(n,i=()=>new Image){Xe(this,"listeners",new Set);Xe(this,"activated",new Set);Xe(this,"waiters",new Map);Xe(this,"entries",new Map);Xe(this,"queue",[]);Xe(this,"desired",new Set);Xe(this,"busy",!1);Xe(this,"disposed",!1);Xe(this,"spreads");Xe(this,"subscribe",n=>(this.listeners.add(n),()=>{this.listeners.delete(n)}));Xe(this,"isActive",n=>this.activated.has(n));this.urls=n,this.makeImage=i,this.spreads=n.length?[[0]]:[];for(let s=1;s<n.length;s+=2)this.spreads.push([s,s+1].filter(d=>d<n.length))}start(n){this.disposed=!1,this.setPage(n)}spreadIndex(n){return Math.max(0,this.spreads.findIndex(i=>i.includes(n)))}pagesAt(n){return this.spreads[this.spreadIndex(n)]??[]}setPage(n){if(this.disposed)return;const i=this.spreadIndex(n),s=[i,i+1,i-1].filter(d=>d>=0&&d<this.spreads.length);this.desired=new Set(s.flatMap(d=>this.spreads[d].map(p=>this.urls[p]))),this.queue=[],s.forEach((d,p)=>this.spreads[d].forEach(f=>this.enqueue(this.urls[f],p))),this.entries.forEach((d,p)=>{this.desired.has(p)?d.loaded&&d.priority===0&&this.decode(p):this.cancelEntry(p)}),this.pump()}setBusy(n){this.busy=n,n||this.entries.forEach((i,s)=>{i.loaded&&this.decode(s)})}isReadyForPage(n){return this.pagesAt(n).every(i=>this.activated.has(this.urls[i]))}preparePage(n){if(this.disposed)return Promise.resolve(!1);this.pagesAt(n).forEach(s=>{this.desired.add(this.urls[s]),this.enqueue(this.urls[s],0)}),this.pump();const i=this.pagesAt(n).map(s=>this.urls[s]);return i.every(s=>this.activated.has(s))?Promise.resolve(!0):new Promise(s=>{let d=!1,p=null;const f=new Set,M=[],y=v=>{d||(d=!0,p!==null&&window.clearTimeout(p),M.forEach(({url:P,callback:w})=>{const C=this.waiters.get(P);C?.delete(w),C?.size||this.waiters.delete(P)}),s(v))};i.forEach(v=>{if(this.activated.has(v)){f.add(v);return}const P=()=>{f.add(v),f.size===i.length&&y(i.every(C=>this.activated.has(C)))},w=this.waiters.get(v)??new Set;w.add(P),this.waiters.set(v,w),M.push({url:v,callback:P})}),p=window.setTimeout(()=>y(!1),12e3)})}enqueue(n,i){if(!n||this.activated.has(n))return;const s=this.entries.get(n);if(s){s.priority=i,s.loaded&&i===0&&this.decode(n);return}const d=this.queue.find(p=>p.url===n);d?d.priority=Math.min(d.priority,i):this.queue.push({url:n,priority:i})}pump(){if(!this.disposed)for(this.queue.sort((n,i)=>n.priority-i.priority);this.entries.size<2&&this.queue.length;){const n=this.queue.shift();if(!this.desired.has(n.url)||this.activated.has(n.url))continue;const i=this.makeImage();let s=()=>{};const d=new Promise(f=>{s=f}),p={image:i,promise:d,resolve:s,priority:n.priority,loaded:!1,decoding:!1,idle:null,idleNative:!1};this.entries.set(n.url,p),i.decoding="async",i.onload=()=>{p.loaded=!0,this.decode(n.url)},i.onerror=()=>this.fail(n.url),i.src=n.url}}decode(n){const i=this.entries.get(n);if(!i||i.decoding||!i.loaded||this.disposed||i.priority>0&&this.busy)return;i.idle!==null&&(i.idleNative?window.cancelIdleCallback(i.idle):window.clearTimeout(i.idle),i.idle=null);const s=()=>{if(i.idle=null,this.disposed||this.entries.get(n)!==i||i.priority>0&&this.busy)return;i.decoding=!0,(typeof i.image.decode=="function"?i.image.decode():Promise.resolve()).then(()=>{this.entries.get(n)===i&&this.finish(n)}).catch(()=>{this.entries.get(n)===i&&this.fail(n)})};i.priority===0?s():typeof window.requestIdleCallback=="function"?(i.idleNative=!0,i.idle=window.requestIdleCallback(s,{timeout:800})):(i.idleNative=!1,i.idle=window.setTimeout(s,50))}clear(n){const i=this.entries.get(n);if(i)return i.idle!==null&&(i.idleNative?window.cancelIdleCallback(i.idle):window.clearTimeout(i.idle)),i.image.onload=null,i.image.onerror=null,this.entries.delete(n),i.resolve(),i}finish(n){this.entries.has(n)&&(this.clear(n),this.activated.add(n),this.waiters.get(n)?.forEach(i=>i()),this.waiters.delete(n),this.listeners.forEach(i=>i()),this.pump())}fail(n){this.cancelEntry(n),this.pump()}cancelEntry(n){const i=this.clear(n);i&&(i.image.src=""),this.waiters.get(n)?.forEach(s=>s()),this.waiters.delete(n)}dispose(){this.disposed=!0,[...this.entries.keys()].forEach(n=>this.cancelEntry(n)),this.queue=[],this.waiters.forEach(n=>n.forEach(i=>i())),this.waiters.clear(),this.listeners.clear()}}const pr=Intl.Segmenter,mr=pr?new pr(void 0,{granularity:"grapheme"}):null;function bo(o){return mr?[...mr.segment(o)].map(n=>n.segment):[o]}function hr(o){if(!o)return[];const n=document.createTreeWalker(o,NodeFilter.SHOW_TEXT),i=[];let s;for(;s=n.nextNode();)i.push(s);return i}function hn(o,n,i){const s=document.createRange();return s.setStart(o,n),s.setEnd(o,i),s}function go(o,n,i,s){const d=[],p=new Map,f=y=>{const v=[y.fontFamily,y.fontWeight,y.fontStyle,y.fontSize,y.letterSpacing].join("|");if(p.has(v))return p.get(v);const P=document.createElement("span");Object.assign(P.style,{position:"fixed",left:"-20000px",top:"0",visibility:"hidden",display:"block",whiteSpace:"pre",fontFamily:y.fontFamily,fontWeight:y.fontWeight,fontStyle:y.fontStyle,fontSize:y.fontSize,letterSpacing:y.letterSpacing,lineHeight:"1"}),P.textContent="Mg",document.body.appendChild(P);const w=document.createRange();w.selectNodeContents(P);const C=w.getBoundingClientRect().top-P.getBoundingClientRect().top;return P.remove(),p.set(v,C),C};return[[o.querySelector("h2, h3"),n.querySelector("h2, h3")],[o.querySelector(".book-rich-text"),n.querySelector(".book-rich-text")]].forEach(([y,v],P)=>{const w=hr(y),C=hr(v);w.forEach((g,z)=>{const T=C[z];if(!T||g.data!==T.data||!g.parentElement)return;const D=getComputedStyle(T.parentElement),R=f(D);for(const B of g.data.matchAll(/\S+/gu)){const W=B.index,me=W+B[0].length,ne=hn(g,W,me),N=hn(T,W,me),G=bo(B[0]),fe=G.length<=3||ne.getClientRects().length>1||N.getClientRects().length>1?G:[B[0]];let re=W;fe.forEach(he=>{const Y=hn(g,re,re+he.length).getBoundingClientRect(),ee=hn(T,re,re+he.length).getBoundingClientRect();Y.width&&ee.width&&d.push({key:`${P}:${z}:${re}`,text:he,fromX:Y.left-i.left,fromY:Y.top-i.top-R,toX:ee.left-s.left,toY:ee.top-s.top-R,fontFamily:D.fontFamily,fontWeight:D.fontWeight,fontStyle:D.fontStyle,fontSize:parseFloat(D.fontSize),letterSpacing:D.letterSpacing}),re+=he.length})}})}),d}const br={type:"spring",stiffness:190,damping:26,mass:.95,restDelta:1e-5,restSpeed:1e-4},gr=()=>({width:window.innerWidth,height:window.innerHeight}),wo=(o,n,i)=>Math.min(i,Math.max(n,o));function xo(o){const n=/^#[0-9a-f]{6}$/i.test(o.background_color??"")?o.background_color:"#DDE2E5",i=wo(o.background_opacity??.75,.15,1),s=parseInt(n.slice(1,3),16),d=parseInt(n.slice(3,5),16),p=parseInt(n.slice(5,7),16);return{balloon:`rgba(${s}, ${d}, ${p}, ${i})`,reader:`rgb(${s}, ${d}, ${p})`}}function vo({comment:o,origin:n,onClose:i}){const s=Tr(),[d,p]=e.useState(gr),[f,M]=e.useState(!1),[y,v]=e.useState(!1),[P,w]=e.useState([]),C=e.useRef(null),g=e.useRef(null),z=e.useRef(null),T=e.useRef(null),D=e.useRef(!1),R=Dt(0),B=e.useRef(null),W=e.useRef({top:0,right:0,bottom:0,left:0}),me=e.useRef(!1),ne=e.useRef(!1),N=e.useRef(i);N.current=i;const G=e.useRef(null),ke=xo(o),fe=o.title?.trim(),re=o.font_size,he=typeof re=="number"&&Number.isFinite(re)&&re>0?re:14,Y=e.useMemo(()=>({left:n.left,top:n.top,width:Math.max(1,n.width),height:Math.max(1,n.height)}),[n.left,n.top,n.width,n.height]),ee=Tt(R,[0,1],[Y.left,0],{clamp:!1}),A=Tt(R,[0,1],[Y.top,0],{clamp:!1}),Q=Tt(R,[0,1],[Y.width,d.width],{clamp:!1}),pe=Tt(R,[0,1],[Y.height,d.height],{clamp:!1}),ze=Tt(R,[0,1],[ke.balloon,ke.reader]),be=e.useCallback(()=>{const m=n.content?.isConnected?n.content:T.current;if(!m||!z.current||!C.current)return;const _=C.current.getBoundingClientRect();w(go(m,z.current,Y,_));const I=m.getBoundingClientRect();W.current={top:Math.max(0,I.top-Y.top),left:Math.max(0,I.left-Y.left),right:Math.max(0,Y.left+Y.width-I.right),bottom:Math.max(0,Y.top+Y.height-I.bottom)}},[n.content,Y]),le=e.useCallback(()=>{me.current||(R.get()>=.999&&be(),me.current=!0,v(!1),M(!0))},[be,R]);e.useLayoutEffect(()=>{be(),D.current=!0},[be,d.width,d.height]),e.useEffect(()=>{if(!D.current)return;B.current?.stop(),B.current=He(R,f?0:1,s?{duration:0}:br);const m=B.current;return m.then(()=>{B.current===m&&(me.current?ne.current||(ne.current=!0,N.current()):v(!0))}),()=>{m.stop(),B.current===m&&(B.current=null)}},[f,R,s]),e.useEffect(()=>{y&&g.current?.focus({preventScroll:!0})},[y]),e.useEffect(()=>{const m=document.activeElement instanceof HTMLElement?document.activeElement:null;C.current?.focus({preventScroll:!0});const _=()=>p(gr()),I=oe=>{if(oe.key==="Escape"){oe.preventDefault(),oe.stopPropagation(),le();return}if(oe.key!=="Tab"||!C.current)return;const ue=[...C.current.querySelectorAll('button:not([disabled]), [tabindex="0"]')].filter(F=>getComputedStyle(F).visibility!=="hidden"&&F.getBoundingClientRect().width>0&&F.getBoundingClientRect().height>0),l=ue[0],x=ue[ue.length-1];if(!l||!x){oe.preventDefault(),C.current.focus({preventScroll:!0});return}oe.shiftKey&&(document.activeElement===l||!C.current.contains(document.activeElement))?(oe.preventDefault(),x.focus({preventScroll:!0})):!oe.shiftKey&&(document.activeElement===x||!C.current.contains(document.activeElement))&&(oe.preventDefault(),l.focus({preventScroll:!0}))};return window.addEventListener("resize",_),window.visualViewport?.addEventListener("resize",_),document.addEventListener("keydown",I,!0),()=>{window.removeEventListener("resize",_),window.visualViewport?.removeEventListener("resize",_),document.removeEventListener("keydown",I,!0),m?.isConnected&&m.focus({preventScroll:!0})}},[le]);const Z=m=>{const _=G.current;_&&_.id===m.pointerId&&Math.hypot(m.clientX-_.x,m.clientY-_.y)>7&&(_.moved=!0)};return ut.createPortal(c.jsxs("div",{className:"book-comment-focus-overlay","data-book-comment-ui":"true",onPointerDown:m=>m.stopPropagation(),onPointerMove:m=>{Z(m),m.stopPropagation()},onPointerUp:m=>m.stopPropagation(),onPointerCancel:m=>{G.current&&(G.current.moved=!0),m.stopPropagation()},onClick:m=>m.stopPropagation(),onDoubleClick:m=>m.stopPropagation(),onWheel:m=>m.stopPropagation(),onTouchMove:m=>m.stopPropagation(),children:[c.jsxs(It.section,{ref:C,className:"book-comment-focus-panel",role:"dialog",tabIndex:-1,"aria-modal":"true","aria-label":"Lettura commento","aria-busy":!y,"data-text-morph":y?"reading":f?"closing":"opening",style:{left:ee,top:A,width:Q,height:pe,backgroundColor:ze,color:o.text_color||"#414A51",fontSize:he,"--comment-morph-progress":R},children:[c.jsx("div",{ref:g,className:"book-comment-focus-scroll",role:"document",tabIndex:0,"aria-label":"Testo completo del commento",style:{width:d.width,height:d.height,visibility:y?"visible":"hidden"},onScroll:()=>{G.current&&(G.current.moved=!0)},children:c.jsxs("div",{ref:z,className:"book-comment-focus-body",onPointerDown:m=>{G.current={id:m.pointerId,x:m.clientX,y:m.clientY,scrollTop:g.current?.scrollTop??0,moved:!1}},onClick:m=>{m.stopPropagation();const _=G.current;G.current=null,(!_||!_.moved&&Math.abs((g.current?.scrollTop??0)-_.scrollTop)<1)&&le()},children:[fe&&c.jsx("h2",{className:"book-comment-focus-title",children:fe}),c.jsx(Fn,{className:"book-comment-focus-text",body:o.body,value:o.rich_content})]})}),c.jsx("div",{className:"book-comment-text-morph","aria-hidden":"true",style:{visibility:y?"hidden":"visible",clipPath:`inset(calc(${W.current.top}px * (1 - var(--comment-morph-progress))) calc(${W.current.right}px * (1 - var(--comment-morph-progress))) calc(${W.current.bottom}px * (1 - var(--comment-morph-progress))) calc(${W.current.left}px * (1 - var(--comment-morph-progress))))`},children:P.map(m=>c.jsx("span",{"data-morph-key":m.key,className:"book-comment-morph-word",style:{fontFamily:m.fontFamily,fontSize:m.fontSize,fontWeight:m.fontWeight,fontStyle:m.fontStyle,letterSpacing:m.letterSpacing,transform:`translate3d(calc(${m.fromX}px + ${m.toX-m.fromX}px * var(--comment-morph-progress)), calc(${m.fromY}px + ${m.toY-m.fromY}px * var(--comment-morph-progress)), 0)`},children:m.text},m.key))}),c.jsx(It.button,{initial:{scale:0},animate:{scale:f?0:1},transition:s?{duration:0}:{...br,delay:f?0:.3},type:"button",className:"book-comment-focus-return",onClick:le,children:"torna al foglio"})]}),c.jsxs("div",{ref:T,className:"book-comment-morph-source","aria-hidden":"true",style:{left:Y.left,top:Y.top,width:Y.width,fontSize:he,color:o.text_color||"#414A51"},children:[fe&&c.jsx("h3",{children:fe}),c.jsx(Fn,{body:o.body,value:o.rich_content})]})]}),document.body)}function yo(o){if(o.consumed.current)return()=>{};let n=!1,i=!1,s=null,d=()=>{},p=null;const f=o.intent(),M=()=>{s!==null&&window.clearTimeout(s),p!==null&&window.clearTimeout(p),p=null,s=null,d(),window.removeEventListener("pointerdown",v,!0),window.removeEventListener("keydown",v,!0),window.removeEventListener("wheel",v,!0),window.removeEventListener("blur",v),document.removeEventListener("visibilitychange",P)},y=()=>{n=!0,M()},v=()=>{o.consumed.current=!0,y()},P=()=>{document.hidden&&v()},w=()=>!n&&!document.hidden&&o.canRun(),C=(T,D)=>{s=window.setTimeout(()=>{s=null,T()},D)},g=()=>{const T=o.engine();if(!w()||o.intent()!==f||!o.atCover()||!T||T.getState()!=="read"){v();return}o.consumed.current=!0,T.flipNext();let D=0;const R=()=>{if(!w()||o.engine()!==T||++D>120){y();return}if(T.getState()!=="read"){C(R,50);return}if(T.getCurrentPageIndex()!==1){y();return}C(()=>{w()&&o.engine()===T&&T.getState()==="read"&&T.getCurrentPageIndex()===1&&T.flipPrev(),y()},900)};C(R,50)},z=()=>{if(n||i||s!==null||o.consumed.current)return;if(!w()||!o.atCover()||o.intent()!==f){v();return}const T=o.engine();!T||T.getState()!=="read"||(i=!0,o.prepare().then(D=>{if(i=!1,!n){if(!D||!w()||o.intent()!==f){v();return}C(g,1e3)}},v))};return window.addEventListener("pointerdown",v,{capture:!0,passive:!0}),window.addEventListener("keydown",v,!0),window.addEventListener("wheel",v,{capture:!0,passive:!0}),window.addEventListener("blur",v),document.addEventListener("visibilitychange",P),d=o.subscribe(z),p=window.setTimeout(v,2e4),z(),y}const _r="studierzimmer:book-page-view",$n="studierzimmer:book-view-mode";let Gt;const vn=(o,n)=>Math.min(Math.max(0,Math.floor(o)),Math.max(0,n-1));function et(o){return o<=0?0:o%2===0?o-1:o}function Ln(o,n){if(n<=0)return[];const i=et(vn(o,n));return i===0?[0]:[i,i+1].filter(s=>s<n)}function lt(o,n){return n===1?0:o===0||o!==et(o)?1:0}function At(o,n,i,s){const d=vn(o,i),p=et(d),f=vn(s==="single"?d+(n?1:-1):n?p===0?1:p+2:p<=2?0:p-2,i),M=et(f);return{leaf:f,spread:M,action:f===d?"none":M===p?"view":M>p?"next":"previous"}}function ko(o,n){return Math.max(.01,Math.min(n.width/Math.max(1,o.width),n.height/Math.max(1,o.height)))}function Eo(o,n,i,s,d){const p=et(o),f=At(o,s,n,"double").spread,M=s?f:f===0?0:Math.min(n-1,f+1),y=-lt(o,n)*i,v=-lt(M,n)*i;return f===p?y:y+(v-y)*Math.min(1,Math.max(0,d/100))}function So(o,n,i,s){const d=Math.min(Math.max(o+i/Math.max(.01,s),Math.min(o,n)),Math.max(o,n));return{value:d,progress:o===n?0:Math.max(0,(d-o)/(n-o))}}function Ro(o,n,i){return o>=.25||o>.04&&n*Math.sign(i)>=.32}function Co(o){if(!o.getMousePos||!o.getDistElement)return()=>{};const n=o.getMousePos,i=(s,d)=>{const p=o.getDistElement(),f=p.getBoundingClientRect(),M=f.width/Math.max(1,p.offsetWidth),y=f.height/Math.max(1,p.offsetHeight);return{x:(s-f.left)/(M||1),y:(d-f.top)/(y||1)}};return o.getMousePos=i,()=>{o.getMousePos===i&&(o.getMousePos=n)}}function Po(o,n){if(!o.userStop)return()=>{};const i=o.userStop,s=(d,p=!1)=>i.call(o,d,p||n()&&o.getState?.()==="read");return o.userStop=s,()=>{o.userStop===s&&(o.userStop=i)}}function wr(){try{if(typeof window<"u"){const o=window.localStorage.getItem(_r);(o==="single"||o==="double")&&(Gt=o)}}catch{}return Gt||(Gt=typeof window<"u"&&window.innerWidth<=767?"single":"double"),Gt}function Mo(o){Gt=o;try{window.localStorage.setItem(_r,o)}catch{}window.dispatchEvent(new CustomEvent($n,{detail:o}))}const To=[],Io={a4_long_edge:{width:480,height:679,minWidth:90,maxWidth:600,minHeight:127,maxHeight:849},a4_short_edge:{width:679,height:480,minWidth:110,maxWidth:680,minHeight:78,maxHeight:481},square:{width:560,height:560,minWidth:96,maxWidth:620,minHeight:96,maxHeight:620}},xr=8,jo=8,vr=360,_o=42,Bo=1,No=5,Oo=["☺︎","♥","★","🌊"],Lo=1e3,bn="#DDE2E5",gn="#414A51",yn=.75;function Le(o,n,i){return Math.min(i,Math.max(n,o))}function zo(o,n=yn){return`${o}${Math.round(Le(n,.15,1)*255).toString(16).padStart(2,"0")}`}function yr(o,n,i){const s=Math.max(2,n-xr*2),d=Math.max(1,i-xr*2),p=o.width/o.height,f=s/2/p,M=Math.max(1,Math.min(d,f,o.maxHeight)),y=Math.max(1,Math.min(M*p,o.maxWidth));return{width:Math.floor(y),height:Math.floor(y/p)}}const Ao=e.forwardRef(function({page:n,isCover:i,commentMode:s,canManageComments:d,onImageReady:p,onPlaceComment:f},M){const y=e.useContext(jr),v=e.useSyncExternalStore(y?.subscribe??(()=>()=>{}),()=>y?.isActive(n.public_url)??!0,()=>!1),P=w=>{if(!s||!d||w.target instanceof Element&&w.target.closest("[data-book-comment-ui]"))return;w.preventDefault(),w.stopPropagation();const C=w.currentTarget.getBoundingClientRect();f(n.id,Le((w.clientX-C.left)/Math.max(1,C.width),0,1),Le((w.clientY-C.top)/Math.max(1,C.height),0,1))};return c.jsx("div",{ref:M,"data-book-page-id":n.id,"data-density":i?"hard":"soft",className:"h-full w-full overflow-visible bg-white shadow-[inset_0_0_18px_rgba(0,0,0,0.08)]",children:c.jsx("div",{"data-book-page-face":"true",onPointerDown:P,className:`relative h-full w-full overflow-visible ${s?"cursor-crosshair":""}`,style:{backfaceVisibility:"hidden",WebkitBackfaceVisibility:"hidden",transform:"translateZ(0.01px)",WebkitTransform:"translateZ(0.01px)"},children:c.jsx("img",{src:v?n.public_url:void 0,alt:`Page ${n.page_number}: ${n.file_name}`,draggable:!1,decoding:"async",onLoad:p,onError:p,className:"pointer-events-none h-full w-full select-none object-cover object-center",style:{backfaceVisibility:"hidden",WebkitBackfaceVisibility:"hidden",transform:"translateZ(0)",WebkitTransform:"translateZ(0)"}})})})});function Do({book:o,pages:n,comments:i=To,commentMode:s=!1,canManageComments:d=!1,initialPage:p=0,bookMotionClassName:f="is-visible",autoOpenOnActivate:M=!1,controlsActive:y=!0,onList:v,listExpanded:P=!1,listControls:w,listLabel:C="Scegli libro",onPageChange:g,onReady:z,onCreateComment:T,onUpdateComment:D,onDeleteComment:R}){const B=e.useRef(null),W=e.useRef(null),me=e.useRef(null),ne=e.useRef(o.id),N=e.useRef(Math.min(Math.max(0,Math.floor(p)),Math.max(0,n.length-1))),G=e.useRef(null),ke=e.useRef(null),fe=e.useRef(null),re=e.useRef(null),he=e.useRef(null),Y=e.useRef(!1),ee=e.useRef(!1),A=e.useRef(!1),Q=e.useRef(!1),pe=e.useRef(!1),ze=e.useRef(null),be=e.useRef(null),le=e.useRef(!1),Z=e.useRef(null),m=e.useRef({time:0,x:0,y:0,pointerType:""}),_=e.useRef(null),I=e.useRef(0),oe=e.useRef(null),ue=e.useRef([]),l=e.useRef({width:1,height:1}),x=e.useRef(null),F=e.useRef(null),de=e.useRef(null),ie=e.useRef(new Map),q=e.useRef(null),U=e.useRef(null),tt=e.useRef(null),Ae=e.useRef(i);Ae.current=i;const dt=o.page_format??"a4_long_edge",Ue=Io[dt],X=e.useMemo(()=>new ho(n.map(t=>t.public_url)),[n]),ge=Math.min(Math.max(0,Math.floor(p)),Math.max(0,n.length-1)),Ft=e.useRef(ge),[Te,nt]=e.useState(wr),[$t,Zt]=e.useState(()=>typeof document>"u"||document.querySelector('[data-portfolio-navigation][data-section="sketches"]')?.dataset.navigationVisible!=="false"),[Xt,V]=e.useState(!1),J=y&&$t&&Xt,K=e.useRef(Te);K.current=Te;const ft=e.useRef(!1),gt=e.useRef(!1),wt=e.useRef(!1),pt=e.useRef(new Set),Jt=e.useRef(new Set([ge-1,ge,ge+1].filter(t=>t>=0&&t<n.length)));ne.current!==o.id&&(ne.current=o.id,Ft.current=ge,N.current=ge);const[Ee,xt]=e.useState(ge);e.useEffect(()=>(X.start(N.current),()=>X.dispose()),[X]),e.useEffect(()=>{X.setPage(Ee)},[X,Ee]);const[jt,je]=e.useState(0),[ae,_t]=e.useState(!1),[Ke,_e]=e.useState(!1),[Qt,vt]=e.useState(!1),[$,Me]=e.useState(null),[ve,Be]=e.useState(""),[mt,yt]=e.useState(""),[kt,j]=e.useState(()=>lr("")),[Ge,rt]=e.useState(bn),[Bt,Ve]=e.useState(gn),[ot,it]=e.useState(yn),[ht,Ze]=e.useState(14),[at,en]=e.useState(null),[Se,Nt]=e.useState(null);q.current=Se?.id??null;const[Et,Ot]=e.useState(!1),st=e.useRef(Et);st.current=Et;const[Vt,Sn]=e.useState([]),[Rn,Yn]=e.useState(24),[Yt,tn]=e.useState(null),[St,Lt]=e.useState(null),[bt,qt]=e.useState(null);F.current=$;const[a,h]=e.useState(!1),[k,E]=e.useState(null),[O,se]=e.useState(!1),[we,Wt]=e.useState(!1),[H,nn]=e.useState(()=>yr(Ue,640,480)),[Cn,rn]=e.useState({width:640,height:480}),on=Te==="single"?ko(H,Cn):1,Rt=e.useRef(on);Rt.current=on;const xe=Dt(1),Re=Dt(0),Ce=Dt(0),Ne=Dt(Te==="single"?-lt(ge,n.length)*H.width:0),qn=e.useRef(null),Pn=e.useCallback(t=>{if(K.current!=="single"||fe.current!==null||document.hidden)return;re.current?.stop();const r=()=>{if(fe.current=null,K.current!=="single"||B.current?.pageFlip()!==t||document.hidden)return;if(t.getState?.()==="read"){ke.current=null,Ne.set(-lt(N.current,n.length)*H.width);return}const u=t.getFlipController?.().getCalculation();if(!u&&!Z.current){ke.current=null,Ne.set(-lt(N.current,n.length)*H.width);return}if(u){const S=u.getDirection()===0;if(ke.current===null){const b=At(N.current,S,n.length,"double").spread;ke.current=S||b===0?b:Math.min(n.length-1,b+1)}Ne.set(Eo(N.current,n.length,H.width,S,u.getFlippingProgress()))}fe.current=window.requestAnimationFrame(r)};fe.current=window.requestAnimationFrame(r)},[Ne,H.width,n.length]);e.useLayoutEffect(()=>{if(Te==="single"&&pe.current)return;const t=Te==="single"?-lt(Ee,n.length)*H.width:jt,r=`${o.id}:${H.width}:${H.height}:${ae}`;re.current?.stop(),qn.current!==r?Ne.set(t):re.current=He(Ne,t,{duration:.48,ease:[.22,.88,.3,1]}),qn.current=r},[o.id,Ne,Ee,jt,ae,H,n.length,Te]),e.useEffect(()=>{const t=()=>{const r=B.current?.pageFlip();!document.hidden&&r&&r.getState()!=="read"&&Pn(r)};return document.addEventListener("visibilitychange",t),()=>{document.removeEventListener("visibilitychange",t),fe.current!==null&&window.cancelAnimationFrame(fe.current),fe.current=null,re.current?.stop()}},[Pn]),e.useEffect(()=>()=>he.current?.(),[]),e.useEffect(()=>{if(!(!M||wt.current||n.length<2||N.current!==0||!gt.current||!/\bis-visible\b/.test(f))){if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){wt.current=!0;return}return yo({engine:()=>B.current?.pageFlip(),canRun:()=>!A.current&&!Q.current&&!F.current&&!q.current&&!Z.current,atCover:()=>N.current===0,intent:()=>I.current,consumed:wt,prepare:()=>X.preparePage(1),subscribe:X.subscribe})}},[M,f,X,we,n.length]);const Ct=e.useCallback(()=>{if(pe.current||Z.current||A.current||F.current||q.current)return;const t=ze.current;if(!t)return;ze.current=null;const r=be.current;be.current=null,r&&rn(u=>Math.abs(u.width-r.width)<2&&Math.abs(u.height-r.height)<2?u:r),nn(u=>Math.abs(u.width-t.width)<2&&Math.abs(u.height-t.height)<2?u:t),Wt(!0)},[]),an=e.useCallback(t=>[...W.current?.querySelectorAll("[data-book-page-id]")??[]].find(r=>r.dataset.bookPageId===t&&r.dataset.bookPageVisible!=="false"&&r.style.display!=="none"&&r.getBoundingClientRect().width>0),[]),Wn=e.useCallback(t=>{const r=an(t.pageId)?.getBoundingClientRect();return r?{x:r.left+t.anchorX*r.width,y:r.top+t.anchorY*r.height}:null},[an]),Ye=e.useCallback(()=>{const t=W.current;if(!t)return!1;const r=t.getBoundingClientRect();if(r.width<1||r.height<1)return!1;const u=t.clientWidth||r.width,S=t.clientHeight||r.height,b=r.width/u,L=r.height/S,te=Math.max(12,-r.left/b+12),ce=Math.min(u-12,((window.innerWidth??r.left+r.width)-r.left)/b-12),Pe=Math.max(12,-r.top/L+12),Ie=Math.min(S-12,((window.innerHeight??r.top+r.height)-r.top)/L-12),qe=new Map;t.querySelectorAll("[data-book-comment-id]").forEach(We=>{const Fe=We.getBoundingClientRect().width/b;We.dataset.bookCommentId&&Fe>0&&qe.set(We.dataset.bookCommentId,Fe)});const De=[];let fn=0;return t.querySelectorAll("[data-book-page-id]").forEach(We=>{const Fe=We.getBoundingClientRect();We.dataset.bookPageVisible==="false"||We.style.display==="none"||Fe.width<1||Fe.height<1||(fn+=1,Ae.current.filter($e=>$e.is_visible&&$e.book_page_id===We.dataset.bookPageId).forEach($e=>{if(De.some(Wr=>Wr.id===$e.id))return;const nr=ie.current.get($e.id),qr=(Fe.left-r.left+(nr?.anchorX??$e.anchor_x)*Fe.width)/b,Bn=Le((Fe.top-r.top+(nr?.anchorY??$e.anchor_y)*Fe.height)/L,Pe,Ie),rr=Math.max(0,Bn-14-Pe),or=Math.max(0,Ie-Bn-14),Nn=or>rr,ir=qe.get($e.id)??Math.min(240,u-32);De.push({id:$e.id,x:Le(qr,te+ir/2,ce-ir/2),y:Le(Bn+(Nn?14:-14),Pe,Ie),below:Nn,maxHeight:Math.max(8,(Nn?or:rr)-44)})}))}),fn?(Sn(De),!0):!1},[]),Oe=e.useCallback(()=>{x.current&&window.clearTimeout(x.current),st.current=!1,Ot(!1);const t=()=>{if(x.current=null,A.current||F.current&&!F.current.commentId)return;const r=B.current?.pageFlip()?.getState?.();if((r?r==="user_fold"||r==="flipping":pe.current)||!Ye()){x.current=window.setTimeout(t,160);return}st.current=!0,Ot(!0)};x.current=window.setTimeout(t,Lo)},[Ye]);e.useEffect(()=>(Oe(),()=>{x.current&&window.clearTimeout(x.current)}),[o.id,Ee,H,Te,ae,Ke,we,Oe]),e.useEffect(()=>{st.current&&Ye()},[i,Ye]),e.useLayoutEffect(()=>{Vt.length&&Ye()},[Vt.length,Ye]),e.useEffect(()=>{const t=r=>{q.current||r.target instanceof Element&&r.target.closest("[data-book-comment-ui]")||(I.current+=1,Y.current=!1,Oe())};return window.addEventListener("pointerdown",t,{capture:!0,passive:!0}),()=>window.removeEventListener("pointerdown",t,!0)},[Oe]),e.useEffect(()=>{const t=()=>{document.visibilityState==="visible"&&!st.current&&Oe()};return window.addEventListener("focus",t),document.addEventListener("visibilitychange",t),()=>{window.removeEventListener("focus",t),document.removeEventListener("visibilitychange",t)}},[Oe]),e.useLayoutEffect(()=>{if(!$){Z.current=null,le.current=!1,st.current||Oe();return}$.commentId||(x.current&&window.clearTimeout(x.current),x.current=null,st.current=!1,Ot(!1));const t=()=>{const r=window.visualViewport,u=(r?.offsetTop??0)+16,S=(r?.offsetTop??0)+(r?.height??window.innerHeight)-16,b=Wn($);qt(b);const L=Le(b?.y??(u+S)/2,u+24,S-24);L>(u+S)/2?(tn(null),Yn(Math.max(16,window.innerHeight-L+18)),Lt(Math.max(48,L-18-u))):(tn(L+18),Lt(Math.max(48,S-L-18)))};return t(),window.visualViewport?.addEventListener("resize",t),window.visualViewport?.addEventListener("scroll",t),()=>{window.visualViewport?.removeEventListener("resize",t),window.visualViewport?.removeEventListener("scroll",t)}},[$,Oe,Wn]);const Mn=e.useCallback(()=>{gt.current||!ft.current||![...Jt.current].every(t=>pt.current.has(t))||(gt.current=!0,window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>z?.(o.id))}))},[o.id,z]),Hn=e.useCallback(t=>{Jt.current.has(t)&&(pt.current.add(t),Mn())},[Mn]),sn=e.useCallback(()=>X.preparePage(N.current),[X]),Un=e.useCallback((t,r,u)=>{!s||!d||(E(null),Be(""),yt(""),j(lr("")),rt(bn),Ve(gn),it(yn),Ze(14),Ot(!1),le.current=!1,Me({pageId:t,anchorX:r,anchorY:u}))},[d,s]),Kn=e.useCallback(()=>{a||(Me(null),Be(""),E(null))},[a]),Ar=e.useCallback(t=>{!d||!D||a||(E(null),Be(t.body),yt(t.title??""),j(ur(t.rich_content,t.body)),rt(t.background_color||bn),Ve(t.text_color||gn),it(t.background_opacity??yn),Ze(t.font_size??14),Me({commentId:t.id,pageId:t.book_page_id,anchorX:t.anchor_x,anchorY:t.anchor_y}))},[d,a,D]),Gn=e.useCallback(async()=>{if(!(!$||!ve.trim()||($.commentId?!D:!T)||a)){h(!0),E(null);try{const t={...mt.trim()||$.commentId&&Ae.current.find(r=>r.id===$.commentId)?.title?{title:mt}:{},body:ve,richContent:kt,backgroundColor:Ge,textColor:Bt,backgroundOpacity:ot,fontSize:ht};$.commentId?await D($.commentId,t):await T({...t,bookPageId:$.pageId,anchorX:$.anchorX,anchorY:$.anchorY}),Me(null),Be("")}catch(t){E(t instanceof Error?t.message:"Unable to save the comment.")}finally{h(!1)}}},[a,$,ve,mt,kt,Ge,Bt,ot,ht,T,D]),Dr=e.useCallback(async t=>{if(!(!R||a)){h(!0),E(null);try{await R(t)}catch(r){E(r instanceof Error?r.message:"Unable to delete the comment.")}finally{h(!1)}}},[a,R]),Je=e.useCallback(()=>{ue.current.forEach(t=>t.stop()),ue.current=[]},[]),cn=e.useCallback(()=>{const t=K.current==="single",r=t?Rt.current:1;return{width:H.width*(t?1:Ln(N.current,n.length).length)*r,height:H.height*r}},[H.height,H.width,n.length]),ln=e.useCallback((t,r,u)=>{const S=l.current,b=cn(),L=Math.max(0,(b.width*t-S.width)/2),te=Math.max(0,(b.height*t-S.height)/2);return{x:Le(r,-L,L),y:Le(u,-te,te)}},[cn]),zt=e.useCallback((t,r,u,S=xe.get(),b=Re.get(),L=Ce.get())=>{const te=l.current,ce=Le(t,Bo,No),Pe=ce/Math.max(1e-4,S),Ie=r-te.width/2,qe=u-te.height/2,De=ln(ce,Ie-(Ie-b)*Pe,qe-(qe-L)*Pe);return xe.set(ce),Re.set(De.x),Ce.set(De.y),{scale:ce,...De}},[ln,Re,Ce,xe]),Zn=e.useCallback(()=>{const t=l.current,r=cn(),u=Math.min((t.width-24)/Math.max(1,r.width),(t.height-24)/Math.max(1,r.height));return Le(u,1.25,3.6)},[cn]),un=e.useCallback((t,r,u)=>{Je(),oe.current&&(window.clearTimeout(oe.current),oe.current=null);const S={width:Math.max(1,window.innerWidth),height:Math.max(1,window.innerHeight)};l.current=S,A.current=!0,Q.current=!1,_e(!1),vt(!0),Me(null),_t(!0),xe.set(1),Re.set(0),Ce.set(0);const b=zt(Zn(),t,r,1,0,0);return u&&(xe.set(1),Re.set(0),Ce.set(0),window.requestAnimationFrame(()=>{ue.current=[He(xe,b.scale,{type:"spring",stiffness:260,damping:24,mass:.74}),He(Re,b.x,{type:"spring",stiffness:280,damping:27,mass:.72}),He(Ce,b.y,{type:"spring",stiffness:280,damping:27,mass:.72})]})),b},[Zn,Re,Ce,Je,zt,xe]),Ht=e.useCallback(()=>{!A.current||Q.current||(Z.current=null,m.current.time=0,I.current+=1,Je(),Q.current=!0,_e(!0),ue.current=[He(xe,1,{type:"spring",stiffness:330,damping:28,mass:.7}),He(Re,0,{type:"spring",stiffness:330,damping:28,mass:.7}),He(Ce,0,{type:"spring",stiffness:330,damping:28,mass:.7})],oe.current=window.setTimeout(()=>{A.current=!1,Q.current=!1,_t(!1),_e(!1),xe.set(1),Re.set(0),Ce.set(0),oe.current=null,window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>vt(!1))})},430))},[Re,Ce,Je,xe]);e.useEffect(()=>{const t=r=>{r.key!=="Escape"||!A.current||(r.preventDefault(),Ht())};return window.addEventListener("keydown",t),()=>window.removeEventListener("keydown",t)},[Ht]);const ct=e.useCallback(t=>{const r=N.current!==t;N.current=t,xt(t),r&&(Oe(),g?.(t))},[g,Oe]),Ut=e.useCallback(t=>{window.requestAnimationFrame(()=>{const r=t??B.current?.pageFlip();if(!r||B.current?.pageFlip()!==r||G.current!==r)return;const u=r.getCurrentPageIndex(),S=r.getBoundsRect(),b=ke.current;b!==null&&et(b)===u?(ke.current=null,ct(b)):et(N.current)!==u&&ct(u),r.getOrientation()!=="landscape"?je(0):u===0&&n.length>1?je(-(S.pageWidth/2)):Ln(u,n.length).length===1?je(S.pageWidth/2):je(0)})},[ct,n.length]);e.useLayoutEffect(()=>{const t=W.current;if(!t)return;const r=()=>{if(q.current)return;const L=window.getComputedStyle(t),te=Number.parseFloat(L.paddingLeft)+Number.parseFloat(L.paddingRight),ce=Number.parseFloat(L.paddingTop)+Number.parseFloat(L.paddingBottom),Pe=Math.max(1,t.clientWidth-te),Ie=Math.max(1,t.clientHeight-ce);if(l.current={width:Pe,height:Ie},!A.current&&!F.current){const qe={width:Pe,height:Ie};be.current=qe;const De=yr(Ue,Pe,qe.height);ze.current=De,Ct()}pe.current||Ut()};r();let u=null;const S=()=>{u===null&&(u=window.requestAnimationFrame(()=>{u=null,r()}))},b=new ResizeObserver(S);return b.observe(t),window.addEventListener("resize",S),()=>{b.disconnect(),window.removeEventListener("resize",S),u!==null&&window.cancelAnimationFrame(u)}},[ae,Ue,Ut,Ct]),e.useEffect(()=>{!ae&&!$&&Ct()},[ae,$,Ct]),e.useEffect(()=>{N.current=Ft.current,xt(Ft.current),je(0),A.current=!1,Q.current=!1,_t(!1),_e(!1),vt(!1),Me(null),Be(""),E(null),xe.set(1),Re.set(0),Ce.set(0),m.current.time=0,Z.current=null,le.current=!1},[o.id,Re,Ce,xe]),e.useEffect(()=>{Me(null),Be(""),E(null),sn()},[Ee,sn]),e.useEffect(()=>{s||(le.current=!1,Me(null),Be(""),E(null))},[s]),e.useEffect(()=>{if(!ae)return;const t=document.body.style.overflow;return document.body.style.overflow="hidden",()=>{document.body.style.overflow=t}},[ae]);const ye=e.useCallback(()=>{I.current+=1,_.current&&(window.clearTimeout(_.current),_.current=null)},[]),Tn=e.useCallback((t,r)=>{const u=B.current?.pageFlip()?.getState?.();if(q.current||de.current||pe.current||u&&u!=="read")return;const S=r.closest(".book-comment-balloon");if(!S)return;const b=S.getBoundingClientRect();ye(),Z.current=null,q.current=t.id,Nt({id:t.id,origin:{left:b.left,top:b.top,width:b.width,height:b.height,content:r}})},[ye]),Fr=e.useCallback((t,r)=>{if(!d||!D||a||q.current)return;const u=an(r.book_page_id)?.getBoundingClientRect();u&&(t.preventDefault(),t.stopPropagation(),t.currentTarget.setPointerCapture(t.pointerId),ye(),Z.current=null,E(null),de.current={pointerId:t.pointerId,comment:r,rect:u,startX:t.clientX,startY:t.clientY,moved:!1},en(r.id))},[d,D,a,an,ye]),$r=e.useCallback(t=>{const r=de.current;if(!r||r.pointerId!==t.pointerId)return;t.preventDefault(),t.stopPropagation();const u=t.clientX-r.startX,S=t.clientY-r.startY;Math.hypot(u,S)>2&&(r.moved=!0),ie.current.set(r.comment.id,{anchorX:Le(r.comment.anchor_x+u/r.rect.width,0,1),anchorY:Le(r.comment.anchor_y+S/r.rect.height,0,1)}),Ye()},[Ye]),In=e.useCallback(async(t,r=!1)=>{const u=de.current;if(!u||u.pointerId!==t.pointerId)return;t.preventDefault(),t.stopPropagation(),de.current=null,en(null);const S=ie.current.get(u.comment.id);if(r||!u.moved||!S||!D){ie.current.delete(u.comment.id),Ye();return}h(!0);try{await D(u.comment.id,{body:u.comment.body,...S})}catch(b){E(b instanceof Error?b.message:"Impossibile spostare il commento.")}finally{h(!1),window.requestAnimationFrame(()=>{ie.current.delete(u.comment.id),Ye()})}},[D,Ye]);e.useEffect(()=>{Se&&!i.some(t=>t.id===Se.id)&&Nt(null)},[i,Se]);const Jn=e.useCallback(t=>At(N.current,t,n.length,K.current).leaf,[n.length]),dn=e.useCallback((t,r=!0)=>{A.current||Q.current||pe.current||Z.current||F.current||q.current||(ye(),I.current+=1,m.current.time=0,K.current=t,nt(t),Oe(),r&&Mo(t))},[ye,Oe]);e.useEffect(()=>{const t=()=>dn(wr(),!1);return window.addEventListener($n,t),window.addEventListener("storage",t),t(),()=>{window.removeEventListener($n,t),window.removeEventListener("storage",t)}},[dn,ae,$,Se]),e.useEffect(()=>{const t=document.querySelector('[data-portfolio-navigation][data-section="sketches"]');t&&Zt(t.dataset.navigationVisible!=="false");const r=u=>{const S=u.detail;(S?.section==="sketches"||S?.section==="books")&&Zt(!!S.visible)};return window.addEventListener("portfolio:toolbar-visibility",r),()=>window.removeEventListener("portfolio:toolbar-visibility",r)},[]),e.useLayoutEffect(()=>{me.current&&(me.current.inert=!J)},[J]),e.useEffect(()=>{if(V(!1),!y)return;let t=0;const r=window.requestAnimationFrame(()=>{t=window.requestAnimationFrame(()=>V(!0))});return()=>{window.cancelAnimationFrame(r),window.cancelAnimationFrame(t)}},[y]),e.useLayoutEffect(()=>{const t=Ln(Ee,n.length),r=new Set(t.map(u=>n[u]?.id));W.current?.querySelectorAll("[data-book-page-id]").forEach(u=>{u.dataset.bookPageVisible=r.has(u.dataset.bookPageId)?"true":"false"})},[Ee,Te,n,we,H,ae]),e.useEffect(()=>{const t=r=>{const u=r;if(u.detail?.bookId!==o.id)return;const S=Z.current;if(A.current||Q.current||q.current||F.current||s||S&&S.mode!=="page"){r.preventDefault();return}if(!S||S.pointerId!==u.detail.pointerId)return;const b=B.current?.pageFlip();if(b?.getState?.()==="flipping"){r.preventDefault();return}const L=b?.getUI?.();L&&(L.touchPoint=null),b?.userStop?.({x:0,y:0},!0);const te=b?.getFlipController?.(),ce=b?.getRender?.();te?.reset?.(),ce?.finishAnimation(),ce?.setBottomPage(null),ce?.setFlippingPage(null),ce?.clearShadow(),te?.setState?.("read"),Z.current=null,Y.current=!1,ee.current=!1,m.current.time=0,I.current+=1,ye(),le.current=!0};return window.addEventListener("book-deck-drag-claim",t),()=>window.removeEventListener("book-deck-drag-claim",t)},[o.id,ye,s]);const Xr=e.useCallback(t=>{if(I.current+=1,Y.current=!1,q.current){t.preventDefault(),t.stopPropagation();return}const r=t.target;if(r instanceof Element&&r.closest("[data-book-comment-ui]")){le.current=!1;return}if(s&&r instanceof Element&&r.closest("[data-book-page-face]")){le.current=!0;return}if(Q.current||!t.isPrimary||t.pointerType==="mouse"&&t.button!==0)return;sn();const u=window.performance.now(),S=m.current,b=u-S.time>0&&u-S.time<vr&&S.pointerType===t.pointerType&&Math.hypot(t.clientX-S.x,t.clientY-S.y)<_o,L=A.current,te=t.currentTarget.getBoundingClientRect(),ce=Jn(t.clientX>=te.left+te.width/2),Pe=At(N.current,t.clientX>=te.left+te.width/2,n.length,K.current),Ie=!b&&!L&&Pe.action==="view";ee.current=Ie,Ie&&B.current?.pageFlip()?.userStop?.({x:0,y:0},!0);const qe=r instanceof Element?r.closest("[data-book-page-id]")?.dataset.bookPageId:void 0,De=qe?n.findIndex($e=>$e.id===qe):-1,fn=De>=0?De:N.current,We=K.current==="single"?At(N.current,lt(fn,n.length)===1,n.length,"double").leaf:ce,Fe=X.isReadyForPage(ce)&&X.isReadyForPage(We);!Fe&&!b&&!L&&(X.preparePage(ce),X.preparePage(We)),b?(ye(),m.current.time=0,le.current=!0,Je()):le.current=L||Ie||!Fe,Z.current={pointerId:t.pointerId,pointerType:t.pointerType,mode:b?"zoom-slider":L?"pan":"page",startedZoomed:L,startX:t.clientX,startY:t.clientY,startPanX:Re.get(),startPanY:Ce.get(),startScale:xe.get(),anchorX:t.clientX,anchorY:t.clientY,stageCenterX:te.left+te.width/2,moved:!1,viewOnly:Ie,viewSourceLeaf:N.current,viewTargetLeaf:Pe.leaf,viewStartOffset:-lt(N.current,n.length)*H.width,viewTargetOffset:-lt(Pe.leaf,n.length)*H.width,viewProgress:0,viewVelocity:0,lastMoveX:t.clientX,lastMoveTime:u}},[ye,s,Re,Ce,sn,Jn,X,n,H.width,Je,xe]),Qn=e.useCallback((t,r)=>{ye();const u=I.current;_.current=window.setTimeout(()=>{if(_.current=null,A.current||pe.current||Z.current)return;const S=N.current,b=At(S,t>=r,n.length,K.current);if(b.action==="none")return;const L=b.leaf;X.preparePage(L).then(te=>{if(!te||I.current!==u||A.current||pe.current||Z.current||q.current||F.current||N.current!==S||!X.isReadyForPage(L))return;if(b.action==="view"){ct(L);return}const ce=B.current?.pageFlip();ce&&(ke.current=L,b.action==="previous"?ce.flipPrev():ce.flipNext())})},vr)},[ye,X,n.length,ct]),jn=e.useCallback(t=>{const r=Z.current;if(!r||r.pointerId!==t.pointerId)return;if(Math.hypot(t.clientX-r.startX,t.clientY-r.startY)>jo&&(r.moved=!0),r.viewOnly){if(!r.moved)return;t.preventDefault(),re.current?.stop();const b=t.clientX-r.startX;if(Math.abs(t.clientY-r.startY)>Math.abs(b)*1.25)return;const L=performance.now();r.viewVelocity=(t.clientX-(r.lastMoveX??r.startX))/Math.max(1,L-(r.lastMoveTime??L)),r.lastMoveX=t.clientX,r.lastMoveTime=L;const te=So(r.viewStartOffset??0,r.viewTargetOffset??0,b,Rt.current);r.viewProgress=te.progress,Ne.set(te.value);return}if(r.mode==="page")return;if(t.preventDefault(),r.mode==="pan"){if(!r.moved)return;const b=ln(xe.get(),r.startPanX+t.clientX-r.startX,r.startPanY+t.clientY-r.startY);Re.set(b.x),Ce.set(b.y);return}if(!r.moved)return;if(!A.current){const b=un(r.anchorX,r.anchorY,!1);r.startScale=b.scale,r.startPanX=b.x,r.startPanY=b.y}const S=r.startScale*Math.exp((r.startY-t.clientY)*.006);zt(S,r.anchorX,r.anchorY,r.startScale,r.startPanX,r.startPanY)},[Ne,ln,un,Re,Ce,zt,xe]),Kt=e.useCallback(t=>{le.current=!1;const r=Z.current;if(!(!r||r.pointerId!==t.pointerId)){if(Z.current=null,le.current=!1,Y.current=r.mode==="page"&&!r.moved,Ct(),t.type==="pointercancel"){ee.current=!1,m.current.time=0,r.viewOnly&&(re.current=He(Ne,r.viewStartOffset??0,{type:"spring",stiffness:260,damping:27}));return}if(r.viewOnly&&r.moved){m.current.time=0,ye();const u=I.current,S=r.viewSourceLeaf??N.current,b=r.viewTargetLeaf??S,L=(r.viewTargetOffset??0)-(r.viewStartOffset??0),te=performance.now()-(r.lastMoveTime??0)<120?r.viewVelocity??0:0,ce=()=>{re.current?.stop(),re.current=He(Ne,r.viewStartOffset??0,{type:"spring",stiffness:260,damping:27})};if(!Ro(r.viewProgress??0,te,L)){ce();return}X.preparePage(b).then(Pe=>{if(!(I.current!==u||N.current!==S||A.current||Z.current)){if(!Pe||!X.isReadyForPage(b)){ce();return}ct(b)}});return}if(r.mode==="zoom-slider"){r.moved?m.current.time=0:r.startedZoomed?Ht():un(r.anchorX,r.anchorY,!0);return}if(r.moved){m.current.time=0,ye();return}m.current={time:window.performance.now(),x:t.clientX,y:t.clientY,pointerType:r.pointerType},r.mode==="page"&&Qn(t.clientX,r.stageCenterX)}},[Ne,ye,Ht,ct,X,un,Qn,Ct]),_n=e.useCallback(t=>{ee.current&&((t.type==="mouseup"||t.type==="touchend"||t.type==="touchcancel")&&(ee.current=!1),t.cancelable&&t.preventDefault(),t.stopImmediatePropagation())},[]);e.useEffect(()=>{const t=["mousemove","mouseup","touchmove","touchend","touchcancel"];return t.forEach(r=>window.addEventListener(r,_n,{capture:!0,passive:!1})),window.addEventListener("pointermove",jn,{passive:!1}),window.addEventListener("pointerup",Kt,!0),window.addEventListener("pointercancel",Kt,!0),()=>{t.forEach(r=>window.removeEventListener(r,_n,!0)),window.removeEventListener("pointermove",jn),window.removeEventListener("pointerup",Kt,!0),window.removeEventListener("pointercancel",Kt,!0)}},[_n,Kt,jn]),e.useEffect(()=>()=>{ye(),Je(),oe.current&&window.clearTimeout(oe.current)},[ye,Je]);const Vr=e.useCallback(t=>{if(t.target instanceof Element&&t.target.closest("[data-book-comment-ui]")){t.stopPropagation();return}if(q.current){t.preventDefault(),t.stopPropagation();return}if(!A.current||Q.current)return;t.preventDefault(),t.stopPropagation(),Je();const r=t.currentTarget.getBoundingClientRect(),u=Math.exp(-t.deltaY*.0015);zt(xe.get()*u,t.clientX-r.left,t.clientY-r.top)},[Je,zt,xe]);e.useEffect(()=>{n.length===0&&z?.(o.id)},[o.id,z,n.length]);const Yr=e.useMemo(()=>n.map((t,r)=>c.jsx(Ao,{page:t,isCover:r===0||r===n.length-1,commentMode:s,canManageComments:d,onImageReady:()=>Hn(r),onPlaceComment:Un},t.id)),[d,s,Hn,n,Un]);if(n.length===0)return c.jsx("div",{className:"flex min-h-[50vh] items-center justify-center px-8 text-center text-black/55",children:"This published book does not contain any JPG pages yet."});const er=Se?i.find(t=>t.id===Se.id):null,tr=c.jsx("div",{className:`public-book-stage ${f} ${ae?"is-magnified":""} ${Ke?"is-zoom-closing":""}`,children:c.jsxs("div",{ref:W,className:`public-book-viewport relative flex items-center justify-center overflow-hidden ${ae?"is-magnified cursor-grab active:cursor-grabbing":"cursor-default"} ${O?"is-page-folding":""} ${s&&d?"is-comment-mode":""} ${Et&&!Qt&&!ae&&(!$||$.commentId)?"are-comments-visible":"are-comments-hidden"}`,"data-page":Ee,"data-book-view-mode":Te,"data-zoomed":ae?"true":"false",onPointerDownCapture:Xr,onMouseDownCapture:t=>{t.target instanceof Element&&t.target.closest("[data-book-comment-ui]")||(s||le.current||A.current)&&(t.preventDefault(),t.stopPropagation())},onTouchStartCapture:t=>{t.target instanceof Element&&t.target.closest("[data-book-comment-ui]")||(s||le.current||A.current)&&(t.preventDefault(),t.stopPropagation())},onWheel:Vr,children:[c.jsx("div",{className:"book-comment-layer absolute inset-0 z-20","aria-hidden":!Et||Qt||ae||!!($&&!$.commentId),children:Vt.map(t=>{const r=i.find(u=>u.id===t.id);return r?c.jsx("div",{"data-book-comment-id":r.id,className:`book-comment-position ${t.below?"is-below":""} ${at===r.id?"is-dragging":""}`,style:{left:t.x,top:t.y,transform:`translate(-50%, ${t.below?"0":"-100%"})`,visibility:Se?.id===r.id?"hidden":void 0,"--book-comment-max-height":`${t.maxHeight}px`},children:c.jsxs("div",{"data-book-comment-ui":"true",className:"book-comment-balloon",onPointerDown:u=>u.stopPropagation(),onClick:u=>u.stopPropagation(),onWheel:u=>u.stopPropagation(),style:{background:zo(r.background_color||bn,r.background_opacity),color:r.text_color||gn,fontSize:r.font_size??14},children:[c.jsxs("div",{className:"book-comment-read",tabIndex:0,"aria-label":"Commento: doppio clic per leggere a schermo intero",onDoubleClick:u=>{u.preventDefault(),u.stopPropagation(),Tn(r,u.currentTarget)},onKeyDown:u=>{u.key==="Enter"&&(u.preventDefault(),u.stopPropagation(),Tn(r,u.currentTarget))},onPointerDown:u=>{u.pointerType!=="mouse"&&(tt.current={id:r.id,x:u.clientX,y:u.clientY,scrollTop:u.currentTarget.scrollTop})},onPointerCancel:()=>{tt.current=null,U.current=null},onPointerUp:u=>{if(u.pointerType==="mouse")return;const S=tt.current;if(tt.current=null,!S||S.id!==r.id||Math.hypot(u.clientX-S.x,u.clientY-S.y)>8||Math.abs(u.currentTarget.scrollTop-S.scrollTop)>1){U.current=null;return}const b=U.current,L=performance.now();b?.id===r.id&&L-b.time<320&&Math.hypot(u.clientX-b.x,u.clientY-b.y)<18?(u.preventDefault(),U.current=null,Tn(r,u.currentTarget)):U.current={id:r.id,time:L,x:u.clientX,y:u.clientY}},children:[r.title&&c.jsx("h3",{children:r.title}),c.jsx(Fn,{body:r.body,value:r.rich_content})]}),d&&c.jsxs("div",{className:"book-comment-manage",children:[D&&c.jsxs(c.Fragment,{children:[c.jsx("button",{type:"button",className:"book-comment-move","aria-label":"Sposta commento",onPointerDown:u=>Fr(u,r),onPointerMove:$r,onPointerUp:u=>void In(u),onPointerCancel:u=>void In(u,!0),onLostPointerCapture:u=>void In(u,!0),disabled:a,children:"↔"}),c.jsx("button",{type:"button",className:"book-comment-edit",onClick:()=>Ar(r),disabled:a,children:"modifica"})]}),c.jsx("button",{type:"button",className:"book-comment-delete",onClick:()=>void Dr(r.id),"aria-label":"Elimina commento",disabled:a,children:"−"})]})]})},r.id):null})}),c.jsx(It.div,{className:"book-view-scene flex h-full w-full items-center justify-center",style:{x:Re,y:Ce,scale:xe,transformOrigin:"50% 50%",willChange:"transform",pointerEvents:Se?"none":void 0},children:c.jsx("div",{"data-book-page-clip":"true",className:"book-page-clip",style:{width:H.width*(Te==="single"?1:2),height:H.height,transform:`scale(${on})`,willChange:"transform",pointerEvents:ae?"none":"auto"},children:c.jsx(It.div,{className:"book-page-canvas",style:{width:H.width*2,height:H.height,x:Ne},children:we&&c.jsx(jr.Provider,{value:X,children:c.jsx(mo,{ref:B,className:"mx-auto",style:{margin:"0 auto"},width:H.width,height:H.height,minWidth:1,maxWidth:Ue.maxWidth,minHeight:1,maxHeight:Ue.maxHeight,size:"fixed",startPage:et(ne.current===o.id?N.current:ge),drawShadow:!0,flippingTime:850,usePortrait:!1,startZIndex:0,autoSize:!1,maxShadowOpacity:.35,showCover:!0,mobileScrollSupport:!0,clickEventForward:!0,useMouseEvents:!0,swipeDistance:30,showPageCorners:!1,disableFlipByClick:!0,onInit:t=>{G.current=t.object,he.current?.();const r=t.object,u=r.getUI?Co(r.getUI()):()=>{},S=Po(r,()=>Y.current);he.current=()=>{S(),u()},Ut(t.object),ft.current=!0,Mn()},onFlip:t=>{if(G.current!==t.object)return;const r=ke.current;ke.current=null,r!==null&&et(r)===t.data?ct(r):et(N.current)!==t.data&&ct(t.data),Ut(t.object)},onChangeState:t=>{const r=t.data==="user_fold"||t.data==="flipping",u=pe.current;pe.current=r,X.setBusy(r),r&&Pn(t.object),r||Ct(),(r||u||t.data==="read")&&Oe(),se(t.data!=="read"),r&&ye()},onChangeOrientation:t=>{Ut(t.object)},children:Yr},`${o.id}-${dt}-${H.width}x${H.height}`)})})})})]})});return c.jsxs("div",{className:"flex h-full w-full items-center justify-center",children:[ae&&typeof document<"u"?ut.createPortal(tr,document.body):tr,ut.createPortal(c.jsxs("div",{"data-book-comment-ui":"true","data-book-view-controls":"true",className:"book-view-controls","aria-hidden":!y,onPointerDown:t=>t.stopPropagation(),onClick:t=>t.stopPropagation(),children:[c.jsxs("div",{ref:me,className:`book-view-mode-controls ${J?"is-revealed":"is-concealed"}`,role:"group","aria-label":"Visualizzazione del libro","aria-hidden":!J,children:[v&&c.jsx("button",{type:"button",className:"book-list-control",tabIndex:J?0:-1,"aria-label":C,"aria-expanded":P,"aria-controls":w,disabled:!J||ae||Ke||O||!!$||!!Se,onClick:v,children:c.jsx(so,{})}),c.jsx("button",{type:"button",tabIndex:J?0:-1,"aria-label":"Pagina singola","aria-pressed":Te==="single",disabled:!J||ae||Ke||O||!!$||!!Se,onClick:()=>dn("single"),children:c.jsxs("svg",{viewBox:"0 0 24 24","aria-hidden":"true",children:[c.jsx("path",{d:"M6 3.5h12v17H6z"}),c.jsx("path",{d:"M9 7h6M9 10h6"})]})}),c.jsx("button",{type:"button",tabIndex:J?0:-1,"aria-label":"Doppia pagina","aria-pressed":Te==="double",disabled:!J||ae||Ke||O||!!$||!!Se,onClick:()=>dn("double"),children:c.jsxs("svg",{viewBox:"0 0 24 24","aria-hidden":"true",children:[c.jsx("path",{d:"M2.5 4.5h8L12 6l1.5-1.5h8v15h-8L12 21l-1.5-1.5h-8zM12 6v15"}),c.jsx("path",{d:"M5.5 8h3M15.5 8h3"})]})})]}),y&&ae&&c.jsx("button",{type:"button",className:"book-zoom-exit","aria-label":"Esci dallo zoom",disabled:Ke,onClick:Ht,children:c.jsxs("svg",{viewBox:"0 0 24 24","aria-hidden":"true",children:[c.jsx("circle",{cx:"10",cy:"10",r:"6.5"}),c.jsx("path",{d:"m15 15 6 6M7 10h6"})]})})]}),document.body),$&&ut.createPortal(c.jsxs("form",{"data-book-comment-ui":"true",className:"book-comment-draft-panel",style:{top:Yt??void 0,bottom:Yt===null?Rn:void 0,maxHeight:St??void 0,background:Ge,color:Bt},onSubmit:t=>{t.preventDefault(),Gn()},children:[c.jsxs("div",{className:"book-comment-draft-header",children:[c.jsx("span",{children:$.commentId?"MODIFICA ANNOTAZIONE":"ANNOTAZIONE"}),c.jsx("button",{type:"button",disabled:a,onClick:Kn,children:"annulla"})]}),c.jsx("input",{className:"book-comment-title-input","aria-label":"Titolo del commento facoltativo",placeholder:"Titolo (facoltativo)",maxLength:120,value:mt,onChange:t=>yt(t.target.value)}),c.jsx(to,{autoFocus:!0,label:"Testo del commento",style:{fontSize:Math.max(16,ht)},body:ve,value:kt,disabled:a,placeholder:"Scrivi sul foglio…",onChange:(t,r)=>{Be(t),j(r)},onKeyDown:t=>{t.stopPropagation(),t.key==="Escape"&&Kn(),(t.metaKey||t.ctrlKey)&&t.key==="Enter"&&(t.preventDefault(),Gn())}}),c.jsxs("div",{className:"book-comment-color-controls",children:[c.jsxs("label",{children:["Balloon ",c.jsx("input",{type:"color","aria-label":"Colore balloon",value:Ge,onChange:t=>rt(t.target.value)})]}),c.jsxs("label",{children:["Testo ",c.jsx("input",{type:"color","aria-label":"Colore testo commento",value:Bt,onChange:t=>Ve(t.target.value)})]})]}),c.jsxs("label",{className:"book-comment-opacity-control",children:["Opacità dello sfondo ",c.jsx("input",{type:"range","aria-label":"Opacità dello sfondo commento",min:"15",max:"100",step:"5",value:Math.round(ot*100),onChange:t=>it(Number(t.target.value)/100)}),c.jsxs("output",{children:[Math.round(ot*100),"%"]})]}),c.jsxs("label",{className:"book-comment-opacity-control",children:["Dimensione testo ",c.jsx("input",{type:"range","aria-label":"Dimensione testo commento",min:"10",max:"48",step:"1",value:ht,onChange:t=>Ze(Number(t.target.value))}),c.jsxs("output",{children:[ht,"px"]})]}),c.jsxs("div",{className:"book-comment-editor-actions",children:[c.jsx("div",{className:"book-comment-emojis","aria-label":"Aggiungi simbolo",children:Oo.map(t=>c.jsx("button",{type:"button",onClick:()=>{const r=`${ve}${t}`;r.length>600||(Be(r),j(no(ur(kt,ve),r)))},children:t},t))}),c.jsx("button",{type:"submit",disabled:a||!ve.trim(),children:a?"…":"salva"})]}),k&&c.jsx("p",{role:"alert",className:"book-comment-editor-error",children:k})]}),document.body),$&&bt&&ut.createPortal(c.jsx("span",{className:"book-comment-draft-anchor","aria-hidden":"true",style:{left:bt.x,top:bt.y}}),document.body),!$&&k&&c.jsx("p",{role:"alert","data-book-comment-ui":"true",className:"book-comment-action-error",children:k}),Se&&er&&c.jsx(vo,{comment:er,origin:Se.origin,onClose:()=>{q.current=null,Nt(null)}})]})}function Fo({onBookPageChange:o,...n}){const i=e.useCallback(s=>o(n.book.id,s),[o,n.book.id]);return c.jsx(Do,{...n,onPageChange:i})}const Br="studierzimmer:book-pages:v1";function Nr(){try{return typeof window>"u"?null:window.sessionStorage}catch{return null}}function $o(o,n=Nr()){const i={};try{const s=JSON.parse(n?.getItem(Br)??"null");s&&typeof s=="object"&&!Array.isArray(s)&&Object.entries(s).forEach(([d,p])=>{d&&typeof p=="number"&&Number.isFinite(p)&&p>=0&&Object.defineProperty(i,d,{value:Math.floor(p),enumerable:!0,configurable:!0,writable:!0})})}catch{}return o&&Object.defineProperty(i,o.slug,{value:Math.max(0,Math.floor(o.pageIndex)),enumerable:!0,configurable:!0,writable:!0}),i}function kr(o,n,i,s=Nr()){const d={...o,[n]:Math.max(0,Math.floor(Number.isFinite(i)?i:0))};try{s?.setItem(Br,JSON.stringify(d))}catch{}return d}function zn(o,n,i){const s=Object.prototype.hasOwnProperty.call(o,n);return{page:Math.min(Math.max(0,i-1),s?o[n]:0),autoOpen:!s&&i>1}}function An(o,n,i){const s=o.findIndex(d=>d.id===n);return s<0?null:o[s+i]??null}function Xo(o,n,i=0){return Math.abs(o)>=Math.min(120,Math.max(44,n*.18))||Math.abs(o)>24&&Math.abs(i)>.6&&o*i>0}function Vo(o,n,i){const s=o*1e3/Math.max(1,n)*Math.exp(-Math.max(0,i)/120);return Number.isFinite(s)?Math.max(-3.5,Math.min(3.5,s)):0}function Yo(o,n,i){return!o||o.direction!==n||i-o.releasedAt>=600?0:o.velocity*Math.exp(-Math.max(0,i-o.releasedAt)/180)}function qo(o,n,i,s,d){return o.current||!n||!i?!1:(o.current=!0,!s&&!d)}function Wo(o,n){const i=n.reduce((s,d)=>({left:Math.max(s.left,d.left),right:Math.min(s.right,d.right),top:Math.max(s.top,d.top),bottom:Math.min(s.bottom,d.bottom)}),{left:o.left,right:o.right,top:o.top,bottom:o.bottom});return i.right>i.left&&i.bottom>i.top?i:null}function Ho(o,n){const i=n.filter(s=>s.right>s.left&&s.bottom>s.top);return i.some(s=>o.x>=s.left&&o.x<=s.right&&o.y>=s.top&&o.y<=s.bottom)?"page":i.length?o.x<Math.min(...i.map(s=>s.left))?"previous":o.x>Math.max(...i.map(s=>s.right))?"next":"outside":"outside"}const wn="button,a,input,textarea,select,[contenteditable=true],[data-book-comment-ui],[data-portfolio-navigation]",Uo=e.forwardRef(function({active:n,previous:i,next:s,incoming:d,children:p,disabled:f,locked:M,onSelect:y},v){const P=e.useRef(null),w=e.useRef(n.book.id),C=Dt(0),g=Tr(),[z,T]=e.useState(()=>window.innerWidth),[D,R]=e.useState(1),[B,W]=e.useState(!1),[me,ne]=e.useState(!1),[N,G]=e.useState(!1),[ke,fe]=e.useState(null),[,re]=e.useState(0),he=e.useRef(!1),Y=e.useRef(null),ee=e.useRef("idle"),A=e.useRef(null),Q=e.useRef(null),pe=d?.direction??D,ze=Tt(C,l=>`${l*100}%`),be=Tt(C,l=>`${(l+pe)*100}%`),le=w.current!==n.book.id,Z=e.useCallback((l,x=0)=>(Q.current?.stop(),Q.current?.finish(!1),Q.current=null,g?(C.set(l),Promise.resolve(!0)):new Promise(F=>{let de=!1;const ie=U=>{de||(de=!0,F(U))},q=He(C,l,{type:"spring",stiffness:160,damping:22,mass:.95,velocity:x,restDelta:1e-4,restSpeed:.005,onComplete:()=>{Q.current=null,ie(!0)}});Q.current={stop:()=>q.stop(),finish:ie}})),[g,C]),m=e.useCallback(async()=>{ee.current="settling",A.current=null,W(!1);const l=await Z(0);return l&&(ee.current="idle",Y.current=null),l},[Z]);e.useImperativeHandle(v,()=>({reset:m,commit:async l=>(ee.current="settling",R(l),W(!1),Z(-l,Yo(Y.current,l,performance.now())))}),[Z,m]),e.useLayoutEffect(()=>{w.current!==n.book.id&&(w.current=n.book.id,C.set(0),ze.set("0%"),be.set(`${pe*100}%`),ee.current="idle",A.current=null,Y.current=null,W(!1),re(x=>x+1))},[n.book.id,C,ze,be,pe]),e.useLayoutEffect(()=>{P.current?.querySelectorAll("[data-book-deck-id]").forEach(l=>{l.inert=l.dataset.bookDeckId!==n.book.id||M})},[n.book.id,d?.choice.book.id,M]),e.useLayoutEffect(()=>{const l=P.current;if(!l)return;const x=()=>T(l.clientWidth||window.innerWidth);x();const F=new ResizeObserver(x);return F.observe(l),()=>F.disconnect()},[]),e.useEffect(()=>()=>{Q.current?.stop(),Q.current?.finish(!1),Q.current=null},[]),e.useEffect(()=>{(g||document.hidden)&&G(!1),qo(he,!f,me,!!g,document.hidden)&&G(!0)},[f,me,g]),e.useEffect(()=>{const l=()=>{document.hidden&&G(!1)};return document.addEventListener("visibilitychange",l),()=>document.removeEventListener("visibilitychange",l)},[]);const _=()=>!!document.querySelector(".public-book-viewport.is-magnified, .public-book-viewport.is-zoom-closing, .book-comment-focus-overlay, .book-comment-draft-panel"),I=(l,x)=>{const de=[...P.current?.querySelector(`[data-book-deck-id="${CSS.escape(n.book.id)}"]`)?.querySelectorAll("[data-book-page-id]")??[]].filter(ie=>ie.style.display!=="none").flatMap(ie=>{const q=ie.closest(".public-book-viewport"),U=[{left:0,top:0,right:window.innerWidth,bottom:window.innerHeight}];q&&q.dataset.bookViewMode!=="single"&&U.push(q.getBoundingClientRect());const tt=Wo(ie.getBoundingClientRect(),U);return tt?[tt]:[]});return Ho({x:l,y:x},de)},oe=(l,x,F)=>{if(!(f||_())){if(Y.current=F??null,!l){m();return}ee.current="pending",R(x),W(!1),y(l,x)}},ue=d?.choice??(D===1?s:i);return c.jsxs("div",{ref:P,className:`book-deck-viewport${B?" is-dragging":""}`,role:"group","aria-label":"Libri: usa le frecce per cambiare libro","aria-busy":M,tabIndex:0,onKeyDown:l=>{if(!(f||_()||l.target instanceof Element&&l.target.closest("input,textarea,select,[contenteditable=true],[data-book-comment-ui]"))&&(l.key==="ArrowLeft"||l.key==="ArrowRight")){l.preventDefault(),l.stopPropagation();const x=l.key==="ArrowRight";oe((x?s:i)?.book,x?1:-1)}},onPointerDownCapture:l=>{if(f||_()||!l.isPrimary||l.button!==0||l.target instanceof Element&&l.target.closest(wn))return;const x=I(l.clientX,l.clientY);if(x!=="page"&&(l.preventDefault(),l.stopPropagation(),!(ee.current!=="idle"&&ee.current!=="settling"))){Q.current?.stop(),Q.current?.finish(!1),Q.current=null,G(!1),fe(null),A.current={id:l.pointerId,x:l.clientX,y:l.clientY,side:x,axis:"pending",lastX:l.clientX,lastTime:performance.now(),velocity:0},ee.current="dragging";try{l.currentTarget.setPointerCapture(l.pointerId)}catch{}}},onPointerMove:l=>{const x=A.current;if(!x||x.id!==l.pointerId)return;const F=l.clientX-x.x,de=l.clientY-x.y;if(x.axis==="pending"){if(Math.abs(de)>8&&Math.abs(de)>Math.abs(F)){m();return}if(Math.abs(F)<8||Math.abs(F)<Math.abs(de)*1.1)return;const U=new CustomEvent("book-deck-drag-claim",{bubbles:!0,cancelable:!0,detail:{bookId:n.book.id,pointerId:l.pointerId}});if(!P.current?.dispatchEvent(U)){A.current=null,ee.current="idle";return}x.axis="horizontal",W(!0)}l.preventDefault(),l.stopPropagation();const ie=F<0?1:-1;R(ie);const q=performance.now();x.velocity=(l.clientX-x.lastX)/Math.max(1,q-x.lastTime),x.lastX=l.clientX,x.lastTime=q,C.set(Math.max(-.55,Math.min(.55,F/Math.max(1,z)*((ie===1?s:i)?1:.18))))},onPointerUp:l=>{const x=A.current;if(!x||x.id!==l.pointerId)return;A.current=null;const F=l.clientX-x.x,de=l.clientY-x.y;if(x.axis==="horizontal"){l.preventDefault(),l.stopPropagation();const ie=F<0?1:-1,q=performance.now(),U=Vo(x.velocity,z,q-x.lastTime);Xo(F,z,U*z/1e3)?oe((ie===1?s:i)?.book,ie,{direction:ie,velocity:U,releasedAt:q}):m()}else if(x.side==="outside"){ee.current="idle";return}else Math.hypot(F,de)<8?(l.preventDefault(),l.stopPropagation(),oe((x.side==="next"?s:i)?.book,x.side==="next"?1:-1)):m()},onPointerCancel:()=>{A.current&&m()},onLostPointerCapture:()=>{A.current&&m()},onMouseDownCapture:l=>{!f&&!_()&&!(l.target instanceof Element&&l.target.closest(wn))&&I(l.clientX,l.clientY)!=="page"&&(l.preventDefault(),l.stopPropagation())},onTouchStartCapture:l=>{const x=l.touches[0];x&&!f&&!_()&&!(l.target instanceof Element&&l.target.closest(wn))&&I(x.clientX,x.clientY)!=="page"&&(l.preventDefault(),l.stopPropagation())},onClickCapture:l=>{!f&&!_()&&!(l.target instanceof Element&&l.target.closest(wn))&&I(l.clientX,l.clientY)!=="page"&&(l.preventDefault(),l.stopPropagation())},children:[[{id:n.book.id,content:p,active:!0},...d?[{id:d.choice.book.id,content:d.content,active:!1}]:[]].map(l=>c.jsx(It.div,{"data-book-deck-id":l.id,className:"book-deck-pane",style:{x:l.active?le?"0%":ze:be,pointerEvents:!l.active||M?"none":"auto"},"aria-hidden":!l.active,children:l.content},l.id)),!d&&!le&&ue&&(B||ee.current==="pending")&&c.jsxs(It.div,{"data-book-deck-preview-id":ue.book.id,className:"book-deck-pane book-deck-preview",style:{x:be},"aria-hidden":"true",children:[c.jsx("div",{className:`book-deck-preview-pages${ue.previewUrls.length===1?" is-closed":""}`,children:ue.previewUrls.map((l,x)=>c.jsx("img",{src:l,alt:"",draggable:!1,decoding:"async"},`${x}:${l}`))}),c.jsx("p",{children:ue.book.title})]},`preview-${ue.book.id}`),[{choice:i,direction:-1,side:"previous"},{choice:s,direction:1,side:"next"}].map(l=>{const x=l.direction*72,F=l.direction*24,de=ke===l.side;return c.jsx("button",{type:"button",className:`book-deck-edge is-${l.side}`,"aria-label":l.choice?`Libro ${l.direction===-1?"precedente":"successivo"}: ${l.choice.book.title}`:`Nessun libro ${l.direction===-1?"precedente":"successivo"}`,disabled:f||!l.choice,onFocus:ie=>{ie.currentTarget.matches(":focus-visible")&&fe(l.side)},onBlur:()=>fe(null),onPointerDown:()=>fe(null),onClick:()=>oe(l.choice?.book,l.direction),children:c.jsx(It.span,{className:"book-deck-edge-paper",initial:{x,y:18,rotate:F},animate:{x:N?[x,0,-l.direction*5,l.direction*2,x]:de?0:x,y:N?[18,0,-4,1,18]:de?0:18,rotate:F},transition:N?{duration:g||document.hidden?0:1.05,times:[0,.34,.55,.73,1]}:{duration:g||document.hidden?0:.25},onAnimationComplete:()=>{N&&G(!1)},children:(l.choice?.edgeUrl||l.choice?.previewUrls[0])&&c.jsx("img",{src:l.choice?.edgeUrl||l.choice?.previewUrls[0],alt:"",draggable:!1,decoding:"async",onLoad:()=>ne(!0)})})},l.side)})]})});function Ko({id:o,open:n,books:i,selectedId:s,onSelect:d,onClose:p,loading:f=!1,scrollRef:M,variant:y="notebook",emptyMessage:v="No published books are available yet.",analytics:P=!1}){const w=e.useRef(null);e.useLayoutEffect(()=>{w.current&&(w.current.inert=!n)},[n]);const C=g=>g&&c.jsx("img",{src:g.src,alt:"",draggable:!1,loading:"lazy",decoding:"async",onError:z=>{z.currentTarget.dataset.fallbackApplied||!g.fallback||g.fallback===g.src||(z.currentTarget.dataset.fallbackApplied="true",z.currentTarget.src=g.fallback)}});return c.jsxs(c.Fragment,{children:[n&&c.jsx("button",{type:"button","aria-label":"Close book list",className:"fixed inset-0 z-[141] cursor-default bg-black/0",onClick:p}),c.jsxs("aside",{ref:w,id:o,className:`public-library-drawer fixed z-[150] flex flex-col ${y==="notebook"?"is-notebook-list ":""}${n?"is-open pointer-events-auto":"pointer-events-none"}`,"aria-hidden":!n,"aria-label":"Elenco notebook",children:[y==="legacy"&&c.jsx("button",{type:"button",tabIndex:n?0:-1,onClick:p,...P?{"data-analytics-event":"navigation_click","data-analytics-type":"interface","data-analytics-id":"library-close"}:{},className:"absolute right-5 top-4 z-10 border-0 bg-transparent px-2 py-1 text-[16px] transition-transform hover:scale-110 sm:right-8","aria-label":"Close book list",children:"×"}),c.jsx("div",{ref:M,className:"public-book-scroll min-h-0 flex-1 overflow-y-auto",children:f?c.jsx("p",{className:"py-6 text-center text-[14px] text-black/50",children:c.jsx(Ir,{})}):i.length===0?c.jsx("p",{className:"py-6 text-center text-[14px] leading-relaxed text-black/55",children:v}):i.map(g=>c.jsxs("button",{"data-preview-book-id":g.id,type:"button",tabIndex:n?0:-1,onClick:()=>d(g.id),...P?{"data-analytics-event":"navigation_click","data-analytics-type":"book","data-analytics-id":g.analyticsId??g.id}:{},className:`public-library-book-row ${g.id===s?"is-selected":""}`,"aria-current":g.id===s?"true":void 0,children:[c.jsxs("span",{className:"public-library-open-book","aria-hidden":"true",children:[c.jsx("span",{children:n&&C(g.preview?.lastPage)}),c.jsx("span",{children:n&&C(g.preview?.cover)})]}),c.jsxs("span",{className:"public-library-book-copy min-w-0",children:[c.jsx("h2",{children:g.title}),g.description&&c.jsx("p",{children:g.description})]})]},g.id))})]})]})}async function Go(o,n,i,s=()=>new Image){const d=[...new Set([n-1,n,n+1,...n===0?[2]:[]])].filter(M=>M>=0&&M<o.length);let p=0;const f=M=>new Promise((y,v)=>{const P=s();let w=!1;const C=z=>{w||(w=!0,P.onload=null,P.onerror=null,i?.removeEventListener("abort",g),z?v(z):y())},g=()=>{C(new DOMException("Book selection cancelled","AbortError")),P.src=""};if(i?.aborted){g();return}i?.addEventListener("abort",g,{once:!0}),P.onload=()=>{(typeof P.decode=="function"?P.decode():Promise.resolve()).then(()=>C(),()=>C(new Error("L’immagine del libro non è leggibile. Riprova la selezione.")))},P.onerror=()=>C(new Error("Non è stato possibile caricare il libro. Il libro corrente resta aperto.")),P.decoding="async",P.src=M.public_url});await Promise.all(Array.from({length:Math.min(2,d.length)},async()=>{for(;p<d.length;){if(i?.aborted)throw new DOMException("Book selection cancelled","AbortError");await f(o[d[p++]])}}))}const Er="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@!?/\\[]{}<>+-=*";function Zo({text:o,speed:n=100,revealSpeed:i=55}){const s=e.useRef(null),d=e.useRef(null),p=e.useRef(0),f=e.useRef(!1),M=e.useCallback(()=>{d.current!==null&&(window.clearInterval(d.current),d.current=null)},[]),y=e.useCallback(()=>Er[Math.floor(Math.random()*Er.length)],[]),v=e.useCallback((C=0)=>o.split("").map((g,z)=>g===" "?" ":z<C?g:y()).join(""),[y,o]),P=e.useCallback(()=>{M(),f.current=!1,s.current&&(d.current=window.setInterval(()=>{!s.current||f.current||(s.current.textContent=v())},n))},[M,v,n]),w=e.useCallback(()=>{M(),f.current=!0,p.current=0,s.current&&(d.current=window.setInterval(()=>{p.current+=1,s.current&&(s.current.textContent=v(p.current)),p.current>=o.length&&(M(),s.current&&(s.current.textContent=o))},i))},[M,v,i,o]);return e.useEffect(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches?(s.current&&(s.current.textContent=o),M):(P(),M),[M,P,o]),c.jsx("span",{className:"public-login-scramble",onMouseEnter:w,onMouseLeave:P,"aria-label":o,children:c.jsx("span",{ref:s,"aria-hidden":"true",children:o})})}const Or=()=>Mr(()=>import("./AdminPortal-CU-AW5th.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11])),Jo=e.lazy(Or),Qo=()=>Mr(()=>import("./WatchStudio-D4w_qSXd.js"),__vite__mapDeps([12,1,13,14,15,8,2,3,9,4,5,6,7,10,16,17])),Dn=()=>Qo().then(o=>o.preloadWatchStudioExperience()),kn=1120,Lr=180,Vn=140,Mt=kn+Vn,ei=Lr+Mt,En=920,Sr=120,Rr=En+Vn,Xn=1180,ti=6e3,zr=`
.public-book-shell {
  height: 100vh;
  height: 100dvh;
}

.sketches-controls {
  position: fixed;
  inset: max(18px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) auto max(20px, env(safe-area-inset-left));
  z-index: 170;
  display: flex;
  align-items: center;
  justify-content: space-between;
  pointer-events: none;
}

.sketches-controls button {
  min-width: 40px;
  min-height: 40px;
  border: 0;
  background: transparent;
  font: inherit;
  pointer-events: auto;
}

.sketches-controls .sketches-menu-toggle { font-size: 28px; }
.sketches-controls .sketches-home { font-size: 21px; }
.sketches-controls .sketches-admin { font-size: 18px; }
.sketches-control-actions { display: flex; align-items: center; gap: 8px; }
.sketches-heading { position: absolute; left: 50%; max-width: calc(100vw - 220px); transform: translateX(-50%); text-align: center; font-size: 12px; }
.sketches-heading img { display: block; max-height: 32px; max-width: 100%; object-fit: contain; }

.public-book-shell.is-sketches .public-library-drawer,
.public-library-drawer.is-notebook-list {
  top: 0;
  left: auto;
  right: 0;
  bottom: 0;
  width: min(430px, 92vw);
  height: 100dvh;
  padding-top: max(62px, env(safe-area-inset-top));
  background: rgb(255 255 255 / 0.98);
  box-shadow: -12px 0 48px rgb(0 0 0 / 0.06);
  transform: translate3d(105%, 0, 0);
}

.public-book-shell.is-sketches .public-library-drawer.is-open,
.public-library-drawer.is-notebook-list.is-open {
  transform: translate3d(0, 0, 0);
}

.public-book-shell.is-sketches .public-library-book-row,
.public-library-drawer.is-notebook-list .public-library-book-row {
  min-height: 230px;
  padding: 22px 28px;
  gap: 18px;
}

.public-book-shell.is-sketches .public-library-open-book,
.public-library-drawer.is-notebook-list .public-library-open-book {
  width: min(300px, 72vw);
}

.public-book-service-notice {
  position: fixed;
  z-index: 145;
  left: 50%;
  bottom: max(14px, env(safe-area-inset-bottom));
  width: min(570px, calc(100vw - 32px));
  transform: translateX(-50%);
  padding: 10px 14px;
  background: rgb(255 255 255 / 0.94);
  text-align: center;
  font-size: 11px;
  line-height: 1.5;
}

.public-book-service-notice button {
  border: 0;
  padding: 4px 6px;
  background: transparent;
  font: inherit;
}

.public-book-nav {
  left: max(12px, env(safe-area-inset-left));
  top: max(12px, env(safe-area-inset-top));
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: clamp(34px, 5vw, 48px);
  align-items: start;
  gap: clamp(1px, 0.6vw, 7px);
  max-width: calc(100vw - 24px - env(safe-area-inset-left));
}

.public-book-control-column {
  position: relative;
  width: 100%;
  height: clamp(96px, 16dvh, 138px);
  border: 0;
  outline: none;
  padding: 0;
  background: transparent;
  color: black;
  overflow: visible;
}

.public-book-control-column > span {
  position: absolute;
  left: auto;
  right: 50%;
  top: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  transform: rotate(-90deg);
  transform-origin: 100% 50%;
  font-size: clamp(11px, 1.5vw, 13px);
  font-weight: 400;
  letter-spacing: 0.08em;
  color: rgb(0 0 0 / 0.42);
  transition:
    color 480ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 240ms ease,
    transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.public-book-control-column:hover > span,
.public-book-control-column:focus-visible > span {
  color: rgb(0 0 0 / 0.72);
  transform: rotate(-90deg) scale(1.08);
}

.public-book-control-column.is-active > span {
  color: black;
  text-decoration: none;
}

.public-book-library-plus {
  position: absolute;
  left: 50%;
  top: clamp(68px, 9dvh, 76px);
  display: block;
  pointer-events: none;
  color: rgb(0 0 0 / 0.52);
  font-size: clamp(13px, 1.7vw, 16px);
  font-style: normal;
  font-weight: 400;
  line-height: 1;
  transform-origin: 50% 50%;
  will-change: transform, opacity;
}

.public-book-library-plus.is-hidden {
  animation: public-book-library-plus-arrive 520ms
    cubic-bezier(0.4, 0, 0.2, 1) reverse both;
}

.public-book-library-plus.is-visible {
  animation: public-book-library-plus-arrive 680ms
    cubic-bezier(0.22, 0.88, 0.3, 1) 360ms both;
}

@keyframes public-book-library-plus-arrive {
  0% {
    opacity: 0;
    transform: translate3d(-50%, -5px, 0) scale(0);
  }
  64% {
    opacity: 1;
    transform: translate3d(-50%, 1px, 0) scale(1.16);
  }
  82% {
    transform: translate3d(-50%, 0, 0) scale(0.94);
  }
  100% {
    opacity: 1;
    transform: translate3d(-50%, 0, 0) scale(1);
  }
}

.public-book-main {
  padding:
    calc(env(safe-area-inset-top) + clamp(14px, 2.5dvh, 32px))
    max(12px, env(safe-area-inset-right))
    calc(env(safe-area-inset-bottom) + clamp(14px, 2.5dvh, 32px))
    max(12px, env(safe-area-inset-left));
}

.public-book-viewport {
  box-sizing: border-box;
  width: min(
    calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - clamp(28px, 5vw, 82px)),
    1800px
  );
  height: min(
    calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - clamp(40px, 8dvh, 92px)),
    1100px
  );
  min-height: 0;
  padding: clamp(8px, 1.6vw, 24px);
  contain: layout;
  isolation: isolate;
}

/* Reserve the measured toolbar band, without clipping any curling leaf. */
.public-book-shell.is-sketches .book-deck-pane {
  box-sizing: border-box;
  padding-top: var(--book-top-clearance, 104px);
  padding-bottom: calc(max(12px, env(safe-area-inset-bottom)) + 60px);
}
.public-book-shell.is-sketches .book-deck-viewport .public-book-viewport:not(.is-magnified) {
  height: min(max(80px, calc(100dvh - var(--book-top-clearance, 104px) - max(12px, env(safe-area-inset-bottom)) - 60px)), 1100px);
}

.public-book-viewport .stf__parent {
  transform-style: preserve-3d;
  -webkit-transform-style: preserve-3d;
}

.public-book-viewport .stf__wrapper {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: inherit;
  transform-style: preserve-3d;
  -webkit-transform-style: preserve-3d;
}

.public-book-viewport .stf__hardShadow,
.public-book-viewport .stf__hardInnerShadow {
  pointer-events: none;
  opacity: 0;
  filter: blur(clamp(4px, 0.65vw, 8px));
  transition: opacity 150ms cubic-bezier(0.22, 0.8, 0.28, 1);
  will-change: opacity, filter;
}

.public-book-viewport.is-page-folding .stf__hardShadow,
.public-book-viewport.is-page-folding .stf__hardInnerShadow {
  opacity: 0.84;
}

.public-book-surface {
  transform: none;
  opacity: 1;
  filter: blur(0);
  transition:
    transform 700ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 700ms ease,
    filter 700ms ease;
}

.public-book-surface.is-login-muted {
  transform: scale(0.94);
  opacity: 0.25;
  filter: blur(9px);
}

.public-book-stage.is-magnified {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  transform: none !important;
  animation: none !important;
  opacity: 1 !important;
  background: rgb(255 255 255 / 0.98);
  overscroll-behavior: none;
}

.public-book-stage.is-magnified .public-book-viewport {
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  padding: 0;
  contain: none;
  touch-action: none;
  overscroll-behavior: none;
}

.public-book-stage.is-zoom-closing {
  pointer-events: none;
}

@media (max-width: 380px), (max-height: 700px) {
  .public-book-nav {
    top: max(8px, env(safe-area-inset-top));
    left: max(7px, env(safe-area-inset-left));
    grid-auto-columns: 31px;
    gap: 0;
    max-width: calc(100vw - 14px);
  }

  .public-book-control-column {
    height: clamp(76px, 20dvh, 104px);
  }

  .public-book-main {
    padding:
      calc(env(safe-area-inset-top) + 9px)
      max(8px, env(safe-area-inset-right))
      calc(env(safe-area-inset-bottom) + 9px)
      max(8px, env(safe-area-inset-left));
  }

  .public-book-viewport {
    width: calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 20px);
    height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 20px);
    min-height: 0;
    padding: 5px;
  }
}

@media (max-height: 520px) {
  .public-book-viewport {
    height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px);
  }

  .public-book-control-column {
    height: min(82px, calc(100dvh - 18px));
  }
}

.public-book-scroll {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.public-book-scroll::-webkit-scrollbar {
  width: 0;
  height: 0;
}

.public-library-drawer {
  left: 0;
  right: 0;
  bottom: 0;
  height: min(72dvh, 720px);
  transform: translate3d(0, 104%, 0);
  opacity: 1;
  visibility: hidden;
  background: rgb(207 207 207);
  transition:
    transform 720ms cubic-bezier(0.22, 0.88, 0.3, 1),
    visibility 0s 720ms;
  will-change: transform;
}

.public-library-drawer.is-open {
  transform: translate3d(0, 0, 0);
  opacity: 1;
  visibility: visible;
  transition-delay: 0s;
}

.public-library-book-row {
  display: flex;
  flex-direction: column;
  gap: clamp(14px, 2.2vw, 24px);
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: clamp(270px, 44dvh, 440px);
  padding: clamp(26px, 4vw, 54px) clamp(18px, 5vw, 76px);
  border: 0;
  background: transparent;
  text-align: center;
  transform-origin: 50% 50%;
  transition:
    transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.public-library-book-row:hover .public-library-open-book,
.public-library-book-row.is-selected .public-library-open-book {
  transform: scale(1.025);
}

.public-library-open-book {
  display: flex;
  align-items: stretch;
  width: min(500px, 72vw);
  aspect-ratio: 1.52 / 1;
  perspective: 700px;
  filter: drop-shadow(0 9px 12px rgb(0 0 0 / 0.13));
  transform-origin: 50% 50%;
  transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
}

.public-library-open-book > span {
  position: relative;
  width: 50%;
  overflow: hidden;
  background: rgb(238 238 238);
}

.public-library-open-book > span:first-child {
  transform: rotateY(3deg);
  transform-origin: right center;
}

.public-library-open-book > span:last-child {
  transform: rotateY(-3deg);
  transform-origin: left center;
}

.public-library-open-book img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.public-library-book-copy h2 {
  font-size: clamp(18px, 2.8vw, 32px);
  line-height: 1.05;
  font-weight: 400;
}

.public-library-book-copy {
  width: min(680px, 88vw);
}

.public-library-book-copy p {
  margin: 0.65rem auto 0;
  max-width: 58ch;
  font-size: clamp(12px, 1.5vw, 16px);
  line-height: 1.45;
  color: rgb(0 0 0 / 0.58);
}

.book-comment-layer {
  pointer-events: none;
  visibility: hidden;
  transition: visibility 0s 430ms;
}

.public-book-viewport.are-comments-visible .book-comment-layer {
  visibility: visible;
  transition-delay: 0s;
}

.book-comment-position {
  position: absolute;
  width: max-content;
  max-width: min(240px, calc(100vw - 64px));
  pointer-events: none;
}

.book-comment-balloon {
  position: relative;
  pointer-events: auto;
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 0;
  background: #dde2e5bf;
  color: #414a51;
  font-size: clamp(12px, 1.05vw, 14px);
  line-height: 1.55;
  letter-spacing: 0.015em;
  overflow-wrap: anywhere;
  transform: scale(0);
  transform-origin: 50% 100%;
  transition: transform 430ms cubic-bezier(.55,-.25,.7,.2);
}

.public-book-viewport.are-comments-visible .book-comment-balloon {
  transform: scale(1);
  transition: transform 680ms cubic-bezier(.2,1.45,.35,1);
}

.book-comment-position.is-below .book-comment-balloon { transform-origin: 50% 0; }
.book-comment-read {
  max-height: var(--book-comment-max-height, min(240px, 35dvh));
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
}
.book-comment-read p { margin:0; }
.book-comment-read h3 { font:inherit; font-size:1.15em; font-weight:400; margin:0 0 .6em; }

.book-comment-balloon::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -7px;
  width: 10px;
  height: 10px;
  background: inherit;
  clip-path: polygon(0 0, 100% 0, 0 100%);
  transform: translateX(-50%) rotate(-45deg);
}

.book-comment-position.is-below .book-comment-balloon::after { top: -7px; bottom: auto; transform: translateX(-50%) rotate(135deg); }

.book-comment-manage {
  pointer-events: auto;
  position: absolute;
  right: 0;
  bottom: 100%;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 14px;
  margin-bottom: 3px;
  padding: 0 6px;
  white-space: nowrap;
  background: #ffffffdb;
}

.book-comment-manage button {
  border: 0;
  background: transparent;
  color: inherit;
  padding: 6px 0;
  font: inherit;
  font-size: 10px;
  line-height: 1;
}

.book-comment-manage .book-comment-delete {
  min-width: 24px;
  font-size: 16px;
}
.book-comment-position.is-below .book-comment-manage { bottom:auto; top:100%; margin-bottom:0; margin-top:3px; }
.book-comment-manage .book-comment-move { min-width:28px; font-size:16px; cursor:grab; touch-action:none; }
.book-comment-position.is-dragging .book-comment-move { cursor:grabbing; }
.book-comment-draft-anchor { position:fixed; z-index:320; width:10px; height:10px; border:1px solid #515e68; background:#e0e5e8; border-radius:50%; transform:translate(-50%,-50%); box-shadow:0 0 0 3px #ffffffbb; pointer-events:none; }
.book-comment-action-error { position:fixed; z-index:320; bottom:20px; left:50%; transform:translateX(-50%); max-width:calc(100vw - 32px); padding:10px 14px; background:#fff; color:#a02727; font-size:12px; }

.public-book-viewport.is-comment-mode { outline: 1px dashed #a7afb6; outline-offset: -8px; cursor: crosshair; }
.book-comment-mode-indicator { position:fixed; z-index:170; top:max(84px,calc(env(safe-area-inset-top) + 70px)); left:50%; transform:translateX(-50%); width:max-content; max-width:calc(100vw - 36px); display:flex; align-items:center; gap:20px; padding:10px 14px; background:#eef1f3; color:#414a51; font-size:11px; line-height:1.45; }
.book-comment-mode-indicator button { border:0; background:transparent; color:inherit; padding:6px 0; font:inherit; }

.book-comment-draft-panel {
  position: fixed;
  left: 50%;
  z-index: 310;
  width: min(360px, calc(100vw - 32px));
  max-height: calc(100dvh - 48px);
  overflow-y: auto;
  padding: 20px;
  border-radius: 0;
  transform: translateX(-50%);
  touch-action: pan-y;
  box-shadow: 0 12px 48px rgb(45 55 65 / 0.15);
  animation: book-comment-compose 650ms cubic-bezier(.2,1.3,.35,1) both;
}

@keyframes book-comment-compose { from { transform: translateX(-50%) scale(0); } to { transform: translateX(-50%) scale(1); } }
.book-comment-draft-header { display: flex; align-items: center; justify-content: space-between; gap: 18px; margin-bottom: 14px; font-size: 10px; letter-spacing: .08em; }
.book-comment-draft-header button { padding: 8px; font-size: 12px; letter-spacing: .01em; }
.book-comment-title-input { display:block; width:100%; border:0; border-bottom:1px solid #727e8550; border-radius:0; background:transparent; padding:8px 0; margin-bottom:10px; color:inherit; font:inherit; font-size:16px; }
.book-comment-draft-panel textarea {
  display: block;
  width: 100%;
  min-height: 95px;
  max-height: 25dvh;
  resize: vertical;
  border: 0;
  border-bottom: 1px solid rgb(0 0 0 / 0.28);
  border-radius: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 16px;
  line-height: 1.5;
  user-select: text !important;
  -webkit-user-select: text !important;
  touch-action: manipulation;
}
.book-comment-color-controls { display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; font-size: 11px; }
.book-comment-color-controls label { display: flex; align-items: center; gap: 9px; }
.book-comment-color-controls input { width: 36px; height: 36px; padding: 3px; border: 1px solid currentColor; background: transparent; border-radius: 0; }
.book-comment-opacity-control { display:flex; align-items:center; gap:12px; margin-top:16px; font-size:11px; }
.book-comment-opacity-control input { min-width:60px; flex:1; accent-color:#67737c; }
.book-comment-opacity-control output { min-width:32px; text-align:right; }

.book-comment-editor-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}

.book-comment-emojis {
  display: flex;
  gap: 5px;
}

.book-comment-emojis button,
.book-comment-editor-actions > button {
  border: 0;
  padding: 9px;
  background: transparent;
  font-size: 11px;
}

.book-comment-editor-actions > button {
  padding: 9px 12px;
  font-weight: 400;
}

.book-comment-editor-actions button:disabled {
  opacity: 0.35;
}

.book-comment-editor-error {
  margin-top: 6px;
  color: rgb(132 0 0);
  font-size: 10px;
}

@media (max-width: 560px) {
  .public-library-drawer {
    height: min(78dvh, 680px);
  }

  .public-library-book-row {
    gap: 13px;
    min-height: 250px;
    padding: 24px 12px 28px;
  }

  .public-library-open-book {
    width: min(360px, 82vw);
  }

  .public-library-book-copy h2 {
    font-size: 17px;
  }

  .public-library-book-copy p {
    display: -webkit-box;
    margin-top: 5px;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    font-size: 11px;
  }

  .book-comment-balloon {
    padding: 12px 15px;
    border-radius: 0;
    font-size: 12px;
  }
}

.public-book-background-layer {
  position: absolute;
  inset: -4%;
  transform-origin: 50% 50%;
  will-change: opacity, transform, filter, clip-path;
}

.public-book-background-layer.is-current {
  animation: public-book-background-mix-in ${Xn}ms cubic-bezier(0.22, 0.82, 0.28, 1) both;
}

.public-book-background-layer.is-previous {
  animation: public-book-background-mix-out ${Xn}ms cubic-bezier(0.4, 0, 0.2, 1) both;
}

@keyframes public-book-background-mix-in {
  0% {
    opacity: 0;
    transform: scale(1.08);
    filter: blur(30px) saturate(0.88);
    clip-path: circle(0% at 50% 50%);
  }
  52% {
    opacity: 0.72;
    filter: blur(12px) saturate(1.04);
  }
  100% {
    opacity: 1;
    transform: scale(1);
    filter: blur(0) saturate(1);
    clip-path: circle(150% at 50% 50%);
  }
}

@keyframes public-book-background-mix-out {
  0% {
    opacity: 1;
    transform: scale(1);
    filter: blur(0) saturate(1);
  }
  62% {
    opacity: 1;
    transform: scale(1);
    filter: blur(0) saturate(1);
  }
  100% {
    opacity: 0;
    transform: scale(0.96);
    filter: blur(30px) saturate(0.86);
  }
}

.public-book-stage {
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  backface-visibility: hidden;
}

@keyframes public-book-blossom {
  0% { transform: scale(0); }
  48% { transform: scale(1.075); }
  66% { transform: scale(0.97); }
  80% { transform: scale(1.018); }
  91% { transform: scale(0.994); }
  100% { transform: scale(1); }
}

.public-book-meta {
  transform-origin: 50% 50%;
  will-change: transform, opacity;
  backface-visibility: hidden;
}

.public-book-meta.is-outside {
  transform: scale(0);
  opacity: 0;
}

.public-book-meta.is-visible {
  transform: scale(1);
  opacity: 1;
}

.public-book-meta.is-entering,
.public-book-meta.is-leaving {
  animation-name: public-book-blossom;
  animation-duration: ${kn}ms;
  animation-timing-function: cubic-bezier(0.22, 0.88, 0.3, 1);
  animation-fill-mode: both;
}

.public-book-meta.is-fast.is-entering,
.public-book-meta.is-fast.is-leaving {
  animation-duration: ${En}ms;
}

.public-book-meta.is-entering { animation-direction: normal; }
.public-book-meta.is-leaving {
  animation-direction: reverse;
  pointer-events: none;
}

.public-book-meta.item-title { animation-delay: 70ms; }
.public-book-meta.item-description { animation-delay: 140ms; }

.public-book-stage.is-outside {
  transform: scale(0);
  opacity: 0;
}

.public-book-stage.is-visible {
  transform: scale(1);
  opacity: 1;
}

.public-book-stage.is-entering,
.public-book-stage.is-leaving {
  animation-name: public-book-blossom;
  animation-duration: ${kn}ms;
  animation-timing-function: cubic-bezier(0.22, 0.88, 0.3, 1);
  animation-fill-mode: both;
}

.public-book-stage.is-fast.is-entering,
.public-book-stage.is-fast.is-leaving {
  animation-duration: ${En}ms;
}

.public-book-stage.is-entering {
  animation-direction: normal;
}

.public-book-stage.is-leaving {
  pointer-events: none;
  animation-direction: reverse;
}

.public-login-stage {
  opacity: 0;
  transition: opacity 220ms ease;
}

.public-login-stage.is-outside {
  opacity: 0;
  pointer-events: none;
}

.public-login-stage.is-entering,
.public-login-stage.is-visible {
  opacity: 1;
}

.public-login-stage.is-leaving {
  opacity: 1;
}

.public-nav-item,
.public-book-label {
  transform-origin: 50% 50%;
  will-change: transform, opacity, filter;
}

.public-nav-item.is-visible,
.public-book-label.is-visible {
  animation: public-nav-arrive 760ms cubic-bezier(0.22, 0.88, 0.3, 1) both;
  animation-delay: var(--public-nav-delay, 0ms);
}

.public-nav-item.is-continuing {
  transform: translate3d(0, 0, 0) scale(1);
  opacity: 1;
  filter: blur(0);
}

.public-nav-item.is-leaving,
.public-book-label.is-leaving {
  animation: elastic-center-scale 720ms cubic-bezier(0.22, 0.88, 0.3, 1) reverse both;
  animation-delay: var(--public-nav-exit-delay, 0ms);
  pointer-events: none;
}

.public-nav-item.is-outside,
.public-book-label.is-outside {
  transform: translate3d(0, -72px, 0) scale(0);
  opacity: 0;
  filter: blur(8px);
  pointer-events: none;
}

@keyframes public-nav-arrive {
  0% { transform: translate3d(0, -72px, 0) scale(0); opacity: 0; filter: blur(8px); }
  58% { transform: translate3d(0, 7px, 0) scale(1.12); opacity: 1; filter: blur(0); }
  76% { transform: translate3d(0, -3px, 0) scale(0.94); }
  90% { transform: translate3d(0, 1px, 0) scale(1.025); }
  100% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; filter: blur(0); }
}

@media (prefers-reduced-motion: reduce) {
  .public-book-stage.is-entering,
  .public-book-stage.is-leaving,
  .public-book-meta.is-entering,
  .public-book-meta.is-leaving,
  .public-login-stage.is-entering,
  .public-login-stage.is-leaving,
  .public-nav-item,
  .public-book-label {
    animation-duration: 1ms;
  }
}

.public-route-message {
  transform-origin: center;
  will-change: scale;
}

.public-route-message.is-outside {
  scale: 0;
  pointer-events: none;
}

.public-route-message.is-visible {
  animation: public-route-message-enter 760ms cubic-bezier(.22,.88,.3,1) both;
}

.public-route-message.is-leaving {
  animation: public-route-message-leave 760ms cubic-bezier(.22,.88,.3,1) both;
  pointer-events: none;
}

@keyframes public-route-message-enter {
  0% { scale: 0; }
  48% { scale: 1.075; }
  66% { scale: .97; }
  80% { scale: 1.018; }
  91% { scale: .994; }
  100% { scale: 1; }
}

@keyframes public-route-message-leave {
  0% { scale: 1; }
  9% { scale: .994; }
  20% { scale: 1.018; }
  34% { scale: .97; }
  52% { scale: 1.075; }
  100% { scale: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .public-route-message.is-visible,
  .public-route-message.is-leaving { animation-duration: 1ms; }
}

.public-login-scramble {
  display: inline-flex;
  width: 5ch;
  justify-content: center;
  white-space: pre;
  letter-spacing: 0;
}

@media (prefers-reduced-motion: reduce) {
  .public-book-background-layer.is-current,
  .public-book-background-layer.is-previous {
    animation-duration: 1ms;
  }
}


`;function xn(o){return o instanceof Error?o.message:"Unable to load the books."}function Qe(o){return new Promise(n=>{window.setTimeout(n,o)})}function Cr(){return new Promise(o=>{window.requestAnimationFrame(()=>o())})}function ni(o){const n=i=>Number.isFinite(i)?Math.min(255,Math.max(0,Math.round(i??255))):255;return`rgb(${n(o?.background_r)} ${n(o?.background_g)} ${n(o?.background_b)})`}function ri(o){return new Promise(n=>{const i=new Image;let s=!1;const d=()=>{s||(s=!0,window.clearTimeout(p),n())},p=window.setTimeout(d,5e3);i.onload=()=>{if(typeof i.decode=="function"){i.decode().catch(()=>{}).finally(d);return}d()},i.onerror=d,i.decoding="async",i.src=o})}async function Pr(o,n=0){const i=Math.min(Math.max(0,Math.floor(n)),Math.max(0,o.length-1)),s=[i-1,i,i+1,i+2].filter(f=>f>=0&&f<o.length),d=[...new Set(s)].map(f=>o[f]);let p=0;await Promise.all(Array.from({length:Math.min(2,d.length)},async()=>{for(;p<d.length;){const f=d[p++];await ri(f.public_url)}}))}function oi({navigationMode:o="sketches",initialSlug:n,onBack:i,onLogin:s,onThreeD:d,onBookChange:p}){const{isAdmin:f}=Kr(),{settings:M}=Gr(),y=Zr(),v=M.menu_items.find(a=>a.id==="sketches"),[P]=e.useState(()=>{const a=window.sessionStorage.getItem("gstudios:nav-continuity")==="models-to-library";return a&&window.sessionStorage.removeItem("gstudios:nav-continuity"),a}),[w,C]=e.useState([]),[g,z]=e.useState(null),[T,D]=e.useState([]),[R,B]=e.useState([]),[W,me]=e.useState(!1),[ne,N]=e.useState({}),G=e.useRef(ne);G.current=ne;const[ke,fe]=e.useState(new Set),re=e.useRef(null),[he,Y]=e.useState(!0),[ee,A]=e.useState(!1),[Q,pe]=e.useState(null),[ze,be]=e.useState(null),[le,Z]=e.useState(0),[m,_]=e.useState(!1),[I,oe]=e.useState(!1),[ue,l]=e.useState("outside"),[x,F]=e.useState(P),[de,ie]=e.useState("library"),[q,U]=e.useState("outside"),[tt,Ae]=e.useState(!1),[dt,Ue]=e.useState(0),[X,ge]=e.useState(!1),[Ft,Te]=e.useState(!1),[nt,$t]=e.useState(null),[Zt,Xt]=e.useState(null),V=e.useRef(!0),J=e.useRef(!1),K=e.useRef(null),ft=e.useRef(null),gt=e.useRef(null),wt=e.useRef(!1),pt=e.useRef(Jr()),[Jt]=e.useState(()=>$o(pt.current)),Ee=e.useRef(Jt),xt=e.useRef(new Map),jt=e.useRef(null),je=e.useRef(null),ae=e.useRef(null),_t=e.useRef(n),Ke=e.useRef(null),_e=e.useRef(null),Qt=e.useRef(0),vt=e.useRef("rgb(255 255 255)"),$=e.useRef(null),Me=e.useRef(null),ve=e.useRef(null),Be=e.useRef(new Set),mt=e.useRef(null),[yt,kt]=e.useState([{id:0,color:vt.current}]),j=e.useMemo(()=>w.find(a=>a.id===g)??null,[w,g]);e.useEffect(()=>{f||me(!1)},[f]),e.useEffect(()=>{!j||T.length===0||N(a=>({...a,[j.id]:{cover:T[0]?{src:T[0].public_url,fallback:T[0].public_url}:null,lastPage:T[T.length-1]?{src:T[T.length-1].public_url,fallback:T[T.length-1].public_url}:null}}))},[T,j]);const Ge=e.useCallback(a=>{fe(h=>h.has(a)?h:new Set([...h,a])),!(G.current[a]||Be.current.has(a))&&(Be.current.add(a),pn(a).then(h=>{if(!V.current)return;xt.current.set(a,h);const k=h[0],E=h[h.length-1],O={cover:k?{src:k.public_url,fallback:k.public_url}:null,lastPage:E?{src:E.public_url,fallback:E.public_url}:null};G.current={...G.current,[a]:O},N(se=>({...se,[a]:O}))}).catch(()=>{}).finally(()=>{Be.current.delete(a)}))},[]);e.useEffect(()=>{if(!m||I){fe(new Set);return}const a=re.current;if(!a)return;if(typeof IntersectionObserver!="function"){w.slice(0,3).forEach(k=>Ge(k.id));return}const h=new IntersectionObserver(k=>{k.forEach(E=>{E.isIntersecting&&Ge(E.target.dataset.previewBookId)})},{root:a,rootMargin:"180px 0px"});return a.querySelectorAll("[data-preview-book-id]").forEach(k=>h.observe(k)),()=>h.disconnect()},[m,I,w,Ge]),e.useEffect(()=>{o!=="sketches"||!j||q!=="visible"||[-1,1].forEach(a=>{const h=An(w,j.id,a);h&&Ge(h.id)})},[w,o,Ge,j,q]),e.useEffect(()=>{const a=ni(j);if(a===vt.current)return;vt.current=a;const h={id:++Qt.current,color:a};kt(k=>[k[k.length-1],h]),$.current&&window.clearTimeout($.current),$.current=window.setTimeout(()=>{kt(k=>k.slice(-1)),$.current=null},Xn)},[j,j?.background_b,j?.background_g,j?.background_r]);const rt=e.useCallback(a=>{if(Me.current===a)return Promise.resolve();const h=ve.current;return h&&h.finish(),new Promise(k=>{let E=!1;const O=()=>{E||(E=!0,window.clearTimeout(se),ve.current?.finish===O&&(ve.current=null),k())},se=window.setTimeout(O,ti);ve.current={bookId:a,finish:O,timeout:se}})},[]),Bt=e.useCallback(a=>{Me.current=a;const h=ve.current;h?.bookId===a&&h.finish()},[]);e.useEffect(()=>{K.current=g},[g]),e.useEffect(()=>{j&&ar({eventName:"book_open",targetType:"book",targetId:j.slug})},[j]);const Ve=e.useCallback(()=>{_e.current&&(window.clearTimeout(_e.current),_e.current=null)},[]),ot=e.useCallback((a=!1)=>{Ve();const h=a?Sr:Lr,k=a?En:kn;Ae(a),U("outside"),_e.current=window.setTimeout(()=>{V.current&&(U("entering"),_e.current=window.setTimeout(()=>{V.current&&(U("visible"),Ae(!1),Xt(Ke.current),Ke.current=null,_e.current=null)},k+Vn))},h)},[Ve]);e.useEffect(()=>{V.current=!0;const a=window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>{V.current&&F(!0)})});return()=>{V.current=!1,je.current?.abort(),window.cancelAnimationFrame(a),_e.current&&window.clearTimeout(_e.current),$.current&&window.clearTimeout($.current),ve.current&&(window.clearTimeout(ve.current.timeout),ve.current.finish())}},[]),e.useEffect(()=>{let a=!0;return(async()=>{Y(!0),pe(null);try{const k=await Qr();if(!a)return;C(k),be(null),k.some(E=>E.id===K.current)||(z(null),K.current=null,D([]))}catch(k){if(a){const E=eo();C([E]),K.current!==E.id&&(z(null),K.current=null,D([])),be(`${xn(k)} Stai sfogliando il quaderno incluso nel sito, in sola lettura.`)}}finally{a&&Y(!1)}})(),()=>{a=!1}},[le]);const it=e.useCallback(async a=>{try{return await dr(a)}catch{return be("Il libro è disponibile, ma i commenti non sono raggiungibili. Puoi riprovare la connessione."),[]}},[]);e.useEffect(()=>{if(!g||mn(g))return;let a=!0,h=0;const k=E=>{const O=E.detail?.bookId;if(O&&O!==g)return;const se=++h;dr(g).then(we=>{a&&se===h&&K.current===g&&B(we)}).catch(()=>{a&&be("Le modifiche ai commenti sono salvate, ma non è stato possibile aggiornare l’anteprima. Riprova la connessione.")})};return window.addEventListener("book-comments-changed",k),()=>{a=!1,window.removeEventListener("book-comments-changed",k)}},[g]);const ht=e.useCallback(async a=>{if(!wt.current){wt.current=!0,A(!0),pe(null);try{const[h,k]=await Promise.all([pn(a.id),it(a.id)]),E=zn(Ee.current,a.slug,h.length),O=E.page;if(await Pr(h,O),!V.current)return;Me.current=null;const se=rt(a.id);if(ut.flushSync(()=>{Ae(!1),U("outside"),z(a.id),K.current=a.id,D(h),B(k),Ue(O)}),Pt(a.slug,O),xt.current.set(a.id,h),Ke.current=o==="sketches"&&E.autoOpen?a.id:null,A(!1),await se,!V.current)return;ot()}catch(h){V.current&&(pe(xn(h)),A(!1))}finally{wt.current=!1}}},[it,o,ot,rt]),Ze=e.useCallback(async(a,h,k)=>{if(V.current){if(J.current){if(ae.current===a.id){_(!1);return}ft.current={book:a,updateRoute:h},je.current?.abort(),_(!1);return}if(K.current===a.id){_(!1);return}if(J.current=!0,ge(!0),A(!0),_(!1),pe(null),be(null),Xt(null),o==="sketches"&&K.current){const E=new AbortController;je.current=E,ae.current=a.id;try{const[O,se]=await Promise.all([pn(a.id),it(a.id)]),we=zn(Ee.current,a.slug,O.length);if(await Go(O,we.page,E.signal),!V.current||E.signal.aborted)return;const Wt=w.findIndex(Rt=>Rt.id===K.current),H=w.findIndex(Rt=>Rt.id===a.id),nn=k??(H<Wt?-1:1);Me.current=null;const Cn=rt(a.id),rn=()=>{ve.current?.bookId===a.id&&ve.current.finish()};E.signal.addEventListener("abort",rn,{once:!0}),ut.flushSync(()=>$t({book:a,pages:O,comments:se,page:we.page,autoOpen:we.autoOpen,direction:nn}));try{await Cn}finally{E.signal.removeEventListener("abort",rn)}if(!V.current||E.signal.aborted)return;if(Me.current!==a.id)throw new Error("Il libro sta ancora preparando le immagini. Riprova: il libro corrente resta aperto.");if(!await jt.current?.commit(nn)||!V.current||E.signal.aborted)return;ut.flushSync(()=>{K.current=a.id,z(a.id),D(O),B(se),Ue(we.page),U("visible"),Ae(!1),$t(null),A(!1)}),xt.current.set(a.id,O),Ee.current=kr(Ee.current,a.slug,we.page),pt.current={slug:a.slug,pageIndex:we.page},Pt(a.slug,we.page),h&&p?.(a.slug),Xt(we.autoOpen?a.id:null)}catch(O){V.current&&!E.signal.aborted&&be(xn(O))}finally{if(V.current&&K.current!==a.id&&(await jt.current?.reset(),$t(null)),E.abort(),je.current===E&&(je.current=null,ae.current=null),J.current=!1,V.current){ge(!1),A(!1);const O=ft.current;ft.current=null,O&&O.book.id!==K.current&&window.setTimeout(()=>gt.current?.(O.book,O.updateRoute),24)}}return}try{Ve(),Ae(!0),U("leaving");const E=pn(a.id).then(async H=>(await Pr(H),H)),O=it(a.id),[se,we]=await Promise.all([E,O,Qe(Rr)]);if(!V.current)return;Me.current=null;const Wt=rt(a.id);if(ut.flushSync(()=>{Ae(!0),U("outside"),z(a.id),K.current=a.id,D(se),B(we),Ue(0),A(!1)}),pt.current={slug:a.slug,pageIndex:0},Pt(a.slug,0),h&&p?.(a.slug),await Cr(),await Cr(),await Wt,await Qe(Sr),!V.current)return;U("entering"),await Qe(Rr),V.current&&(U("visible"),Ae(!1))}catch(E){V.current&&(pe(xn(E)),A(!1),Ae(!1),U("visible"))}finally{if(J.current=!1,V.current){ge(!1);const E=ft.current;ft.current=null,E&&E.book.id!==K.current&&window.setTimeout(()=>{gt.current?.(E.book,E.updateRoute)},24)}}}},[Ve,w,it,o,p,rt]);e.useEffect(()=>{gt.current=(a,h)=>{Ze(a,h)}},[Ze]),e.useEffect(()=>{if(he||w.length===0)return;const a=_t.current!==n;_t.current=n;const h=n?w.find(k=>k.slug===n):null;if(!g){const k=w.find(se=>se.is_featured),E=w.find(se=>se.slug===pt.current?.slug),O=h??E??k??w[0];ht(O);return}h&&h.id!==g&&a&&Ze(h,!1)},[w,n,ht,he,g,Ze]);const at=e.useCallback(async()=>{!I||J.current||(J.current=!0,ge(!0),l("leaving"),await Qe(Mt),V.current&&(oe(!1),l("outside"),ot(),await Qe(ei),J.current=!1,V.current&&ge(!1)))},[I,ot]);e.useEffect(()=>{const a=h=>{if(h.key==="Escape"){if(I){at();return}_(!1)}};return window.addEventListener("keydown",a),()=>{window.removeEventListener("keydown",a)}},[at,I]);const en=async()=>{if(!J.current){if(_(!1),I){await at();return}J.current=!0,ge(!0),Or(),!(j&&(Ve(),U("leaving"),await Qe(Mt),!V.current))&&(oe(!0),l("outside"),window.requestAnimationFrame(()=>{window.requestAnimationFrame(()=>{V.current&&l("entering")})}),await Qe(Mt),J.current=!1,V.current&&(l("visible"),ge(!1)))}},Se=async()=>{if(I){await at();return}if(J.current&&o==="sketches"&&je.current){je.current.abort(),i();return}J.current||(J.current=!0,ge(!0),_(!1),F(!1),Ve(),U("leaving"),j&&Pt(j.slug,dt),o==="legacy"&&(window.sessionStorage.setItem(sr,"true"),window.sessionStorage.removeItem("revealDone"),window.sessionStorage.setItem(cr,"true"),window.sessionStorage.removeItem("returnFromExample")),await Qe(Mt),V.current&&i())},Nt=async()=>{!I||J.current||(J.current=!0,ge(!0),_(!1),F(!1),l("leaving"),j&&Pt(j.slug,dt),window.sessionStorage.setItem(sr,"true"),window.sessionStorage.setItem(cr,"true"),window.sessionStorage.removeItem("revealDone"),window.sessionStorage.removeItem("returnFromExample"),await Qe(Mt),V.current&&i())},Et=async()=>{if(J.current)return;ie("models"),J.current=!0,ge(!0),_(!1),I?l("leaving"):(Ve(),U("leaving")),j&&Pt(j.slug,dt);const a=Dn().catch(()=>null);await Promise.all([Qe(Mt),a]),V.current&&d()},Ot=a=>{Ze(a,!0)},st=e.useCallback(async a=>{if(!j||!f)throw new Error("Administrator login required.");const h=await ro({title:a.title,bookId:j.id,bookPageId:a.bookPageId,body:a.body,anchorX:a.anchorX,anchorY:a.anchorY,backgroundColor:a.backgroundColor,textColor:a.textColor,backgroundOpacity:a.backgroundOpacity,fontSize:a.fontSize,richContent:a.richContent});V.current&&K.current===j.id&&B(k=>[...k.filter(E=>E.id!==h.id),h])},[f,j]),Vt=e.useCallback(async(a,h)=>{if(!f||!j)throw new Error("Administrator login required.");const k=await oo(a,h);V.current&&K.current===j.id&&B(E=>{const O=E.filter(se=>se.id!==k.id);return k.is_visible?[...O,k]:O})},[f,j]),Sn=e.useCallback(async a=>{if(!f)throw new Error("Administrator login required.");await io(a),B(h=>h.filter(k=>k.id!==a))},[f]),Rn=e.useCallback((a,h)=>{if(a!==K.current)return;const k=w.find(E=>E.id===a);if(k&&(Ue(h),k)){if(mt.current?.bookId===k.id&&mt.current.pageIndex===h)return;mt.current={bookId:k.id,pageIndex:h},Ee.current=kr(Ee.current,k.slug,h),pt.current={slug:k.slug,pageIndex:h},Pt(k.slug,h),ar({eventName:"book_page_view",targetType:"book_page",targetId:`${k.slug}:${h}`,valueInt:h})}},[w]),Yt=`${q==="entering"?"is-entering":q==="visible"?"is-visible":q==="leaving"?"is-leaving":"is-outside"}${tt?" is-fast":""}`,tn=ue==="entering"?"is-entering":ue==="visible"?"is-visible":ue==="leaving"?"is-leaving":"is-outside",St=x?P?"is-continuing":"is-visible":X||Ft?"is-leaving":"is-outside",Lt=x?"is-visible":X?"is-leaving":"is-outside",bt=a=>{const h=xt.current.get(a.id),k=zn(Ee.current,a.slug,h?.length??0),E=k.page===0?0:k.page%2===0?k.page-1:k.page,O=h?h.slice(E,E+(k.page===0?1:2)).map(se=>se.public_url):ne[a.id]?.cover?[ne[a.id].cover.src]:[];return{book:a,previewUrls:O,edgeUrl:h?.[k.page]?.public_url||ne[a.id]?.cover?.src}},qt=(a,h,k,E,O,se=!1)=>c.jsx(Fo,{book:a,pages:h,comments:k,commentMode:W,canManageComments:f&&!mn(a.id),initialPage:E,autoOpenOnActivate:se,controlsActive:a.id===g,onList:()=>_(we=>!we),listExpanded:m,listControls:"public-book-library",listLabel:M.sketches_book_list_label||"Book List",bookMotionClassName:O,onBookPageChange:Rn,onReady:Bt,onCreateComment:st,onUpdateComment:Vt,onDeleteComment:Sn});return c.jsxs("div",{className:`public-book-shell ${o==="sketches"?"is-sketches":""} fixed inset-x-0 top-0 z-[90] isolate overflow-hidden bg-white text-black`,style:{backgroundColor:yt[0]?.color??"rgb(255 255 255)"},children:[c.jsx("style",{children:zr}),c.jsx("div",{className:"pointer-events-none fixed inset-0 z-0 overflow-hidden","aria-hidden":"true",children:yt.map((a,h)=>c.jsx("div",{className:`public-book-background-layer ${h===yt.length-1?"is-current":"is-previous"}`,style:{backgroundColor:a.color}},a.id))}),o==="sketches"&&c.jsxs(co,{section:"sketches",title:v?.label??"SKETCHES",onIndex:()=>void Se(),onList:!j||T.length===0?()=>_(a=>!a):void 0,listExpanded:m,listControls:"public-book-library",listLabel:M.sketches_book_list_label||"Book List",children:[f&&c.jsxs(c.Fragment,{children:[j&&!mn(j.id)&&c.jsx("button",{type:"button",onClick:()=>me(a=>!a),"aria-label":"Annota le pagine","aria-pressed":W,children:"✎"}),c.jsx("button",{type:"button",className:"sketches-admin",onClick:s,"aria-label":"Gestisci libri",children:"edit"})]}),y.editing&&c.jsx("input",{className:"section-title-input","aria-label":"Testo Book List",value:y.draft.sketches_book_list_label??"Book List",onChange:a=>y.update({sketches_book_list_label:a.target.value})})]}),W&&f&&j&&!mn(j.id)&&c.jsxs("aside",{"data-book-comment-ui":"true","data-blossom":!0,className:"book-comment-mode-indicator blossom",role:"status",children:[c.jsx("span",{children:"tocca la pagina per aggiungere un commento"}),c.jsx("button",{type:"button",onClick:()=>me(!1),children:"fine"})]}),o==="legacy"&&c.jsxs("div",{className:`public-book-nav fixed ${I?"z-[190]":"z-[170]"}`,children:[c.jsx("div",{className:`public-nav-item ${St}`,style:{"--public-nav-delay":"0ms","--public-nav-exit-delay":"180ms"},children:c.jsx("button",{type:"button",onClick:()=>void(I?Nt():Se()),disabled:X,"data-analytics-event":"navigation_click","data-analytics-type":"navigation","data-analytics-id":"navigate",className:"public-book-control-column disabled:pointer-events-none disabled:opacity-40","aria-label":"Navigate",children:c.jsx("span",{children:"NAVIGATE"})})}),c.jsx("div",{className:`public-nav-item ${St}`,style:{"--public-nav-delay":"70ms","--public-nav-exit-delay":"120ms"},children:c.jsxs("button",{type:"button",onClick:()=>{if(ie("library"),I){at();return}_(a=>!a)},disabled:X,"data-analytics-event":"navigation_click","data-analytics-type":"navigation","data-analytics-id":"library",className:`public-book-control-column disabled:pointer-events-none disabled:opacity-40 ${!I&&m&&de==="library"?"is-active":""}`,"aria-label":"Choose a book","aria-expanded":m,"aria-controls":"public-book-library",children:[c.jsx("span",{children:"LIBRARY"}),c.jsx("i",{"aria-hidden":"true",className:`public-book-library-plus ${x&&!I&&de==="library"?"is-visible":"is-hidden"}`,children:"+"})]})}),c.jsx("div",{className:`public-nav-item ${St}`,style:{"--public-nav-delay":"140ms","--public-nav-exit-delay":"60ms"},children:c.jsx("button",{type:"button",onClick:()=>void en(),disabled:X,"data-analytics-event":"navigation_click","data-analytics-type":"navigation","data-analytics-id":"login",className:`public-book-control-column disabled:pointer-events-none disabled:opacity-40 ${I?"is-active":""}`,"aria-expanded":I,"aria-label":"Login",children:c.jsx("span",{children:c.jsx(Zo,{text:"LOGIN"})})})}),c.jsx("div",{className:`public-nav-item ${St}`,style:{"--public-nav-delay":"210ms","--public-nav-exit-delay":"0ms"},children:c.jsx("button",{type:"button",onClick:()=>void Et(),onPointerEnter:()=>void Dn(),onFocus:()=>void Dn(),disabled:X,"data-analytics-event":"model_open","data-analytics-type":"model","data-analytics-id":"models",className:`public-book-control-column disabled:pointer-events-none disabled:opacity-40 ${!I&&de==="models"?"is-active":""}`,children:c.jsx("span",{children:"MODELS"})})}),f&&!I&&c.jsx("div",{className:`public-nav-item ${St}`,style:{"--public-nav-delay":"280ms","--public-nav-exit-delay":"0ms"},children:c.jsx("button",{type:"button",onClick:()=>me(a=>!a),disabled:X||I,"data-analytics-event":"navigation_click","data-analytics-type":"interface","data-analytics-id":"comment-mode",className:`public-book-control-column disabled:pointer-events-none disabled:opacity-40 ${W?"is-active":""}`,"aria-pressed":W,"aria-label":"Comment on book pages",children:c.jsx("span",{children:"COMMENT"})})})]}),c.jsx(Ko,{id:"public-book-library",open:m&&!I,loading:he,scrollRef:re,variant:o==="sketches"?"notebook":"legacy",analytics:!0,books:w.map(a=>({id:a.id,title:a.title,description:a.description,analyticsId:a.slug,preview:m&&ke.has(a.id)?ne[a.id]:void 0})),selectedId:g,onClose:()=>_(!1),onSelect:a=>{const h=w.find(k=>k.id===a);h&&Ot(h)}}),c.jsx("main",{className:"public-book-main relative z-10 flex h-full w-full items-center justify-center overflow-hidden",children:he||ee&&!j?c.jsx("div",{"data-blossom":!0,className:`public-route-message ${Lt}`,children:"..."},"books-loading"):Q?c.jsxs("div",{"data-blossom":!0,className:`public-route-message mx-6 max-w-lg rounded-[28px] border border-red-700 p-5 text-center text-red-700 ${Lt}`,children:[c.jsx("p",{role:"alert",children:Q}),c.jsx("button",{type:"button",className:"mt-4",onClick:()=>{z(null),K.current=null,Z(a=>a+1)},children:"Retry"})]},"books-error"):w.length===0?c.jsx("div",{"data-blossom":!0,className:`public-route-message mx-6 max-w-lg rounded-[28px] border border-black/20 p-6 text-center leading-relaxed ${Lt}`,children:"No books are public yet."},"books-empty"):j?c.jsx("div",{className:"h-full w-full",children:c.jsx("div",{className:`public-book-surface flex h-full w-full items-center justify-center ${I?"is-login-muted":""}`,children:o==="sketches"?c.jsx(Uo,{ref:jt,active:bt(j),previous:(()=>{const a=An(w,j.id,-1);return a?bt(a):null})(),next:(()=>{const a=An(w,j.id,1);return a?bt(a):null})(),disabled:I||m||W||X||q!=="visible",locked:X,incoming:nt?{choice:bt(nt.book),direction:nt.direction,content:qt(nt.book,nt.pages,nt.comments,nt.page,"is-visible")}:null,onSelect:(a,h)=>void Ze(a,!0,h),children:qt(j,T,R,dt,Yt,Zt===j.id&&!X&&!m&&!I&&!W)}):qt(j,T,R,dt,Yt)})}):null}),ze&&!I&&c.jsxs("div",{className:"public-book-service-notice",role:"status",children:[c.jsx("p",{children:ze}),c.jsx("button",{type:"button",disabled:he||ee,onClick:()=>Z(a=>a+1),children:he?c.jsx(Ir,{label:"Connecting"}):"Retry"})]}),I&&c.jsx("div",{className:`public-login-stage fixed inset-0 z-[180] overflow-hidden bg-white ${tn}`,"aria-hidden":ue==="outside"||ue==="leaving",children:c.jsx(e.Suspense,{fallback:null,children:c.jsx(Jo,{embedded:!0,surfaceReady:ue==="entering"||ue==="visible",onBack:()=>void at(),onNavigate:()=>void Nt(),onLibrary:()=>void at(),onModels:()=>void Et()})})})]})}const pi=Object.freeze(Object.defineProperty({__proto__:null,default:oi,libraryStyles:zr},Symbol.toStringTag,{value:"Module"}));export{Ko as B,pi as P,Uo as a,zn as b,Fo as c,zr as l,Go as p};
