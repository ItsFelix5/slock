import "../form/keybind/Keycap.css";

const HINT_KEYS = "123456789abcdefghijklmnopqrstuvwxyz";
const MODIFIER_KEYS = new Set(["Alt", "AltGraph", "Control", "Meta", "Shift"]);
const DISMISS_EVENTS = ["pointerdown", "scroll"];

export function showKeyHints(targets: readonly HTMLElement[]) {
  const hinted = targets.slice(0, HINT_KEYS.length);
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  const layer = document.createElement("div");

  for (const [index, target] of hinted.entries()) {
    const { left, top } = target.getBoundingClientRect();
    const hint = document.createElement("kbd");
    hint.className = "keycap key-hint";
    hint.textContent = HINT_KEYS.charAt(index);
    hint.style.left = `${left}px`;
    hint.style.top = `${top}px`;
    layer.append(hint);
  }

  const close = () => {
    listening.abort();
    layer.remove();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (MODIFIER_KEYS.has(event.key)) return;
    close();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = hinted[HINT_KEYS.indexOf(event.key.toLowerCase())];
    if (!target && event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    target?.click();
  };

  document.addEventListener("keydown", onKeyDown, options);
  for (const type of DISMISS_EVENTS) document.addEventListener(type, close, options);
  window.addEventListener("resize", close, options);
  document.body.append(layer);
}
