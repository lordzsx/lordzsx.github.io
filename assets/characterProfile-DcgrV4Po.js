import{c as i}from"./index-CCFgpnUo.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const l=[["path",{d:"M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8",key:"1w3rig"}],["path",{d:"M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1",key:"n2jgmb"}],["path",{d:"M2 21h20",key:"1nyx9w"}],["path",{d:"M7 8v3",key:"1qtyvj"}],["path",{d:"M12 8v3",key:"hwp4zt"}],["path",{d:"M17 8v3",key:"1i6e5u"}],["path",{d:"M7 4h.01",key:"1bh4kh"}],["path",{d:"M12 4h.01",key:"1ujb9j"}],["path",{d:"M17 4h.01",key:"1upcoc"}]],m=i("Cake",l);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const u=[["path",{d:"M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z",key:"i9b6wo"}],["line",{x1:"4",x2:"4",y1:"22",y2:"15",key:"1cm3nv"}]],_=i("Flag",u);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const g=[["path",{d:"M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z",key:"131961"}],["path",{d:"M19 10v2a7 7 0 0 1-14 0v-2",key:"1vc78b"}],["line",{x1:"12",x2:"12",y1:"19",y2:"22",key:"x3vr5v"}]],w=i("Mic",g);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["path",{d:"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z",key:"icamh8"}],["path",{d:"m14.5 12.5 2-2",key:"inckbg"}],["path",{d:"m11.5 9.5 2-2",key:"fmmyf7"}],["path",{d:"m8.5 6.5 2-2",key:"vc6u1g"}],["path",{d:"m17.5 15.5 2-2",key:"wo5hmg"}]],x=i("Ruler",b);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=[["path",{d:"m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",key:"7g6ntu"}],["path",{d:"m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",key:"ijws7r"}],["path",{d:"M7 21h10",key:"1b0cd5"}],["path",{d:"M12 3v18",key:"108xh3"}],["path",{d:"M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2",key:"3gwbw2"}]],N=i("Scale",f);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v=[["circle",{cx:"12",cy:"8",r:"5",key:"1hypcn"}],["path",{d:"M20 21a8 8 0 0 0-16 0",key:"rfgkzh"}]],j=i("UserRound",v),r=o=>String(o||"").replace(/<[^>]*>/g," ").replace(/\[[^\]]*\]/g," ").replace(/\s+/g," ").trim(),c=(o,n)=>{for(const t of n){const e=o.match(new RegExp(`${t}\\s*[:：]\\s*([^;\\n]+)`,"i"));if(e!=null&&e[1]){const a=r(e[1]).replace(/\s*\([^)]*\)\s*$/,"").trim();if(a&&!/^(unknown|none|n\/a|-)$/i.test(a))return a}}return""};function s(o){const n=r(o);if(!n)return{};const t=c(n,["height","الطول"]),e=c(n,["weight","الوزن"]),a=c(n,["age","العمر"]),h=c(n,["birthday","date of birth","birth date","عيد الميلاد"]),d=c(n,["blood type","bloodtype","فصيلة الدم"]),y=c(n,["affiliations?","affiliation","الانتماء","الانتماءات"]),p=c(n,["occupation","occupations","المهنة","الوظيفة"]),k=c(n,["rank","الرتبة"]);return{age:a,height:t,weight:e,birthday:h,bloodType:d,affiliation:y,occupation:p,rank:k}}function $(o,n){const t=o||null,e=n||null;if(!t&&!e)return null;const a=(e==null?void 0:e.about)||(t==null?void 0:t.about)||"";return{...e||{},...t||{},name:(e==null?void 0:e.name)||(t==null?void 0:t.name)||"",name_kanji:(e==null?void 0:e.name_kanji)||(t==null?void 0:t.name_kanji)||"",nicknames:[...new Set([...(t==null?void 0:t.nicknames)||[],...(e==null?void 0:e.nicknames)||[]].filter(Boolean))],images:(t==null?void 0:t.images)||(e==null?void 0:e.images)||{},about:a,favorites:Math.max(Number(t==null?void 0:t.favorites)||0,Number(e==null?void 0:e.favorites)||0),age:(t==null?void 0:t.age)||(e==null?void 0:e.age)||"",gender:(t==null?void 0:t.gender)||(e==null?void 0:e.gender)||"",bloodType:(t==null?void 0:t.bloodType)||(e==null?void 0:e.bloodType)||s(a).bloodType,birthday:(t==null?void 0:t.birthday)||(e==null?void 0:e.birthday)||s(a).birthday,anime:(e==null?void 0:e.anime)||(t==null?void 0:t.anime)||[],manga:(e==null?void 0:e.manga)||(t==null?void 0:t.manga)||[],voices:(e==null?void 0:e.voices)||(t==null?void 0:t.voices)||[],stats:s(a)}}function C(...o){return Math.max(0,...o.map(n=>Number(n)||0))}export{m as C,_ as F,w as M,x as R,N as S,j as U,C as f,$ as m,s as p};
