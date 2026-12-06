/** Casual deterrents against long-press-to-save and drag-saving of art.
 *  Not a lock: DevTools and direct URLs can still fetch /art/*.png. Inputs stay typable. */
const TYPABLE = 'input, textarea, select, [contenteditable], [contenteditable="true"]';

export const isTypableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if ((target as HTMLElement).isContentEditable) return true;
  return !!target.closest(TYPABLE);
};

export const guardArtEvent = (ev: Event) => {
  if (isTypableTarget(ev.target)) return;
  ev.preventDefault();
};

/** Capture-phase listeners on the document (covers modals too). Safe to call from each page. */
export const bindArtGuards = (node: Document | HTMLElement = document): (() => void) => {
  const opts: AddEventListenerOptions = { capture: true };
  node.addEventListener('contextmenu', guardArtEvent, opts);
  node.addEventListener('dragstart', guardArtEvent, opts);
  node.addEventListener('selectstart', guardArtEvent, opts);
  return () => {
    node.removeEventListener('contextmenu', guardArtEvent, opts);
    node.removeEventListener('dragstart', guardArtEvent, opts);
    node.removeEventListener('selectstart', guardArtEvent, opts);
  };
};
