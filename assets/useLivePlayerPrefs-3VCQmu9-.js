import{a4 as f,r as g,go as y}from"./index.source-DBOtjNV4.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const M=[["rect",{width:"18",height:"14",x:"3",y:"5",rx:"2",ry:"2",key:"12ruh7"}],["path",{d:"M7 15h4M15 15h2M7 11h2M13 11h4",key:"1ueiar"}]],N=f("Captions",M);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["path",{d:"m12 14 4-4",key:"9kzdfg"}],["path",{d:"M3.34 19a10 10 0 1 1 17.32 0",key:"19p75a"}]],w=f("Gauge",k);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const x=[["path",{d:"M8 3H5a2 2 0 0 0-2 2v3",key:"1dcmit"}],["path",{d:"M21 8V5a2 2 0 0 0-2-2h-3",key:"1e4gt3"}],["path",{d:"M3 16v3a2 2 0 0 0 2 2h3",key:"wsl5sc"}],["path",{d:"M16 21h3a2 2 0 0 0 2-2v-3",key:"18trek"}]],L=f("Maximize",x);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["path",{d:"M8 3v3a2 2 0 0 1-2 2H3",key:"hohbtr"}],["path",{d:"M21 8h-3a2 2 0 0 1-2-2V3",key:"5jw1f3"}],["path",{d:"M3 16h3a2 2 0 0 1 2 2v3",key:"198tvr"}],["path",{d:"M16 21v-3a2 2 0 0 1 2-2h3",key:"ph8mxp"}]],$=f("Minimize",b),h=(t,e,r,s="0")=>Number(t)*3600+Number(e)*60+Number(r)+Number(s.padEnd(3,"0").slice(0,3))/1e3;function _(t){const e=[],r=t.replace(/^﻿/,"").replace(/\r/g,"").split(/\n{2,}/),s=/(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;for(const a of r){const n=a.split(`
`),o=n.findIndex(c=>s.test(c));if(o<0)continue;const i=n[o].match(s),p=n.slice(o+1).join(`
`).replace(/<\/?(?:i|b|u|font|c|v)[^>]*>/gi,"").replace(/\{\\[^}]*\}/g,"").trim();p&&e.push({start:h(i[1]||"0",i[2],i[3],i[4]),end:h(i[5]||"0",i[6],i[7],i[8]),text:p})}return e}function v(t){const e=[];let r=null,s=!1;for(const a of t.replace(/^﻿/,"").split(/\r?\n/)){const n=a.trim();if(/^\[events\]/i.test(n)){s=!0;continue}if(/^\[/.test(n)){s=!1;continue}if(!s)continue;if(/^format:/i.test(n)){r=n.slice(7).split(",").map(d=>d.trim().toLowerCase());continue}if(!/^dialogue:/i.test(n)||!r)continue;const o=n.slice(9).split(","),i=r.indexOf("text"),p=[...o.slice(0,i),o.slice(i).join(",")],c=d=>(p[r.indexOf(d)]||"").trim(),m=d=>{const u=d.match(/(\d+):(\d{2}):(\d{2})[.:](\d{1,3})/);return u?h(u[1],u[2],u[3],u[4].padEnd(2,"0")+"0"):0},l=c("text").replace(/\{[^}]*\}/g,"").replace(/\\N/gi,`
`).replace(/\\h/g," ").trim();!l||/^m\s+-?\d/.test(l)||e.push({start:m(c("start")),end:m(c("end")),text:l})}return e.sort((a,n)=>a.start-n.start)}function z(t,e=""){return/\.(ass|ssa)$/i.test(e)||/^\s*\[script info\]/i.test(t)?v(t):_(t)}function C(t,e,r){const s=e-r;return t.filter(a=>a.start<=s&&a.end>=s)}const P=(t,e)=>/(^|[._\-\s[(])(ar|ara|arabic|عربي)([._\-\s\])]|$)/i.test(t)?"ar":/(^|[._\-\s[(])(en|eng|english)([._\-\s\])]|$)/i.test(t)?"en":/[؀-ۿ]/.test(e.slice(0,4e3))?"ar":"en";function S(t){const e=g.useRef(t);e.current=t,g.useEffect(()=>{const r=s=>{var o,i;const a=(o=s==null?void 0:s.detail)==null?void 0:o.key;if(!a)return;const n=(i=e.current)==null?void 0:i[a];n&&n(s.detail.value)};return window.addEventListener(y,r),()=>window.removeEventListener(y,r)},[])}export{N as C,w as G,$ as M,C as a,L as b,P as g,z as p,S as u};
