import{d as c,r as m,eP as y}from"./index.source-CHAQPQQG.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["rect",{width:"18",height:"14",x:"3",y:"5",rx:"2",ry:"2",key:"12ruh7"}],["path",{d:"M7 15h4M15 15h2M7 11h2M13 11h4",key:"1ueiar"}]],L=c("Captions",k);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=[["path",{d:"m12 14 4-4",key:"9kzdfg"}],["path",{d:"M3.34 19a10 10 0 1 1 17.32 0",key:"19p75a"}]],V=c("Gauge",M);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const g=[["path",{d:"M8 3H5a2 2 0 0 0-2 2v3",key:"1dcmit"}],["path",{d:"M21 8V5a2 2 0 0 0-2-2h-3",key:"1e4gt3"}],["path",{d:"M3 16v3a2 2 0 0 0 2 2h3",key:"wsl5sc"}],["path",{d:"M16 21h3a2 2 0 0 0 2-2v-3",key:"18trek"}]],z=c("Maximize",g);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const _=[["path",{d:"M8 3v3a2 2 0 0 1-2 2H3",key:"hohbtr"}],["path",{d:"M21 8h-3a2 2 0 0 1-2-2V3",key:"5jw1f3"}],["path",{d:"M3 16h3a2 2 0 0 1 2 2v3",key:"198tvr"}],["path",{d:"M16 21v-3a2 2 0 0 1 2-2h3",key:"ph8mxp"}]],$=c("Minimize",_);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["path",{d:"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",key:"uqj9uw"}],["path",{d:"M16 9a5 5 0 0 1 0 6",key:"1q6k2b"}],["path",{d:"M19.364 18.364a9 9 0 0 0 0-12.728",key:"ijwkga"}]],j=c("Volume2",b);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const w=[["path",{d:"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",key:"uqj9uw"}],["line",{x1:"22",x2:"16",y1:"9",y2:"15",key:"1ewh16"}],["line",{x1:"16",x2:"22",y1:"9",y2:"15",key:"5ykzw1"}]],S=c("VolumeX",w),h=(t,e,i,s="0")=>Number(t)*3600+Number(e)*60+Number(i)+Number(s.padEnd(3,"0").slice(0,3))/1e3;function v(t){const e=[],i=t.replace(/^﻿/,"").replace(/\r/g,"").split(/\n{2,}/),s=/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;for(const o of i){const n=o.split(`
`),r=n.findIndex(p=>s.test(p));if(r<0)continue;const a=n[r].match(s),l=n.slice(r+1).join(`
`).replace(/<\/?(?:i|b|u|font|c|v)[^>]*>/gi,"").replace(/\{\\[^}]*\}/g,"").trim();l&&e.push({start:h(a[1]||"0",a[2],a[3],a[4]),end:h(a[5]||"0",a[6],a[7],a[8]),text:l})}return e}function N(t){const e=[];let i=null,s=!1;for(const o of t.replace(/^﻿/,"").split(/\r?\n/)){const n=o.trim();if(/^\[events\]/i.test(n)){s=!0;continue}if(/^\[/.test(n)){s=!1;continue}if(!s)continue;if(/^format:/i.test(n)){i=n.slice(7).split(",").map(d=>d.trim().toLowerCase());continue}if(!/^dialogue:/i.test(n)||!i)continue;const r=n.slice(9).split(","),a=i.indexOf("text"),l=[...r.slice(0,a),r.slice(a).join(",")],p=d=>(l[i.indexOf(d)]||"").trim(),x=d=>{const u=d.match(/(\d+):(\d{2}):(\d{2})[.:](\d{1,3})/);return u?h(u[1],u[2],u[3],u[4].padEnd(2,"0")+"0"):0},f=p("text").replace(/\{[^}]*\}/g,"").replace(/\\N/gi,`
`).replace(/\\h/g," ").trim();!f||/^m\s+-?\d/.test(f)||e.push({start:x(p("start")),end:x(p("end")),text:f})}return e.sort((o,n)=>o.start-n.start)}function A(t,e=""){return/\.(ass|ssa)$/i.test(e)||/^\s*\[script info\]/i.test(t)?N(t):v(t)}function C(t,e,i){const s=e-i;return t.filter(o=>o.start<=s&&o.end>=s)}const H=(t,e)=>/(^|[._\-\s[(])(ar|ara|arabic|عربي)([._\-\s\])]|$)/i.test(t)?"ar":/(^|[._\-\s[(])(en|eng|english)([._\-\s\])]|$)/i.test(t)?"en":/[؀-ۿ]/.test(e.slice(0,4e3))?"ar":"en",P=["2px 0 0 #000","-2px 0 0 #000","0 2px 0 #000","0 -2px 0 #000","1.73px 1px 0 #000","-1.73px 1px 0 #000","1.73px -1px 0 #000","-1.73px -1px 0 #000","1px 1.73px 0 #000","-1px 1.73px 0 #000","1px -1.73px 0 #000","-1px -1.73px 0 #000","0 2px 6px rgba(0,0,0,0.85)"].join(", ");function I(t){const e=m.useRef(t);e.current=t,m.useEffect(()=>{const i=s=>{var r,a;const o=(r=s==null?void 0:s.detail)==null?void 0:r.key;if(!o)return;const n=(a=e.current)==null?void 0:a[o];n&&n(s.detail.value)};return window.addEventListener(y,i),()=>window.removeEventListener(y,i)},[])}export{L as C,V as G,$ as M,P as S,S as V,C as a,j as b,z as c,H as g,A as p,I as u};
