import{ax as n,u as m,b_ as f,j as e,bs as y,G as h}from"./index.source-DZCrQwtx.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const u=[["path",{d:"m2 2 20 20",key:"1ooewy"}],["path",{d:"M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193",key:"yfwify"}],["path",{d:"M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07",key:"jlfiyv"}]],p=n("CloudOff",u);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["circle",{cx:"18",cy:"5",r:"3",key:"gq8acd"}],["circle",{cx:"6",cy:"12",r:"3",key:"w7nqdw"}],["circle",{cx:"18",cy:"19",r:"3",key:"1xt0gg"}],["line",{x1:"8.59",x2:"15.42",y1:"13.51",y2:"17.49",key:"47mynk"}],["line",{x1:"15.41",x2:"8.59",y1:"6.51",y2:"10.49",key:"1n3mei"}]],b=n("Share2",k);function w({id:c,message:o,onRetry:r,onBack:a,backLabel:i,pending:l=!1}){const{t:s,dir:x}=m(),t=f(),d=t?p:y;return e.jsxs("div",{role:"alert",dir:x,className:"flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center",children:[e.jsx(d,{size:34,strokeWidth:1.6,className:t?"text-white/45":"text-amber-400"}),e.jsx("p",{className:"mt-4 max-w-[34ch] text-[15px] font-black leading-relaxed text-foreground",children:t?o:s("list.offline")}),!t&&e.jsx("p",{className:"mt-1.5 text-[13px] text-muted-foreground",children:s("loadFailed.waits")}),e.jsx("div",{className:t?"mt-2":"hidden",children:e.jsx(h,{id:c,onRetry:r,pending:l,reason:s("autoRetry.reasonNetwork"),className:"max-w-sm justify-center text-center"})}),a&&e.jsx("button",{type:"button",onClick:a,className:"mt-5 min-h-11 rounded-xl border border-white/[0.14] bg-white/[0.05] px-5 text-[13px] font-bold text-foreground transition-transform active:scale-[.97]",children:i||s("animeDetail.back")})]})}export{p as C,w as L,b as S};
