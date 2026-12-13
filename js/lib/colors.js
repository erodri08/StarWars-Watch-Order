// colors.js — makes project colours from the database readable on the dark site.

const MIN_LUMINANCE = 0.2; // below this, text and tints vanish on the dark background

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]) {
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

const toHex = rgb => `#${rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/**
 * A text colour for a project: its own colour, or for very dark colours the
 * same hue mixed with just enough white to stay readable on the dark site.
 * Returns null when the project has no (valid) colour.
 */
export function readableTextColor(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  let mixed = rgb;
  for (let t = 0; luminance(mixed) < MIN_LUMINANCE && t <= 1; t += 0.05) {
    mixed = rgb.map(c => c + (255 - c) * t);
  }
  return toHex(mixed);
}
