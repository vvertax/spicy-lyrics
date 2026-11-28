import { comparisonLineSources } from "./TTMLDrop.ts";
import { createLyricsAnimationSession } from "../../utils/Lyrics/Animator/Lyrics/LyricsAnimator.ts";
import { createBloomAnimationSession } from "../../utils/Lyrics/Animator/Lyrics/BloomAnimator.ts";
import { getLyricsBetweenShow, type LyricsSyllable } from "../../utils/Lyrics/lyrics.ts";
import Emphasize from "../../utils/Lyrics/Applyer/Utils/Emphasize.ts";
import { IsLetterCapable, MinLetterCapableDuration } from "../../utils/Lyrics/Applyer/Utils/IsLetterCapable.ts";
import { SplitLetters } from "../../utils/Lyrics/Applyer/Utils/SplitLetters.ts";
import { StripZeroWidth } from "../../utils/Lyrics/Applyer/Utils/StripZeroWidth.ts";
import { getIdleLyricsScale, getIdleEmphasisLyricsScale } from "../../utils/Lyrics/Animator/Shared.ts";
import { $simpleLyricsMode, $minimalLyricsMode } from "../../utils/stores.ts";
import isRtl from "../../utils/Lyrics/isRtl.ts";
import { quoteLineText } from "./QuoteText.ts";
import { comparisonTiming } from "./ReviewModel.ts";

/** The same DOM vocabulary and animator as the main lyrics, with a private model. */
export function renderComparisonLyrics(view:HTMLElement, data:any, seek:(index:number,start:number)=>void, options:{
  backgroundOnly?:boolean; useTrackOffset?:boolean; subtitleLineStyle?:"spring"|"bloom";
  animator?: { createSession: typeof createLyricsAnimationSession; emphasize: typeof Emphasize;
    isLetterCapable: (length: number, duration: number, background: boolean) => boolean;
    minLetterDuration: typeof MinLetterCapableDuration };
}={}) {
  const { createSession = options.subtitleLineStyle === "bloom" && data.Type === "Line" ? createBloomAnimationSession : createLyricsAnimationSession, emphasize = Emphasize,
    minLetterDuration = MinLetterCapableDuration } = options.animator ?? {};
  const isLetterCapable = options.animator?.isLetterCapable ?? IsLetterCapable;
  const doc=view.ownerDocument;
  const type=data.Type==='Syllable'?'Syllable':'Line';
  const container=doc.createElement('div');container.className='SpicyLyricsScrollContainer';container.dataset.lyricsType=type;if(data.Content.some((line:any)=>line.OppositeAligned))container.classList.add('HasDuetLines');
  const lines:LyricsSyllable[]=[];
  type DiffRow={element:HTMLElement;start:number;end:number;words:never[];sourceIndex:number;backgroundIndex?:number;segments:{element:HTMLElement;index:number;text:string}[]};
  const rows:DiffRow[]=[],diffRows:DiffRow[]=[];
  const makeLine=(source:any,index:number,background=false,backgroundIndex?:number)=>{
    const timing=comparisonTiming(source);
    const next=data.Content[index+1];const nextStart=Number(next?.Lead?.StartTime??next?.StartTime??0)*1000;
    if(!background&&$minimalLyricsMode.get()&&nextStart>timing.end&&nextStart-timing.end<getLyricsBetweenShow()*1000)timing.end=nextStart;
    const element=doc.createElement('div');element.className='line NotSung vv-split-line';
    comparisonLineSources.set(element,{data,index});
    element.tabIndex=0;element.role='button';element.title=`${(timing.start/1000).toFixed(2)} — ${(timing.end/1000).toFixed(2)}s`;
    element.onclick=()=>seek(index,timing.start);
    element.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();seek(index,timing.start);}};
    if(background)element.classList.add('bg-line');
    const model:LyricsSyllable={HTMLElement:element,StartTime:timing.start,EndTime:timing.end,TotalTime:timing.end-timing.start,Syllables:{Lead:[]},BGLine:background};
    const subtitleLine = type === "Line" && options.subtitleLineStyle !== undefined;
    const parts=subtitleLine ? [] : source.Lead?.Syllables??source.Syllables??[];
    const segments:DiffRow["segments"]=[];
    let group:HTMLElement|null=null;
    parts.forEach((part:any,index:number)=>{
      const text=StripZeroWidth(part.Text??'');const duration=(part.EndTime-part.StartTime)*1000;
      let word:HTMLElement=doc.createElement('span');
      const letters=!data.experimentalWordSync&&duration>=minLetterDuration()?SplitLetters(text):[];
      if(letters.length&&isLetterCapable(letters.length,duration,background)&&!isRtl(text)){
        word=doc.createElement('div');emphasize(letters,word,{...part,Text:text},background,model.Syllables!.Lead);
        if(!$simpleLyricsMode.get()){
          word.style.setProperty('--text-shadow-opacity','0%');word.style.setProperty('--text-shadow-blur-radius','4px');
          word.style.scale=String(getIdleEmphasisLyricsScale());word.style.transform='translateY(calc(var(--DefaultLyricsSize) * 0.02))';
        }
      }else{
        word.className='word';word.textContent=text;
        if(!$simpleLyricsMode.get()){
          word.style.setProperty('--gradient-position','-20%');word.style.scale=String(getIdleLyricsScale());
          word.style.transform='translateY(calc(var(--DefaultLyricsSize) * 0.01))';
        }
        const time=comparisonTiming(part);
        model.Syllables!.Lead.push({HTMLElement:word,StartTime:time.start,EndTime:time.end,TotalTime:time.end-time.start,BGWord:background});
      }
      segments.push({element:word,index,text});
      const last=index===parts.length-1;const join=!last&&part.IsPartOfWord===true;
      if(last)word.classList.add('LastWordInLine');else if(join)word.classList.add('PartOfWord');
      if(isRtl(text))element.classList.add('rtl');
      if(join||group){if(!group){group=doc.createElement('span');group.className='word-group';element.append(group);}group.append(word);}else element.append(word);
      if(!join){group=null;if(!last&&!/\s$/.test(text))element.append(doc.createTextNode(' '));}
    });
    if(!parts.length){
      const text=quoteLineText(source)||'♪';
      element.textContent=subtitleLine ? StripZeroWidth(text) : text;
      if(subtitleLine && isRtl(text))element.classList.add('rtl');
    }
    if(source.OppositeAligned)element.classList.add('OppositeAligned');
    lines.push(model);container.append(element);
    const row:DiffRow={element,...timing,words:[],sourceIndex:index,backgroundIndex,segments};
    diffRows.push(row);if(!background || options.backgroundOnly)rows.push(row);
  };
  data.Content.forEach((source:any,index:number)=>{
    makeLine(source,index,options.backgroundOnly===true);
    (source.Background??[]).forEach((background:any,backgroundIndex:number)=>makeLine({...background,OppositeAligned:source.OppositeAligned},index,true,backgroundIndex));
  });
  view.replaceChildren(container);
  const session=createSession(type,lines,{useTrackOffset:options.useTrackOffset});
  return {...session,rows,diffRows};
}
