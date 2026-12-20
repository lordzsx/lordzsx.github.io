import{c as t,V as r,D as e}from"./index-CfeE3Sha.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const n=[["path",{d:"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z",key:"1s6t7t"}],["circle",{cx:"16.5",cy:"7.5",r:".5",fill:"currentColor",key:"w0ekpg"}]],l=t("KeyRound",n),i=[{id:"auto",label:"تلقائي (لغة التطبيق)"},{id:"ar",label:"العربية"},{id:"en",label:"English"}];function c(){if(r())return"ar";try{const a=localStorage.getItem(e("zord_ch_lang"));return a==="ar"||a==="en"?a:"auto"}catch{return"auto"}}function s(){if(r())return"ar";const a=c();if(a!=="auto")return a;try{return(localStorage.getItem("zord_lang")||"ar")==="en"?"en":"ar"}catch{return"ar"}}export{i as C,l as K,s as a,c};
