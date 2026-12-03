import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const doc=new EventTarget();doc.hidden=false;doc.querySelectorAll=()=>[];
const win=new EventTarget();win.document=doc;win.closed=false;globalThis.window=win;
const fixture={uri:'spotify:track:a',requests:0,processed:0,reads:0,presented:0,held:false,resolve:null};globalThis.__visibilityFixture=fixture;
fixture.winterRequests = [];
fixture.winterReads = [];
fixture.lyricsCache = new Map();
fixture.events = new EventTarget();
const atom=()=>{let value=null;return{get:()=>value,set:v=>{value=v}}};
fixture.data=atom();fixture.type=atom();fixture.fetching=atom();
const stubs={
'ClientCheck/index.ts':'export const ClientCheckNudge=()=>{},ClientCheckFetchDone=()=>{},IsClientCheckRecheck=()=>false;',
'ScenePresentation.ts':'export const beginSceneTrackChange=()=>{};',
'Defaults.ts':'export const isDev=false;export default {LyricsSourceOrder:[],DisabledLyricsSourceIds:[]};',
'stores.ts':'const f=globalThis.__visibilityFixture;export const $currentLyricsData=f.data,$currentLyricsType=f.type,$currentlyFetching=f.fetching;',
'SpotifyPlayer.ts':'const f=globalThis.__visibilityFixture;export const SpotifyPlayer={GetDuration:()=>180000,GetUri:()=>f.uri,IsDJ:()=>false,GetMediaType:()=>"audio",GetContentType:()=>"track"};',
'PageView.ts':'export const PageContainer=null;export default {AppendViewControls(){globalThis.__visibilityFixture.presented++}};',
'ProcessLyrics.ts':'export const JapaneseRomajiIsCurrent=()=>true;export const ProcessLyrics=async()=>{globalThis.__visibilityFixture.processed++;return true;};',
'EmptyLines.ts':'export const IsEmptyLyrics=()=>false;',
'Logger.ts':'export default class Logger{debug(){} error(){} warn(){}}',
'index.ts':'export const LocalLyricsManager={get:async()=>{globalThis.__visibilityFixture.reads++;return null}};',
'Store.ts':`const f=globalThis.__visibilityFixture;
export const GetExpireStore=name=>name==="SpicyLyrics_LyricsStore_g2" ? {
  GetItem:async id=>f.lyricsCache.get(id),
  SetItem:async (id,lyrics)=>f.lyricsCache.set(id,lyrics),
  RemoveItem:async id=>f.lyricsCache.delete(id),
} : {
  GetItem:async id=>{f.winterReads.push(id);return f.readWinterCache?.(id);},
  SetItem:async()=>{},
};`,
'Global.ts':`const f=globalThis.__visibilityFixture; export default {Event:{listen:(name,fn)=>f.events.addEventListener(name,fn)}};`,
'WinterSettings.ts':`export const getSnowWhen=()=>"winter"; export const $winterAvailable={listen(){}}, $snowWhen={listen(){}};`,
'Query.ts':`export const Query=async ([{variables:{id}}])=>{
  globalThis.__visibilityFixture.winterRequests.push(id);
  return new Map([["0",{httpStatus:200,data:{hit:true}}]]);
};`,
'ExternalSources.ts':`export const getLyricsTypeScore = lyrics => ({Syllable:3,Line:2,Static:1}[lyrics?.Type] ?? 0);
export async function fetchLyricsFromProviders(uri,order,{signal}){const f=globalThis.__visibilityFixture;f.requests++;if(f.held)await new Promise((resolve,reject)=>{f.resolve=resolve;signal.addEventListener('abort',()=>reject(new DOMException('cancelled','AbortError')),{once:true})});if(f.providerResult)return f.providerResult();return {lyrics:{Type:'Line',Content:[{Text:uri,StartTime:0,EndTime:10}]},status:200}}`,
'LyricsSourcePreferences.ts':'export const normalizeLyricsSourceOrder=()=>[];',
'Track.ts':'export const isCurrentTrack=uri=>uri===globalThis.__visibilityFixture.uri;',
'LyricsQueueRetry.ts':'export const LyricsQueueRetry={NotifyResolved(){},HandleQueued(){}};',
'LyricsLoader.ts':'export const HideLoaderContainer=()=>{},ShowLoaderContainer=()=>{},ShowQueueLoader=()=>{},LYRICS_QUEUE_MESSAGE="queue";',
'remoteConfig.ts':'export const getRemoteConfig=()=>({lyricsFetch:{rapidSwitchWindowMs:0,rapidSwitchBackoffMs:0}});',
'LyricsNotice.ts':'export const SetShownNotice=()=>{},SyncNoLyricsLayout=()=>{};',
};
globalThis.navigator??={};Object.defineProperty(globalThis.navigator,"onLine",{value:true,configurable:true});
const {outputFiles}=await build({stdin:{contents:`export {default as fetchLyrics, getLyricsSourceCacheSignature} from './src/utils/Lyrics/fetchLyrics.ts';export * from './src/utils/WindowActivity.ts';export * from './src/components/DynamicBG/Seasonal/WinterTracks.ts';`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',plugins:[{name:'pipeline-fixtures',setup(b){b.onResolve({filter:/.*/},a=>{const name=a.path.endsWith('/ClientCheck/index.ts')?'ClientCheck/index.ts':a.path.split('/').pop();if(stubs[name])return{path:name,namespace:'stub'}});b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path]}))}}]});
const api=await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
function hide(value){doc.hidden=value;doc.dispatchEvent(new Event('visibilitychange'))}
async function settle(){for(let i=0;i<10;i++)await Promise.resolve()}
test('hidden track changes do no reads, requests or processing; restore fetches only the latest track once',async()=>{
 hide(true);const a=api.fetchLyrics(fixture.uri);fixture.uri='spotify:track:b';const b=api.fetchLyrics(fixture.uri);fixture.uri='spotify:track:c';const c=api.fetchLyrics(fixture.uri);const duplicate=api.fetchLyrics(fixture.uri);
 await settle();assert.equal(fixture.requests,0);assert.equal(fixture.reads,0);assert.equal(fixture.processed,0);
 hide(false);const results=await Promise.all([a,b,c,duplicate]);assert.equal(results[0],null);assert.equal(results[1],null);assert.equal(fixture.requests,1);assert.equal(fixture.processed,1);assert.equal(results[2][1],200);assert.deepEqual(results[2],results[3]);
});
test('hiding aborts an in-flight fetch without processing or error notice; resume retries current URI',async()=>{
 fixture.uri='spotify:track:d';fixture.held=true;const parsed=fixture.processed;const requests=fixture.requests;
 const pending=api.fetchLyrics(fixture.uri);await settle();assert.equal(fixture.requests,requests+1);hide(true);await settle();assert.equal(fixture.processed,parsed);
 fixture.held=false;hide(false);const result=await pending;assert.equal(result[1],200);assert.equal(fixture.requests,requests+2);assert.equal(fixture.processed,parsed+1);
});

test('visible external window permits loading while host is hidden; closing it cancels further automatic work',async()=>{
 const external=new EventTarget();external.closed=false;external.document=new EventTarget();external.document.hidden=false;external.document.querySelectorAll=()=>[];
 api.registerActivityWindow(external);hide(true);
 fixture.uri='spotify:track:external';fixture.held=false;const before=fixture.requests;await api.fetchLyrics(fixture.uri);assert.equal(fixture.requests,before+1);
 external.closed=true;external.dispatchEvent(new Event('pagehide'));
 fixture.uri='spotify:track:after-external';const pending=api.fetchLyrics(fixture.uri);await settle();assert.equal(fixture.requests,before+1);
 hide(false);await pending;assert.equal(fixture.requests,before+2);
});

test('winter lookup resumes for the latest track and skips a stale cache read after hiding', async () => {
  const first = 'winter-pending';
  const last = 'winter-current';
  let releaseCache;
  fixture.readWinterCache = id => id === first ? new Promise(resolve => { releaseCache = resolve; }) : undefined;
  const queriesBefore = fixture.winterRequests.length;
  fixture.uri = 'spotify:track:' + first;
  fixture.events.dispatchEvent(new Event('playback:songchange'));
  await settle();
  assert.equal(typeof releaseCache, 'function');

  hide(true);
  const readsWhileHidden = fixture.winterReads.length;
  fixture.uri = 'spotify:track:winter-intermediate';
  fixture.events.dispatchEvent(new Event('playback:songchange'));
  fixture.uri = 'spotify:track:' + last;
  fixture.events.dispatchEvent(new Event('playback:songchange'));
  releaseCache(undefined);
  await settle();
  assert.equal(fixture.winterReads.length, readsWhileHidden);
  assert.deepEqual(fixture.winterRequests.slice(queriesBefore), []);

  hide(false);
  fixture.events.dispatchEvent(new Event('page:open'));
  await settle();
  assert.deepEqual(fixture.winterRequests.slice(queriesBefore), [last]);
  assert.equal(api.IsOnWinterList(last), true);
});

test('a line-synced entry from the earlier hotfix is upgraded without deleting its cache', async () => {
  const id = 'cached-line';
  fixture.uri = 'spotify:track:' + id;
  const cached = {
    id, Type: 'Line', fetchProvider: 'spotify',
    LyricsSourceCacheSignature: api.getLyricsSourceCacheSignature(),
    LyricsFallbackCacheRevision: 1,
  };
  fixture.lyricsCache.set(id, cached);
  fixture.data.set(JSON.stringify(cached));
  const before = fixture.requests;

  fixture.providerResult = () => ({ status: 503, lyrics: null, retryOnPlayback: true });
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Line');
  assert.equal(fixture.lyricsCache.get(id), cached);

  fixture.providerResult = () => ({ status: 200, lyrics: { Type: 'Syllable', fetchProvider: 'spicy' } });
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Syllable');
  assert.equal(fixture.lyricsCache.get(id).Type, 'Syllable');
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Syllable');
  assert.equal(fixture.requests, before + 2);
  fixture.providerResult = null;
});

test('fresh fallbacks avoid repeated checks, expired fallbacks work offline and are retried online', async () => {
  const id = 'fallback-age';
  fixture.uri = 'spotify:track:' + id;
  const cached = {
    id, Type: 'Line', fetchProvider: 'spotify',
    LyricsSourceCacheSignature: api.getLyricsSourceCacheSignature(),
    LyricsFetchedAt: Date.now(),
  };
  fixture.lyricsCache.set(id, cached);
  const before = fixture.requests;
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Line');
  assert.equal(fixture.requests, before);

  fixture.data.set('');
  fixture.lyricsCache.set(id, { ...cached, LyricsFetchedAt: cached.LyricsFetchedAt - 16 * 60 * 1000 });
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  try {
    assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Line');
    assert.equal(fixture.requests, before);
  } finally {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  }
  fixture.providerResult = () => ({ status: 200, lyrics: { Type: 'Static', fetchProvider: 'spicy' } });
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Line');
  assert.equal(fixture.lyricsCache.get(id).Type, 'Line');
  assert.equal(fixture.requests, before + 1);
  fixture.providerResult = null;
});

test('a romanization refresh keeps the previous word sync until the source returns an equally timed text', async () => {
  const id = 'romanization-refresh';
  fixture.uri = 'spotify:track:' + id;
  const previousSignature = JSON.stringify({ ...JSON.parse(api.getLyricsSourceCacheSignature()), version: 4 });
  const cached = { id, Type: 'Syllable', fetchProvider: 'spicy', LyricsSourceCacheSignature: previousSignature };
  fixture.lyricsCache.set(id, cached);
  fixture.data.set(JSON.stringify(cached));
  const before = fixture.requests;

  fixture.providerResult = () => ({ status: 200, lyrics: { Type: 'Line', fetchProvider: 'spotify' }, retryOnPlayback: true });
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Syllable');
  assert.equal(fixture.lyricsCache.get(id), cached);

  fixture.providerResult = () => ({ status: 200, lyrics: { Type: 'Syllable', fetchProvider: 'spicy' } });
  assert.equal((await api.fetchLyrics(fixture.uri))[0].Type, 'Syllable');
  assert.equal(fixture.lyricsCache.get(id).LyricsSourceCacheSignature, api.getLyricsSourceCacheSignature());
  assert.equal(fixture.requests, before + 2);
  fixture.providerResult = null;
});

test('a provider with plain text does not hide synchronized lyrics from a lower-priority source', async () => {
  const providerStubs = {
    'Defaults.ts': 'export default { PrioritizeAppleMusicQuality: false };',
    'Track.ts': 'export const getTrackLyricsInfo = async uri => ({ uri, id: "fixture" });',
    'Spicy.ts': `export const fetchSpicyLyricsRaw = async () => ({ status: 200, lyrics: { Type: "Static" } });
      export const fetchSpicyLyrics = raw => raw, fetchAppleMusicLyrics = async () => null;`,
    'Musixmatch.ts': 'export const fetchMusixmatchLyrics = async () => null, refreshMusixmatchToken = () => {};',
    'Spotify.ts': 'export const fetchSpotifyLyrics = async () => null;',
    'Lrclib.ts': 'export const fetchLRCLIBLyrics = async () => ({ status: 200, lyrics: { Type: "Line" } });',
    'Netease.ts': 'export const fetchNeteaseLyrics = async () => null;',
  };
  const { outputFiles } = await build({
    entryPoints: ['src/utils/Lyrics/ExternalSources.ts'], bundle: true, write: false, format: 'esm', platform: 'node',
    plugins: [{
      name: 'lyrics-provider-fixtures',
      setup(plugin) {
        plugin.onResolve({ filter: /\.ts$/ }, args => {
          const name = args.path.split('/').pop();
          if (providerStubs[name]) return { path: name, namespace: 'fixture' };
        });
        plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: providerStubs[args.path] }));
      },
    }],
  });
  const { fetchLyricsFromProviders } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
  const result = await fetchLyricsFromProviders('spotify:track:fixture', ['spicy', 'lrclib']);
  assert.equal(result.lyrics.Type, 'Line');
});
