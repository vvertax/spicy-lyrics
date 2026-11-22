// Browser-only environment for the production animator. No Spotify, persistence
// or lyric-list virtualization is needed for the standalone heading samples.
import {atom} from 'nanostores';
import {UPSTREAM_ANIMATOR_VALUES} from '../src/utils/Lyrics/Animator/Upstream.ts';
export const $animatorPreset=atom('Default');
export const $animatorValues=atom(UPSTREAM_ANIMATOR_VALUES);
export const $simpleLyricsMode=atom(false);
export const $simpleLyricsModeRenderingType=atom('Default');
export const $splitWordMotion=atom(false);
export const $spaceGravityMode=atom(false);
export const $currentLyricsType=atom('Syllable');
export const isExperimentEnabled=()=>false;
export const isBgPopActive=()=>false;
export const isLyricsListMoving=()=>false;
export const setOnNewElementMounted=()=>{};
export const syncDetachedBackgroundLines=()=>{};
export const LyricsObject={Types:{Syllable:{Lines:[]},Line:{Lines:[]}}};
export const SimpleLyricsMode_LetterEffectsStrengthConfig={};
export const preHiddenDotLineMs=500;
