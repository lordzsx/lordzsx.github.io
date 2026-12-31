import{aO as e,cE as r,cv as a}from"./index.source-CmQq6LHX.js";/**
 * @license lucide-react v0.475.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const n=[["rect",{width:"7",height:"7",x:"3",y:"3",rx:"1",key:"1g98yp"}],["rect",{width:"7",height:"7",x:"14",y:"3",rx:"1",key:"6d4xhi"}],["rect",{width:"7",height:"7",x:"14",y:"14",rx:"1",key:"nxv5o0"}],["rect",{width:"7",height:"7",x:"3",y:"14",rx:"1",key:"1bb6yr"}]],i=e("LayoutGrid",n),h=[{id:"auto",label:"تلقائي (لغة التطبيق)"},{id:"ar",label:"العربية"},{id:"en",label:"English"}];function c(){if(r())return"ar";try{const t=a("chLang","auto");return t==="ar"||t==="en"?t:"auto"}catch{return"auto"}}function u(){if(r())return"ar";const t=c();if(t!=="auto")return t;try{return(localStorage.getItem("zord_lang")||"ar")==="en"?"en":"ar"}catch{return"ar"}}export{h as C,i as L,c as a,u as c};
