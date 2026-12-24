import {createRequire} from 'module';import fs from 'fs';const {chromium}=createRequire(import.meta.url)('playwright');
const [,,o,...f]=process.argv;const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:100}});
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#888">'+f.map(x=>`<img style="width:100%" src="data:image/jpeg;base64,${fs.readFileSync(x).toString('base64')}">`).join(''));await p.waitForTimeout(500);await p.screenshot({path:o,fullPage:true});await b.close();
