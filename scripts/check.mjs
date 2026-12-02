import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {pages} from '../src/content.js';
import {leaders} from '../src/leaders.js';
// Leadership bios describe past experience of individuals; the Hospitality exclusion applies to the company's offerings only.
const withoutLeaderBios=html=>leaders.flatMap(l=>l.bio).reduce((h,b)=>h.replaceAll(b,''),html);
const {basePath,origin,indexable}=JSON.parse(await readFile('dist/deployment.json','utf8'));
const publicPath=p=>basePath.slice(0,-1)+p;
const diskPath=p=>'dist/'+p.slice(basePath.length);
const titles=new Set(),descriptions=new Set();let count=0;
for(const p of pages){
 const html=await readFile('dist'+(p.path==='/'?'':p.path)+'/index.html','utf8');
 assert.equal((html.match(/<h1[ >]/g)||[]).length,1,p.path+' needs one H1');
 const title=html.match(/<title>(.*?)<\/title>/)[1];assert(!titles.has(title),'Duplicate title '+title);titles.add(title);
 const desc=html.match(/name="description" content="([^"]*)"/)[1];assert(!descriptions.has(desc),'Duplicate description '+p.path);descriptions.add(desc);
 assert.equal(html.match(/rel="canonical" href="([^"]*)"/)[1],origin+publicPath(p.path));
 const data=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);assert(data['@graph'].some(x=>x['@type']==='WebPage'));
 for(const item of data['@graph']){if(item.url)assert(item.url.startsWith(origin+basePath));if(item.logo)assert(item.logo.startsWith(origin+basePath));}
 assert(html.includes('og:image'));assert(html.includes('summary_large_image'));
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 for(const match of html.matchAll(/(?:href|src)="(\/[^"?]*|#[^"]*)"/g)){
  const [url,fragment]=match[1].split('#');if(!url){assert(ids.has(fragment),'Broken fragment '+fragment+' on '+p.path);continue}
  assert(url.startsWith(basePath),'Root-relative path outside deployment: '+url+' on '+p.path);
  if(/\.[a-z0-9]+$/i.test(url)){await access(diskPath(url));continue}
  const route='/'+url.slice(basePath.length);assert(pages.some(p=>p.path===route),'Broken link '+url+' on '+p.path);
 }
 assert(!/hospitality/i.test(withoutLeaderBios(html)),'Hospitality must not appear outside leadership bios: '+p.path);
 assert(!/<iframe[^>]+src="[^"]*google\./i.test(html),'Third-party map must load only after the visitor chooses to show it: '+p.path);
 if(p.kind==='article'){assert(/"datePublished":"\d{4}-\d{2}-\d{2}"/.test(html),'Article needs datePublished: '+p.path);assert(html.includes('class="byline"'),'Article needs a byline: '+p.path)}
 if(p.path==='/')assert(html.includes('"Identification Number"')&&html.includes('ACO-4148')&&html.includes('"sameAs":["https://www.linkedin.com/company/cimmplex-innovations-llp/"]'),'Organization schema needs the identification number and LinkedIn sameAs');
 if(p.path==='/privacy/')assert(/Last updated:/.test(html)&&/Google Maps/.test(html),'Privacy notice needs a date and the map disclosure');
 const noindex=!indexable||p.kind==='resource'||p.noindex||p.path==='/privacy/';assert(html.includes('content="'+(noindex?'noindex,follow':'index,follow')+'"'));
 if(['service','industry','solution'].includes(p.kind)){for(const id of(p.kind==='solution'?['overview','capabilities','workflow','integrations','impact','faqs']:['overview','approach','capabilities','advantage','impact','insights','faqs']))assert(ids.has(id),'Missing section '+p.path+' '+id);}
 count++;
}
for(const route of ['/','/contact/','/partners/','/get-started/']){
 const html=await readFile('dist'+(route==='/'?'':route)+'/index.html','utf8');
 assert(html.includes('mailto:contact@cimmple.com'),'Missing enquiry email on '+route);
 for(const removed of ['/careers/','/insights/case-studies/','/insights/webinars/','/insights/events/','/insights/news/'])assert(!html.includes('href="'+publicPath(removed)+'"'),'Empty page promoted: '+removed);
 const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
 const org=graph.find(x=>x['@type']==='Organization');assert.equal(org.legalName,'Cimmplex Innovations LLP');assert.equal(org.email,'contact@cimmple.com');assert.equal(org.address.addressLocality,'Faridabad');
}
const home=await readFile('dist/index.html','utf8');const cssFiles=[...home.matchAll(/href="([^"]+\.css)"/g)].map(x=>x[1]);assert(cssFiles.length);
for(const file of cssFiles){const css=await readFile(diskPath(file),'utf8');for(const m of css.matchAll(/url\((?:["']?)([^)"']+)(?:["']?)\)/g)){const value=m[1];if(value.startsWith('/')){assert(value.startsWith(basePath),'CSS asset outside base: '+value);await access(diskPath(value));}else if(!value.startsWith('data:')&&!value.startsWith('http')){const u=new URL(value,'https://example.test'+file);await access(diskPath(u.pathname));}}}
const map=await readFile('dist/sitemap.xml','utf8');for(const p of pages.filter(p=>!p.noindex&&p.kind!=='resource'&&p.path!=='/privacy/'))assert(map.includes(origin+publicPath(p.path)+'</loc>'));
console.log(`PASS: ${count} pages at ${basePath}; CSS, images, fonts, scripts, navigation, canonical URLs, JSON-LD, indexing, sitemap and page sections.`);
