import{a4 as s}from"./index.source-C3ilG8iz.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const l=[["path",{d:"M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8",key:"1w3rig"}],["path",{d:"M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1",key:"n2jgmb"}],["path",{d:"M2 21h20",key:"1nyx9w"}],["path",{d:"M7 8v3",key:"1qtyvj"}],["path",{d:"M12 8v3",key:"hwp4zt"}],["path",{d:"M17 8v3",key:"1i6e5u"}],["path",{d:"M7 4h.01",key:"1bh4kh"}],["path",{d:"M12 4h.01",key:"1ujb9j"}],["path",{d:"M17 4h.01",key:"1upcoc"}]],m=s("Cake",l);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const u=[["path",{d:"M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z",key:"1ptgy4"}],["path",{d:"M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97",key:"1sl1rz"}]],v=s("Droplets",u);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const g=[["path",{d:"M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z",key:"icamh8"}],["path",{d:"m14.5 12.5 2-2",key:"inckbg"}],["path",{d:"m11.5 9.5 2-2",key:"fmmyf7"}],["path",{d:"m8.5 6.5 2-2",key:"vc6u1g"}],["path",{d:"m17.5 15.5 2-2",key:"wo5hmg"}]],_=s("Ruler",g);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["path",{d:"m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",key:"7g6ntu"}],["path",{d:"m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z",key:"ijws7r"}],["path",{d:"M7 21h10",key:"1b0cd5"}],["path",{d:"M12 3v18",key:"108xh3"}],["path",{d:"M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2",key:"3gwbw2"}]],w=s("Scale",b);/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=[["circle",{cx:"12",cy:"8",r:"5",key:"1hypcn"}],["path",{d:"M20 21a8 8 0 0 0-16 0",key:"rfgkzh"}]],j=s("UserRound",f),r=o=>String(o||"").replace(/<[^>]*>/g," ").replace(/\[[^\]]*\]/g," ").replace(/\s+/g," ").trim(),c=(o,n)=>{for(const t of n){const e=o.match(new RegExp(`${t}\\s*[:：]\\s*([^;\\n]+)`,"i"));if(e!=null&&e[1]){const a=r(e[1]).replace(/\s*\([^)]*\)\s*$/,"").trim();if(a&&!/^(unknown|none|n\/a|-)$/i.test(a))return a}}return""};function i(o){const n=r(o);if(!n)return{};const t=c(n,["height","الطول"]),e=c(n,["weight","الوزن"]),a=c(n,["age","العمر"]),h=c(n,["birthday","date of birth","birth date","عيد الميلاد"]),d=c(n,["blood type","bloodtype","فصيلة الدم"]),p=c(n,["affiliations?","affiliation","الانتماء","الانتماءات"]),y=c(n,["occupation","occupations","المهنة","الوظيفة"]),k=c(n,["rank","الرتبة"]);return{age:a,height:t,weight:e,birthday:h,bloodType:d,affiliation:p,occupation:y,rank:k}}function x(o,n){const t=o||null,e=n||null;if(!t&&!e)return null;const a=(e==null?void 0:e.about)||(t==null?void 0:t.about)||"";return{...e||{},...t||{},name:(e==null?void 0:e.name)||(t==null?void 0:t.name)||"",name_kanji:(e==null?void 0:e.name_kanji)||(t==null?void 0:t.name_kanji)||"",nicknames:[...new Set([...(t==null?void 0:t.nicknames)||[],...(e==null?void 0:e.nicknames)||[]].filter(Boolean))],images:(t==null?void 0:t.images)||(e==null?void 0:e.images)||{},about:a,favorites:Math.max(Number(t==null?void 0:t.favorites)||0,Number(e==null?void 0:e.favorites)||0),age:(t==null?void 0:t.age)||(e==null?void 0:e.age)||"",gender:(t==null?void 0:t.gender)||(e==null?void 0:e.gender)||"",bloodType:(t==null?void 0:t.bloodType)||(e==null?void 0:e.bloodType)||i(a).bloodType,birthday:(t==null?void 0:t.birthday)||(e==null?void 0:e.birthday)||i(a).birthday,anime:(e==null?void 0:e.anime)||(t==null?void 0:t.anime)||[],manga:(e==null?void 0:e.manga)||(t==null?void 0:t.manga)||[],voices:(e==null?void 0:e.voices)||(t==null?void 0:t.voices)||[],stats:i(a)}}function N(...o){return Math.max(0,...o.map(n=>Number(n)||0))}export{m as C,v as D,_ as R,w as S,j as U,N as f,x as m,i as p};
