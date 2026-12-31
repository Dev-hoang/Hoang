'use strict';

const KEY = 'QnTmOnyX';
const ALPHABET = 'kQ9mZ2xW7nR4vB1jY6tF3hD8pL5cG0sA';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

function fn3(value, position) {
  const keyByte = KEY.charCodeAt(((position - 1) % KEY.length + KEY.length) % KEY.length);
  return ((value - keyByte - position) % 32 + 32) % 32;
}

function decodeQuantumJobId(input) {
  if (typeof input !== 'string') return null;
  let source = input.trim();
  if (!source) return null;
  if (isUuid(source)) return source.toLowerCase();

  // Matches QuantumOnyx fn4: strip one optional leading/trailing dot.
  source = source.replace(/^\./, '').replace(/\.$/, '');

  // QuantumOnyx removes every fifth character (1-based) before pair decoding.
  let compact = '';
  for (let i = 0; i < source.length; i++) {
    if ((i + 1) % 5 !== 0) compact += source[i];
  }
  if (!compact || compact.length % 2 !== 0) return null;

  const bytes = [];
  let position = 1;
  for (let i = 0; i < compact.length; i += 2, position++) {
    const a = ALPHABET.indexOf(compact[i]);
    const b = ALPHABET.indexOf(compact[i + 1]);
    if (a < 0 || b < 0) return null;
    const byte = fn3(a, position) + fn3(b, position + 100) * 32;
    // Lua string.char accepts byte values only; reject malformed pairs.
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) return null;
    bytes.push(byte);
  }

  const decoded = Buffer.from(bytes).toString('utf8');
  return isUuid(decoded) ? decoded.toLowerCase() : null;
}

module.exports = { decodeQuantumJobId, isUuid };
