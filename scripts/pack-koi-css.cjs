// Build-time CSS minifier + synchronous LZ77 packer for single-file HTML delivery.
// Guarantees 100% byte-identical CSS via build-time roundtrip verification.

// 92 safe printable ASCII chars (excludes '"', '\\', '~', control chars, and non-ASCII).
const ALPHA = "!#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}";
const BASE = ALPHA.length; // 92
const MAX_DIST = BASE * BASE; // 8464
const MIN_MATCH = 5;
const MAX_MATCH = MIN_MATCH + BASE - 1; // 96

function minifyCssSafe(raw) {
  const literals = [];
  const masked = raw
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, match => {
      const idx = literals.push(match) - 1;
      return `\u0000${idx}\u0001`;
    })
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .trim();
  return masked.replace(/\u0000(\d+)\u0001/g, (_, idx) => literals[Number(idx)]);
}

function lz77Encode(input) {
  const n = input.length;
  const buckets = new Map();
  const out = [];

  const pushHash = pos => {
    if (pos + 4 > n) return;
    const key = input.slice(pos, pos + 4);
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(pos);
    if (list.length > 48) list.shift();
  };

  const findBest = pos => {
    if (pos + MIN_MATCH > n) return null;
    const list = buckets.get(input.slice(pos, pos + 4));
    if (!list) return null;
    let bestLen = MIN_MATCH - 1;
    let bestDist = 0;
    const limit = Math.min(MAX_MATCH, n - pos);
    for (let j = list.length - 1; j >= 0; j--) {
      const cand = list[j];
      const dist = pos - cand;
      if (dist > MAX_DIST) break;
      if (dist <= 0) continue;
      let len = 4;
      while (len < limit && input.charCodeAt(cand + len) === input.charCodeAt(pos + len)) len++;
      if (len > bestLen) {
        bestLen = len;
        bestDist = dist;
        if (len === limit) break;
      }
    }
    return bestDist ? { dist: bestDist, len: bestLen } : null;
  };

  let i = 0;
  while (i < n) {
    const match = findBest(i);
    if (match) {
      // One-step lazy matching: skip if i+1 yields a longer match.
      const next = match.len < MAX_MATCH ? findBest(i + 1) : null;
      if (next && next.len > match.len + 1) {
        const ch = input[i];
        out.push(ch === '~' ? '~~' : ch);
        pushHash(i);
        i++;
        continue;
      }
      const d = match.dist - 1;
      out.push('~' + ALPHA[(d / BASE) | 0] + ALPHA[d % BASE] + ALPHA[match.len - MIN_MATCH]);
      for (let k = 0; k < match.len; k++) pushHash(i + k);
      i += match.len;
    } else {
      const ch = input[i];
      out.push(ch === '~' ? '~~' : ch);
      pushHash(i);
      i++;
    }
  }
  return out.join('');
}

function lz77Decode(packed) {
  let css = '';
  let last = 0;
  for (let i = 0; i < packed.length; i++) {
    if (packed[i] !== '~') continue;
    if (i > last) css += packed.slice(last, i);
    if (packed[i + 1] === '~') {
      css += '~';
      i += 1;
    } else {
      const d = ALPHA.indexOf(packed[i + 1]) * BASE + ALPHA.indexOf(packed[i + 2]) + 1;
      const l = ALPHA.indexOf(packed[i + 3]) + MIN_MATCH;
      const s = css.length - d;
      if (d >= l) css += css.slice(s, s + l);
      else for (let k = 0; k < l; k++) css += css[s + k];
      i += 3;
    }
    last = i + 1;
  }
  if (last < packed.length) css += packed.slice(last);
  return css;
}

module.exports = function packKoiCss(rawCss) {
  const css = minifyCssSafe(rawCss);
  const packed = lz77Encode(css);
  if (lz77Decode(packed) !== css) {
    throw new Error('[pack-koi-css] LZ77 roundtrip verification failed');
  }

  return `
    const A = ${JSON.stringify(ALPHA)};
    const M = new Uint8Array(128);
    for (let i = 0; i < A.length; i++) M[A.charCodeAt(i)] = i;
    const p = ${JSON.stringify(packed)};
    const buf = new Uint16Array(${css.length});
    let w = 0;
    for (let i = 0; i < p.length; i++) {
      const c = p.charCodeAt(i);
      if (c !== 126) { buf[w++] = c; continue; }
      if (p.charCodeAt(i + 1) === 126) { buf[w++] = 126; i++; continue; }
      const d = M[p.charCodeAt(i + 1)] * ${BASE} + M[p.charCodeAt(i + 2)] + 1;
      const l = M[p.charCodeAt(i + 3)] + ${MIN_MATCH};
      const s = w - d;
      if (d >= l) { buf.copyWithin(w, s, s + l); w += l; }
      else { for (let k = 0; k < l; k++) buf[w++] = buf[s + k]; }
      i += 3;
    }
    const parts = [];
    for (let i = 0; i < w; i += 16384) parts.push(String.fromCharCode.apply(null, buf.subarray(i, Math.min(w, i + 16384))));
    const style = document.createElement('style');
    if (typeof __webpack_nonce__ !== 'undefined') style.setAttribute('nonce', __webpack_nonce__);
    style.textContent = parts.join('');
    document.head.appendChild(style);
  `;
};
