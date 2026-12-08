/**
 * Tiny DOM builder used by every UI module (no framework by design).
 *   h('button', { class: 'btn', onClick: fn, text: 'Play' }, child1, child2)
 * Props: class, text, style (object), dataset (object), onXxx handlers,
 * boolean true -> empty attribute, false/null/undefined -> skipped.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key === 'dataset' && typeof value === 'object') Object.assign(el.dataset, value);
    else if (key.length > 2 && key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'object' && child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Removes all children of an element. */
export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
