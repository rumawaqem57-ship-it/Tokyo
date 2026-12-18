// Build-time CSS minifier + raw-deflate + base91 packer for single-file HTML delivery.
// Decompresses purely as text into <style>.textContent via native DecompressionStream('deflate-raw')
// before React mounts (top-level await), guaranteeing zero FOUC, zero eval, and byte-exact roundtrip.

const zlib = require('node:zlib');

// 91 safe printable ASCII chars (excludes '"', '\\', and control chars).
const B91 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~'";

function base91Encode(buf) {
  let b = 0;
  let n = 0;
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    b |= buf[i] << n;
    n += 8;
    if (n > 13) {
      let v = b & 8191;
      if (v > 88) { b >>= 13; n -= 13; }
      else { v = b & 16383; b >>= 14; n -= 14; }
      out.push(B91[v % 91], B91[(v / 91) | 0]);
    }
  }
  if (n) {
    out.push(B91[b % 91]);
    if (n > 7 || b > 90) out.push(B91[(b / 91) | 0]);
  }
  return out.join('');
}

function base91Decode(str) {
  const M = new Int8Array(128).fill(-1);
  for (let i = 0; i < 91; i++) M[B91.charCodeAt(i)] = i;
  let v = -1;
  let b = 0;
  let n = 0;
  const out = [];
  for (let i = 0; i < str.length; i++) {
    const c = M[str.charCodeAt(i)];
    if (c < 0) continue;
    if (v < 0) { v = c; }
    else {
      v += c * 91;
      b |= v << n;
      n += (v & 8191) > 88 ? 13 : 14;
      while (n > 7) { out.push(b & 255); b >>= 8; n -= 8; }
      v = -1;
    }
  }
  if (v >= 0) out.push((b | (v << n)) & 255);
  return Buffer.from(out);
}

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
    .replace(/,\s+/g, ',')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/([:,\s(])0\.(\d)/g, '$1.$2')
    .replace(/([:,\s(])0(?:px|em|rem)\b/g, '$10')
    .replace(/#([0-9a-fA-F])\1([0-9a-fA-F])\2([0-9a-fA-F])\3\b/g, '#$1$2$3')
    .replace(/;}/g, '}')
    .trim();
  return masked.replace(/\u0000(\d+)\u0001/g, (_, idx) => literals[Number(idx)]);
}

module.exports = function packKoiCss(rawCss) {
  const css = minifyCssSafe(rawCss);
  const compressed = zlib.deflateRawSync(Buffer.from(css, 'utf8'), { level: 9 });
  const encoded = base91Encode(compressed);

  const decodedBuf = base91Decode(encoded);
  const inflated = zlib.inflateRawSync(decodedBuf).toString('utf8');
  if (inflated !== css) {
    throw new Error('[pack-koi-css] Deflate-raw + base91 roundtrip verification failed');
  }

  return `
    const B = ${JSON.stringify(B91)};
    const M = new Int8Array(128).fill(-1);
    for (let i = 0; i < 91; i++) M[B.charCodeAt(i)] = i;
    const s = ${JSON.stringify(encoded)};
    let v = -1, b = 0, n = 0;
    const u = new Uint8Array(${compressed.length});
    let w = 0;
    for (let i = 0; i < s.length; i++) {
      const c = M[s.charCodeAt(i)];
      if (c < 0) continue;
      if (v < 0) v = c;
      else {
        v += c * 91;
        b |= v << n;
        n += (v & 8191) > 88 ? 13 : 14;
        while (n > 7) { u[w++] = b & 255; b >>= 8; n -= 8; }
        v = -1;
      }
    }
    if (v >= 0) u[w++] = (b | (v << n)) & 255;
    const css = await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    const style = document.createElement('style');
    if (typeof __webpack_nonce__ !== 'undefined') style.setAttribute('nonce', __webpack_nonce__);
    style.textContent = css;
    document.head.appendChild(style);
  `;
};
