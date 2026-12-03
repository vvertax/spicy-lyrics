import { useStore } from "@nanostores/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { $lyricsShortcuts, shortcutConflict, shortcutFromEvent, shortcutLabels, type ShortcutAction } from "../../../utils/LyricsShortcuts.ts";
import { translateUi } from "../../../utils/i18n/translate.ts";
import { $uiLanguage } from "../../../utils/stores.ts";
import { matches, Row } from "./components.tsx";

const descriptions: Record<ShortcutAction, string> = {
  lyrics: "Toggle the lyrics page in Spotify.",
  subtitles: "Show or hide the floating subtitle bar.",
  repeat: "Start or stop repeating the line being sung.",
  quote: "Open the quote editor with the current line selected.",
};
const actions = Object.keys(shortcutLabels) as ShortcutAction[];

export default function ShortcutsSection({ query }: { query: string }) {
  const bindings = useStore($lyricsShortcuts);
  const language = useStore($uiLanguage);
  const [editing, setEditing] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState("");
  const buttons = useRef<Partial<Record<ShortcutAction, HTMLButtonElement | null>>>({});
  const restoreFocus = useRef<ShortcutAction | null>(null);
  const visible = actions.filter(action => matches(query, shortcutLabels[action], descriptions[action]) ||
    matches(query, "Keyboard shortcuts"));

  useEffect(() => {
    if (!editing && restoreFocus.current) {
      buttons.current[restoreFocus.current]?.focus();
      restoreFocus.current = null;
    }
  }, [editing]);

  const finish = (action: ShortcutAction) => {
    restoreFocus.current = action;
    setEditing(null);
    setError("");
  };
  const capture = (event: KeyboardEvent<HTMLInputElement>, action: ShortcutAction) => {
    if (event.key === "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return finish(action);
    if (event.repeat || ["Control", "Alt", "Shift", "Meta"].includes(event.key)) return;
    const combo = shortcutFromEvent(event.nativeEvent);
    if (!combo) return setError("Use Ctrl, Alt or Meta with a letter or number.");
    const conflict = shortcutConflict(action, combo);
    if (conflict) return setError(conflict);
    $lyricsShortcuts.set({ ...$lyricsShortcuts.get(), [action]: combo });
    finish(action);
  };
  const clear = (action: ShortcutAction) => {
    const next = { ...$lyricsShortcuts.get() };
    delete next[action];
    $lyricsShortcuts.set(next);
    buttons.current[action]?.focus();
  };

  if (!visible.length) return null;
  return <div className="sl-sp-shortcuts">
    {visible.map(action => {
      const combo = bindings[action];
      return <Row key={action} label={shortcutLabels[action]} description={descriptions[action]}>
        <div className="sl-sp-shortcut-controls">
          {editing === action ? <>
            <input className="sl-sp-input sl-sp-shortcut-capture" readOnly autoFocus
              value={translateUi("Press a key combination", language)} aria-label={shortcutLabels[action]}
              aria-invalid={Boolean(error)} onKeyDown={event => capture(event, action)} />
            <button type="button" className="sl-sp-btn" onClick={() => finish(action)}>Cancel</button>
            {error && <span className="sl-sp-shortcut-error" role="alert">{error}</span>}
          </> : <>
            <span className="sl-sp-shortcut-binding">
              {combo ? combo.split("+").map(key => <kbd key={key}>{key}</kbd>) : "Not assigned"}
            </span>
            <button type="button" className="sl-sp-btn" ref={element => { buttons.current[action] = element; }}
              onClick={() => { setError(""); setEditing(action); }}>
              {combo ? "Change shortcut" : "Assign shortcut"}
            </button>
            {combo && <button type="button" className="sl-sp-btn" onClick={() => clear(action)}>Clear shortcut</button>}
          </>}
        </div>
      </Row>;
    })}
    {!query.trim() && <div className="sl-sp-shortcuts-footer">
      <button className="sl-sp-btn" type="button" disabled={!actions.some(action => bindings[action])}
        onClick={() => { $lyricsShortcuts.set({}); setEditing(null); setError(""); }}>Reset shortcuts</button>
    </div>}
  </div>;
}
