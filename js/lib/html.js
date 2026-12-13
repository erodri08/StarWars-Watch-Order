// html.js — tiny helpers for building markup safely.

/** Escape a value for safe interpolation into HTML text or attributes. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Join class names, skipping falsy ones: cx('a', cond && 'b'). */
export function cx(...names) {
  return names.filter(Boolean).join(' ');
}

/** Trigger a browser download of a text file. */
export function downloadText(content, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
