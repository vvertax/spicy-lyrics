import {previewBuildOptions} from '../project/preview-options.mjs';import {resolve} from 'node:path';
import {test} from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {readFileSync,existsSync} from 'node:fs';
async function load(path){const {outputFiles}=await build({entryPoints:[path],bundle:true,write:false,format:'esm',platform:'node'});return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);}
const {previewStorage}=await load('src/preview/Storage.ts');
test('browser preview storage isolates keys and reset leaves site preferences untouched',()=>{const values=new Map([['site-theme','dark'],['demo:a','1'],['demo:b','2']]);const native={get length(){return values.size},key:i=>[...values.keys()][i]??null,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};const s=previewStorage(native,'demo:');assert.equal(s.getItem('a'),'1');assert.equal(s.getItem('site-theme'),null);s.setItem('c','3');assert.equal(values.get('demo:c'),'3');assert.equal(s.length,3);assert.equal(s.key(2),'c');s.clear();assert.deepEqual([...values],[['site-theme','dark']]);});
test('preview player pauses its clock while hidden and switching tracks never replays missed time',async()=>{const original=globalThis.performance;let now=0;Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});try{const {state,position,next,seek,track}=await load('src/preview/environment.ts');state.playing=true;now=1000;assert.equal(position(),1000);state.hidden=true;now=10000;assert.equal(position(),1000);state.hidden=false;now=10100;assert.equal(position(),1100);seek(1e9);assert.equal(position(),track().duration);next();assert.equal(position(),0);state.playing=false;now+=5000;assert.equal(position(),0);}finally{Object.defineProperty(globalThis,'performance',{configurable:true,value:original});}});
test('demo uses original UI and rendering modules rather than the private verification harness',async()=>{const result=await build({...previewBuildOptions(process.cwd(),resolve('dist/preview')),write:false});const modules=Object.keys(result.metafile.inputs).map(p=>p.replaceAll('\\','/'));for(const required of ['src/components/Pages/PageView.ts','src/utils/Lyrics/Global/Applyer.ts','src/utils/Lyrics/Animator/Lyrics/LyricsAnimator.ts','src/components/Utils/CreativeTools.ts','src/components/Utils/ReviewTools.ts','src/components/Utils/SubtitleBar.ts','src/components/ReactComponents/SettingsPanel/index.tsx'])assert.ok(modules.includes(required),required);assert.equal(modules.includes('src/app.tsx'),false);assert.ok(modules.every(path=>!path.includes('local-online')&&!path.includes('deploy/feature-preview')));assert.ok(existsSync('hosting/preview/index.html'));});
test('hosting entry offers installation, attribution, and screenshots without mounting the demo', () => {
  const html = readFileSync('hosting/index.html', 'utf8');
  assert.match(html, /spicy-lyrics-sl\.mjs/);
  assert.match(html, /github\.com\/Spikerko\/spicy-lyrics/);
  assert.match(html, /data-image="hero-lyrics"/);
  assert.match(html, /<title>Spicy Lyrics — vvertax Edition<\/title>/);
  assert.match(html, /data-text="spotifyNotice"/);
  assert.doesNotMatch(html, /assets\/spicy-lyrics\.png/);
  assert.doesNotMatch(html, /preview-mount|preview-host|<iframe/);
});
