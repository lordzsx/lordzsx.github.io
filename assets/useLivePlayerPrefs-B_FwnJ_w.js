import{aB as r,r as y,eb as k}from"./index.source-C93XOZt3.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const m=[["rect",{width:"18",height:"14",x:"3",y:"5",rx:"2",ry:"2",key:"12ruh7"}],["path",{d:"M7 15h4M15 15h2M7 11h2M13 11h4",key:"1ueiar"}]],L=r("Captions",m);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const g=[["path",{d:"m12 14 4-4",key:"9kzdfg"}],["path",{d:"M3.34 19a10 10 0 1 1 17.32 0",key:"19p75a"}]],V=r("Gauge",g);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const _=[["path",{d:"M8 3H5a2 2 0 0 0-2 2v3",key:"1dcmit"}],["path",{d:"M21 8V5a2 2 0 0 0-2-2h-3",key:"1e4gt3"}],["path",{d:"M3 16v3a2 2 0 0 0 2 2h3",key:"wsl5sc"}],["path",{d:"M16 21h3a2 2 0 0 0 2-2v-3",key:"18trek"}]],j=r("Maximize",_);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=[["path",{d:"M8 3v3a2 2 0 0 1-2 2H3",key:"hohbtr"}],["path",{d:"M21 8h-3a2 2 0 0 1-2-2V3",key:"5jw1f3"}],["path",{d:"M3 16h3a2 2 0 0 1 2 2v3",key:"198tvr"}],["path",{d:"M16 21v-3a2 2 0 0 1 2-2h3",key:"ph8mxp"}]],z=r("Minimize",M);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["polygon",{points:"19 20 9 12 19 4 19 20",key:"o2sva"}],["line",{x1:"5",x2:"5",y1:"19",y2:"5",key:"1ocqjk"}]],A=r("SkipBack",b);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const w=[["polygon",{points:"5 4 15 12 5 20 5 4",key:"16p6eg"}],["line",{x1:"19",x2:"19",y1:"5",y2:"19",key:"futhcm"}]],C=r("SkipForward",w);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const N=[["path",{d:"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",key:"uqj9uw"}],["path",{d:"M16 9a5 5 0 0 1 0 6",key:"1q6k2b"}],["path",{d:"M19.364 18.364a9 9 0 0 0 0-12.728",key:"ijwkga"}]],H=r("Volume2",N);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v=[["path",{d:"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",key:"uqj9uw"}],["line",{x1:"22",x2:"16",y1:"9",y2:"15",key:"1ewh16"}],["line",{x1:"16",x2:"22",y1:"9",y2:"15",key:"5ykzw1"}]],q=r("VolumeX",v),f=(t,e,i,s="0")=>Number(t)*3600+Number(e)*60+Number(i)+Number(s.padEnd(3,"0").slice(0,3))/1e3;function E(t){const e=[],i=t.replace(/^﻿/,"").replace(/\r/g,"").split(/\n{2,}/),s=/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;for(const a of i){const n=a.split(`
`),c=n.findIndex(p=>s.test(p));if(c<0)continue;const o=n[c].match(s),l=n.slice(c+1).join(`
`).replace(/<\/?(?:i|b|u|font|c|v)[^>]*>/gi,"").replace(/\{\\[^}]*\}/g,"").trim();l&&e.push({start:f(o[1]||"0",o[2],o[3],o[4]),end:f(o[5]||"0",o[6],o[7],o[8]),text:l})}return e}function S(t){const e=[];let i=null,s=!1;for(const a of t.replace(/^﻿/,"").split(/\r?\n/)){const n=a.trim();if(/^\[events\]/i.test(n)){s=!0;continue}if(/^\[/.test(n)){s=!1;continue}if(!s)continue;if(/^format:/i.test(n)){i=n.slice(7).split(",").map(d=>d.trim().toLowerCase());continue}if(!/^dialogue:/i.test(n)||!i)continue;const c=n.slice(9).split(","),o=i.indexOf("text"),l=[...c.slice(0,o),c.slice(o).join(",")],p=d=>(l[i.indexOf(d)]||"").trim(),h=d=>{const u=d.match(/(\d+):(\d{2}):(\d{2})[.:](\d{1,3})/);return u?f(u[1],u[2],u[3],u[4].padEnd(2,"0")+"0"):0},x=p("text").replace(/\{[^}]*\}/g,"").replace(/\\N/gi,`
`).replace(/\\h/g," ").trim();!x||/^m\s+-?\d/.test(x)||e.push({start:h(p("start")),end:h(p("end")),text:x})}return e.sort((a,n)=>a.start-n.start)}function B(t,e=""){return/\.(ass|ssa)$/i.test(e)||/^\s*\[script info\]/i.test(t)?S(t):E(t)}function F(t,e,i){const s=e-i;return t.filter(a=>a.start<=s&&a.end>=s)}const I=(t,e)=>/(^|[._\-\s[(])(ar|ara|arabic|عربي)([._\-\s\])]|$)/i.test(t)?"ar":/(^|[._\-\s[(])(en|eng|english)([._\-\s\])]|$)/i.test(t)?"en":/[؀-ۿ]/.test(e.slice(0,4e3))?"ar":"en",O=["2px 0 0 #000","-2px 0 0 #000","0 2px 0 #000","0 -2px 0 #000","1.73px 1px 0 #000","-1.73px 1px 0 #000","1.73px -1px 0 #000","-1.73px -1px 0 #000","1px 1.73px 0 #000","-1px 1.73px 0 #000","1px -1.73px 0 #000","-1px -1.73px 0 #000","0 2px 6px rgba(0,0,0,0.85)"].join(", ");function P(t){const e=y.useRef(t);e.current=t,y.useEffect(()=>{const i=s=>{var c,o;const a=(c=s==null?void 0:s.detail)==null?void 0:c.key;if(!a)return;const n=(o=e.current)==null?void 0:o[a];n&&n(s.detail.value)};return window.addEventListener(k,i),()=>window.removeEventListener(k,i)},[])}export{L as C,V as G,z as M,O as S,q as V,F as a,H as b,C as c,A as d,j as e,I as g,B as p,P as u};
