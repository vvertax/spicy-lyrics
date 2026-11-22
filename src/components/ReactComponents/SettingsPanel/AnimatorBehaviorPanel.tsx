import { useStore } from "@nanostores/react";
import React, { useEffect, useRef, useState } from "react";
import { ANIMATOR_PARAMETERS, $animatorDetail, $animatorValues, $savedAnimatorPresets, $selectedAnimatorPresetId, deleteSavedAnimatorPreset, importAnimatorPreset, loadSavedAnimatorPreset, randomizeAnimatorValues, saveAnimatorPreset, shareAnimatorPreset, type AnimatorDetail, resetAnimatorValues, setAnimatorValue } from "../../../utils/Lyrics/Animator/Tuning.ts";
import { Row, SectionTitle, Select, Slider } from "./components.tsx";
import { createWordAnimationPreview } from "../../../utils/Lyrics/Animator/Lyrics/LyricsAnimator.ts";
import { SplitLetters } from "../../../utils/Lyrics/Applyer/Utils/SplitLetters.ts";
import { $uiLanguage } from "../../../utils/stores.ts";
import { translateUi } from "../../../utils/i18n/translate.ts";

const levels: AnimatorDetail[] = ["Basic", "Advanced", "Full", "Full + Extras"];

function AnimatorSample({ eventDocument }: { eventDocument: Document }) {
  const label = translateUi("Let the words move", useStore($uiLanguage));
  const tuning = useStore($animatorValues);
  const sample = useRef<HTMLDivElement>(null);
  const [letters, setLetters] = useState(false);
  const [slow, setSlow] = useState(false);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    const view = eventDocument.defaultView;
    if (!view || !sample.current || replay === 0) return;
    const words = [...sample.current.querySelectorAll<HTMLElement>(".vv-preview-word")];
    const interval = letters ? 75 : 430;
    const frames = words.map((word, index) => createWordAnimationPreview(word, index * interval, index * interval + (letters ? 460 : 650), letters));
    const duration = (frames.length - 1) * interval + 1200;
    const speed = slow ? .5 : 1;
    let start: number | undefined;
    let previous: number | undefined;
    let frame = 0;
    const tick = (time: number) => {
      start ??= time;
      const elapsed = (time - start) * speed;
      const delta = Math.min(.05, (time - (previous ?? time)) * speed / 1000);
      previous = time;
      frames.forEach(draw => draw(elapsed, delta));
      if (elapsed < duration) frame = view.requestAnimationFrame(tick);
    };
    frame = view.requestAnimationFrame(tick);
    return () => {
      view.cancelAnimationFrame(frame);
      for (const word of words) {
        for (const property of ["scale", "transform", "--gradient-position", "--text-shadow-blur-radius", "--text-shadow-opacity"]) {
          word.style.removeProperty(property);
        }
      }
    };
  }, [eventDocument, label, letters, replay, slow, tuning]);

  return <div className="vv-animator-preview">
    <div ref={sample} className="vv-preview-text" role="img" aria-label={label}>
      {label.split(" ").map((word, index) => <span key={index} className="vv-preview-sample-unit" aria-hidden="true" data-i18n-ignore>
        {letters ? SplitLetters(word).map((letter, letterIndex) => <span className="vv-preview-word" key={letterIndex}>{letter}</span>)
          : <span className="vv-preview-word">{word}</span>}
      </span>)}
    </div>
    <div className="vv-preview-caption">
      <button className="sl-sp-btn" type="button" onClick={() => setReplay(count => count + 1)}>Replay sample</button>
      <button className="sl-sp-btn" type="button" aria-pressed={letters} onClick={() => setLetters(!letters)}>Emphasis letters</button>
      <button className="sl-sp-btn" type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>Half speed</button>
    </div>
  </div>;
}

export default function AnimatorBehaviorPanel({ onBack, onClose, eventDocument = document }: { onBack: () => void; onClose: () => void; eventDocument?: Document }) {
  const detail = useStore($animatorDetail); const values = useStore($animatorValues);
  const presets = useStore($savedAnimatorPresets); const selectedPresetId = useStore($selectedAnimatorPresetId);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [presetToLoad, setPresetToLoad] = useState(selectedPresetId ?? "");
  const visible = ANIMATOR_PARAMETERS.filter((parameter) => levels.indexOf(parameter.level) <= levels.indexOf(detail));
  const groups = [...new Set(visible.map((parameter) => parameter.group))];
  const selectedPreset = presets.find((preset) => preset.id === selectedPresetId);
  const presetToShare = presets.find((preset) => preset.id === presetToLoad) ?? selectedPreset;
  useEffect(() => setPresetToLoad(selectedPresetId ?? ""), [selectedPresetId]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault(); event.stopImmediatePropagation(); onClose();
    };
    eventDocument.addEventListener("keydown", closeOnEscape, true);
    return () => eventDocument.removeEventListener("keydown", closeOnEscape, true);
  }, [eventDocument, onClose]);
  return <div className="slm sl-sp-panel" style={{ padding: "8px 0" }}>
    <div className="sl-sp-toolbar sl-sp-animator-toolbar"><button className="sl-sp-btn" type="button" onClick={onBack}>Back</button><button className="sl-sp-btn" type="button" onClick={() => randomizeAnimatorValues(visible.map((parameter) => parameter.id))}>Randomize</button></div>
    <SectionTitle>Presets</SectionTitle>
    <Row label="Saved preset" description="Loading a preset copies it into working Custom tuning." disabled={presets.length === 0}><span style={{ display: "flex", gap: 8 }}><span data-i18n-ignore><Select value={presetToLoad} options={presets.map((preset) => preset.id)} labels={presets.map((preset) => preset.name)} disabled={presets.length === 0} onChange={setPresetToLoad} /></span><button className="sl-sp-btn" type="button" disabled={!presetToLoad} onClick={() => loadSavedAnimatorPreset(presetToLoad)}>Load</button></span></Row>
    <div className="sl-sp-preset-actions"><input className="sl-sp-text-input" value={name} onChange={(event) => setName(event.currentTarget.value)} placeholder="Preset name" aria-label="Preset name" /><button className="sl-sp-btn" type="button" disabled={!name.trim()} onClick={() => { if (saveAnimatorPreset(name)) setName(""); }}>Save</button><button className="sl-sp-btn" type="button" disabled={!presetToLoad} onClick={() => { deleteSavedAnimatorPreset(presetToLoad); setPresetToLoad(""); }}>Delete Current</button><button className="sl-sp-btn" type="button" onClick={async () => { try { const code = shareAnimatorPreset(presetToShare?.name ?? name, presetToShare?.values); const clipboard = Spicetify.Platform?.ClipboardAPI; if (clipboard?.copy) await clipboard.copy(code); else if (navigator.clipboard) await navigator.clipboard.writeText(code); else throw new Error("Clipboard is unavailable."); setMessage("Preset copied to clipboard."); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not copy preset."); } }}>Share</button><button className="sl-sp-btn" type="button" onClick={async () => { try { const clipboard = Spicetify.Platform?.ClipboardAPI; const code = clipboard?.paste ? await clipboard.paste() : await navigator.clipboard?.readText(); if (!code?.trim()) throw new Error("Clipboard has no preset code."); setMessage(`Imported ${importAnimatorPreset(code.trim())}.`); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not import preset."); } }}>Import</button></div>
    {message && <p className="sl-sp-description sl-sp-preset-message">{message}</p>}
    <SectionTitle>Animator Behavior</SectionTitle>
    <AnimatorSample eventDocument={eventDocument} />
    <Row label="Detail level" description="Levels add controls; changing level never changes saved values."><Select value={detail} options={levels} onChange={(value) => $animatorDetail.set(value as AnimatorDetail)} /></Row>
    <Row label="Reset all to Default" description="Resets saved Custom tuning only."><button className="sl-sp-btn" type="button" onClick={resetAnimatorValues}>Reset all</button></Row>
    {groups.map((group) => <React.Fragment key={group}><SectionTitle>{group}</SectionTitle>{visible.filter((parameter) => parameter.group === group).map((parameter) => <Row key={parameter.id} label={parameter.label} description={parameter.description} stacked><Slider value={values[parameter.id]} min={parameter.min} max={parameter.max} step={parameter.step} unit={parameter.unit} defaultValue={parameter.defaultValue} editable onChange={(value) => setAnimatorValue(parameter.id, value)} /></Row>)}</React.Fragment>)}
    {detail === "Full" || detail === "Full + Extras" ? <p className="sl-sp-description">More Full controls will appear as renderer options are made configurable.</p> : null}
  </div>;
}
