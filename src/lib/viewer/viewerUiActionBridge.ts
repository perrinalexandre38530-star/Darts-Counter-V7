/**
 * MSS Viewer — real-user action bridge between the phone (authority) and TV.
 * This is intentionally a small, allowlisted UI protocol, NOT a DOM/HTML mirror.
 * Never ship arbitrary selectors, scripts, credentials or off-game interactions.
 */
export type ViewerUiAction = {
  id: string;
  at: number;
  tab: string;
  kind: "click" | "value";
  control: {
    tag: "button" | "input" | "select";
    id?: string;
    name?: string;
    label?: string;
    occurrence: number;
    value?: string;
    checked?: boolean;
  };
};

const PLAY_SCOPE = '.dc-themed-route[data-msc-game-screen="play"]';
const ELEMENTS = 'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), input:not([disabled]), select:not([disabled])';
let remoteApplyDepth = 0;
let sequence = 0;

function scope(): HTMLElement | null {
  return document.querySelector<HTMLElement>(PLAY_SCOPE);
}
function tidy(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
}
function category(el: HTMLElement): "button" | "input" | "select" {
  if (el instanceof HTMLInputElement) return "input";
  if (el instanceof HTMLSelectElement) return "select";
  return "button";
}
function label(el: HTMLElement): string {
  // Use only visible user-facing labels and stable, non-secret attributes.
  return tidy(el.getAttribute("data-testid") || el.getAttribute("aria-label") ||
    el.getAttribute("title") || (el instanceof HTMLInputElement ? el.name || el.placeholder : "") ||
    el.textContent);
}
function visible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}
function candidateElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(ELEMENTS))
    .filter((el) => visible(el) && !el.closest('[aria-hidden="true"]'));
}
function sameControl(a: HTMLElement, b: HTMLElement): boolean {
  return category(a) === category(b) && label(a) === label(b);
}
function controlFrom(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>(ELEMENTS);
  const root = scope();
  if (!el || !root?.contains(el) || !visible(el)) return null;
  if (el instanceof HTMLInputElement && /^(?:password|hidden|file)$/i.test(el.type)) return null;
  if (el.hasAttribute('data-mss-viewer-no-relay')) return null;
  return el;
}

export function viewerUiActionFromEvent(event: Event, tab: string): ViewerUiAction | null {
  if (remoteApplyDepth || !tab || !/(?:_play|\.play)$|^(?:x01|cricket)$/.test(tab)) return null;
  const el = controlFrom(event.target);
  const root = scope();
  if (!el || !root) return null;
  const kind: ViewerUiAction["kind"] = event.type === "click" ? "click" : "value";
  const tag = category(el);
  if (kind === "click" && tag !== "button") return null;
  if (kind === "value" && tag === "button") return null;
  const all = candidateElements(root).filter((candidate) => sameControl(candidate, el));
  const occurrence = all.indexOf(el);
  if (occurrence < 0 || occurrence > 200) return null;
  const control: ViewerUiAction["control"] = { tag, occurrence };
  if (el.id && el.id.length <= 100) control.id = el.id;
  if ((el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.name.length <= 100) control.name = el.name;
  const displayLabel = label(el);
  if (displayLabel) control.label = displayLabel;
  if (kind === "value") {
    const input = el as HTMLInputElement | HTMLSelectElement;
    if (input instanceof HTMLInputElement && !/^(?:text|number|radio|checkbox|range|tel|search)$/i.test(input.type)) return null;
    if (String(input.value).length > 32) return null;
    control.value = String(input.value);
    if (input instanceof HTMLInputElement && (input.type === "checkbox" || input.type === "radio")) control.checked = input.checked;
  }
  return { id: `${Date.now().toString(36)}-${(++sequence).toString(36)}`, at: Date.now(), tab, kind, control };
}

function lookupControl(action: ViewerUiAction): HTMLElement | null {
  const root = scope();
  if (!root || !action?.control) return null;
  const c = action.control;
  const elements = candidateElements(root).filter((el) => category(el) === c.tag);
  if (c.id) {
    const byId = document.getElementById(c.id);
    if (byId && root.contains(byId) && elements.includes(byId as HTMLElement)) return byId as HTMLElement;
  }
  if (c.name) {
    const byName = elements.filter((el) =>
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.name === c.name);
    if (byName.length) return byName[Math.min(c.occurrence, byName.length - 1)] ?? null;
  }
  const candidates = c.label !== undefined ? elements.filter((el) => label(el) === c.label) : elements;
  return candidates[c.occurrence] || null;
}

export function applyViewerUiAction(action: ViewerUiAction, currentTab: string): boolean {
  if (!action || !action.control || action.tab !== currentTab ||
      !Number.isFinite(action.at) || Math.abs(Date.now() - action.at) > 8000 ||
      !/^(?:click|value)$/.test(action.kind)) return false;
  const el = lookupControl(action);
  if (!el) return false;
  remoteApplyDepth++;
  try {
    if (action.kind === "click") {
      if (category(el) !== "button") return false;
      el.click();
    } else {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)) return false;
      const value = String(action.control.value ?? "");
      if (value.length > 32) return false;
      if (el instanceof HTMLInputElement) {
        if (/^(?:password|hidden|file)$/.test(el.type)) return false;
        if (typeof action.control.checked === "boolean") {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set;
          setter?.call(el, action.control.checked);
        }
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (setter) setter.call(el, value); else el.value = value;
      } else {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
        if (setter) setter.call(el, value); else el.value = value;
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  } catch { return false; }
  finally { remoteApplyDepth--; }
}

/** Phone: observe game interactions AFTER React's own event handlers run. */
export function installViewerPhoneGameplayRelay(getTab: () => string, send: (action: ViewerUiAction) => void): () => void {
  if (typeof document === "undefined") return () => {};
  const onAction = (event: Event) => {
    if (remoteApplyDepth || document.documentElement.dataset.mssSamsungTvSharedApp === "1") return;
    if (event.type === "click" && !event.isTrusted && !(event as any).__mssViewerInjected) return;
    const action = viewerUiActionFromEvent(event, getTab());
    if (action) send(action);
  };
  document.addEventListener("click", onAction, false);
  document.addEventListener("change", onAction, false);
  // Input reflects the draft score immediately, even before VALIDER.
  document.addEventListener("input", onAction, false);
  return () => {
    document.removeEventListener("click", onAction, false);
    document.removeEventListener("change", onAction, false);
    document.removeEventListener("input", onAction, false);
  };
}

/** TV: do not run a separate game engine. Phone validates every remote action. */
export function installViewerTvGameplayRelay(getTab: () => string, send: (action: ViewerUiAction) => boolean,
    onUnavailable?: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const onAction = (event: Event) => {
    if (remoteApplyDepth) return;
    const action = viewerUiActionFromEvent(event, getTab());
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (!send(action)) onUnavailable?.();
  };
  document.addEventListener("click", onAction, true);
  document.addEventListener("change", onAction, true);
  document.addEventListener("input", onAction, true);
  return () => {
    document.removeEventListener("click", onAction, true);
    document.removeEventListener("change", onAction, true);
    document.removeEventListener("input", onAction, true);
  };
}
