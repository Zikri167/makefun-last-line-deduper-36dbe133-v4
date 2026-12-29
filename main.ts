// Last-line deduper: keep only the last occurrence of each distinct line,
// in order of last occurrence. Lines are byte-exact, split on LF only.
const fs = require("node:fs");

// Resolve input/output pairs: no args means /input/*.in -> /output/*.out,
// otherwise argv[2] is the input and argv[3] (or a .out twin) the output.
const pairs = [];
if (process.argv.length > 2) {
  const inp = process.argv[2];
  pairs.push([inp, process.argv[3] || inp.replace(/\.in$/, ".out")]);
} else {
  const names = fs.readdirSync("/input");
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (name.endsWith(".in")) {
      pairs.push(["/input/" + name, "/output/" + name.slice(0, -3) + ".out"]);
    }
  }
}

for (let p = 0; p < pairs.length; p++) {
  const buf = fs.readFileSync(pairs[p][0]);
  const n = buf.length;
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, n);

  // Single line shortcut: the first LF is the final byte.
  let firstLf = 0;
  while (firstLf < n && bytes[firstLf] !== 10) firstLf++;
  if (firstLf === n - 1) {
    fs.writeFileSync(pairs[p][1], buf);
    continue;
  }

  // Forward scan: collect the start offset of every line.
  let starts = new Int32Array(1 << 20);
  let lineCount = 0;
  starts[lineCount++] = 0;
  for (let i = 0; i < n - 1; i++) {
    if (bytes[i] === 10) {
      if (lineCount === starts.length) {
        const grown = new Int32Array(starts.length * 2);
        grown.set(starts);
        starts = grown;
      }
      starts[lineCount++] = i + 1;
    }
  }

  // Seen-set for 1-2 byte lines: one bitmap slot per possible value.
  const tiny = new Uint8Array(65792);

  // Open-addressing hash table, interleaved [key, marker] pairs.
  // Marker 0 = empty, negative = -len for exact-packed 3-4 byte lines,
  // positive = offset+1 of a stored >=5 byte line with that hash key.
  let cap = 1024;
  while (cap < lineCount) cap <<= 1;
  let mask = cap - 1;
  let table = new Int32Array(cap * 2);
  let used = 0;

  // Output is filled backwards from the end, so walking lines in reverse
  // and keeping first sightings yields last-occurrence order directly.
  const out = Buffer.allocUnsafe(n);
  const outBytes = new Uint8Array(out.buffer, out.byteOffset, n);
  let cursor = n;

  for (let li = lineCount - 1; li >= 0; li--) {
    const start = starts[li];
    const end = li + 1 < lineCount ? starts[li + 1] - 1 : n - 1;
    const len = end - start;

    if (len <= 2) {
      // Bitmap lookup for tiny lines.
      const slot = len === 1 ? bytes[start] : 256 + (bytes[start] << 8) + bytes[start + 1];
      if (tiny[slot]) continue;
      tiny[slot] = 1;
    } else {
      // Build the table key: exact reversed pack for 3-4 bytes,
      // FNV-1a over little-endian words for longer lines.
      let key;
      if (len <= 4) {
        key =
          len === 3
            ? (bytes[start] << 16) | (bytes[start + 1] << 8) | bytes[start + 2]
            : (bytes[start] << 24) |
              (bytes[start + 1] << 16) |
              (bytes[start + 2] << 8) |
              bytes[start + 3];
      } else {
        let h = (2166136261 ^ len) | 0;
        if (len > 96) {
          // Sample 8 spread-out words instead of hashing every byte.
          const step = ((len - 4) / 7) | 0;
          for (let s = 0; s < 7; s++) {
            const o = start + s * step;
            h ^= bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24);
            h = Math.imul(h, 16777619);
          }
          const o = end - 4;
          h ^= bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24);
          h = Math.imul(h, 16777619);
        } else {
          const wordEnd = start + (len & ~3);
          for (let o = start; o < wordEnd; o += 4) {
            h ^= bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24);
            h = Math.imul(h, 16777619);
          }
          for (let o = wordEnd; o < end; o++) {
            h ^= bytes[o];
            h = Math.imul(h, 16777619);
          }
        }
        key = h;
      }

      // Grow and rehash inline once the table passes 70% full.
      if (used * 10 > cap * 7) {
        const old = table;
        cap <<= 1;
        mask = cap - 1;
        table = new Int32Array(cap * 2);
        for (let i = 0; i < old.length; i += 2) {
          const marker = old[i + 1];
          if (marker === 0) continue;
          const oldKey = old[i];
          let x = marker < 0 ? oldKey ^ -marker : oldKey;
          x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
          x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
          x ^= x >>> 15;
          let idx = (x & mask) * 2;
          while (table[idx + 1] !== 0) {
            idx += 2;
            if (idx === cap * 2) idx = 0;
          }
          table[idx] = oldKey;
          table[idx + 1] = marker;
        }
      }

      // Probe for this line; duplicates are skipped, new lines inserted.
      let x = len <= 4 ? key ^ len : key;
      x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
      x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
      x ^= x >>> 15;
      let idx = (x & mask) * 2;
      const slotLimit = cap * 2;
      let duplicate = false;
      for (;;) {
        const marker = table[idx + 1];
        if (marker === 0) {
          table[idx] = key;
          table[idx + 1] = len <= 4 ? -len : start + 1;
          used++;
          break;
        }
        if (len <= 4) {
          if (marker === -len && table[idx] === key) {
            duplicate = true;
            break;
          }
        } else if (marker > 0 && table[idx] === key) {
          // Same hash: confirm with a full byte comparison. The stored
          // line must also end with LF right after the same length.
          const other = marker - 1;
          if (bytes[other + len] === 10) {
            let same = true;
            if (len <= 24) {
              for (let o = 0; o < len; o++) {
                if (bytes[start + o] !== bytes[other + o]) {
                  same = false;
                  break;
                }
              }
            } else if (buf.compare(buf, other, other + len, start, end) !== 0) {
              same = false;
            }
            if (same) {
              duplicate = true;
              break;
            }
          }
        }
        idx += 2;
        if (idx === slotLimit) idx = 0;
      }
      if (duplicate) continue;
    }

    // Keep this line: copy it (plus its LF) backwards into the output.
    cursor -= len + 1;
    if (len <= 24) {
      for (let o = 0; o < len; o++) outBytes[cursor + o] = bytes[start + o];
      outBytes[cursor + len] = 10;
    } else {
      buf.copy(out, cursor, start, end + 1);
    }
  }

  fs.writeFileSync(pairs[p][1], out.subarray(cursor));
}
