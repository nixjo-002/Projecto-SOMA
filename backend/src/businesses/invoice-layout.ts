// P5 grayscale from the sandbox. Mark long ruling lines before erasing them
// so vertical and horizontal segments still intersect during detection.
export function removeRules(image: Buffer) {
  const header = image
    .toString('ascii', 0, 48)
    .match(/^P5\s+(\d+)\s+(\d+)\s+255\s/);
  if (!header) return image;
  const w = Number(header[1]),
    h = Number(header[2]);
  const pixels = image.subarray(header[0].length);
  if (w * h !== pixels.length || Math.min(w, h) < 400) return image;
  const mask = Buffer.alloc(pixels.length);
  function scan(
    length: number,
    count: number,
    stride: number,
    step: number,
    limit: number,
  ) {
    for (let i = 0; i < count; i++) {
      let start = 0,
        last = -5;
      const base = i * step;
      for (let j = 0; j < length; j++) {
        if (pixels[base + j * stride] < 155) {
          if (j - last > 3) start = j;
          last = j;
        }
        if ((j - last === 3 || j === length - 1) && last - start > limit) {
          for (let r = start; r <= last; r++) mask[base + r * stride] = 1;
        }
      }
    }
  }
  scan(w, h, 1, w, w * 0.044);
  scan(h, w, w, 1, h * 0.022);
  const out = Buffer.from(image);
  for (let i = 0; i < pixels.length; i++)
    if (mask[i]) out[header[0].length + i] = 255;
  return out;
}

// Sparse OCR returns independent blocks. Reassemble words by their vertical
// centre and relative glyph height, then read each row from left to right.
export function invoiceRows(tsv: string) {
  const words = tsv
    .split('\n')
    .flatMap((row) => {
      const t = row.split('\t');
      if (t[0] !== '5' || !t[11]?.trim()) return [];
      const x = Number(t[6]),
        h = Number(t[9]),
        cy = Number(t[7]) + h / 2;
      return [{ x, h, cy, text: t[11].trim() }];
    })
    .sort((a, b) => a.cy - b.cy);
  const lines: { cy: number; h: number; words: typeof words }[] = [];
  for (const word of words) {
    let line = lines.at(-1);
    if (
      !line ||
      word.cy - line.cy > Math.max(3, Math.min(word.h, line.h) * 0.7)
    ) {
      line = { cy: word.cy, h: word.h, words: [] };
      lines.push(line);
    }
    line.words.push(word);
  }
  return lines
    .map((l) =>
      l.words
        .sort((a, b) => a.x - b.x)
        .map((w) => w.text)
        .join(' '),
    )
    .join('\n');
}

// Resampling a page that is already straight can blur decimal separators.
export function hasHorizontalRules(image: Buffer) {
  const header = image
    .toString('ascii', 0, 48)
    .match(/^P5\s+(\d+)\s+(\d+)\s+255\s/);
  if (!header) return false;
  const width = Number(header[1]);
  let count = 0;
  if (!width || width * Number(header[2]) !== image.length - header[0].length)
    return false;
  for (let y = header[0].length; y < image.length; y += width) {
    let run = 0;
    for (let i = 0; i < width; i++) {
      run = image[y + i] < 165 ? run + 1 : 0;
      if (run > width * 0.22) {
        if (++count >= 3) return true;
        break;
      }
    }
  }
  return false;
}

// Retry only damaged tables. Keep the extra pass out of headers and totals.
export function damagedTable(text: string) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) =>
    /precio total|cantidad.*descripci|principal.*auxili/i.test(l),
  );
  if (start < 0) return '';
  const body = lines.slice(start + 1);
  const end = body.findIndex((l) =>
    /ubtotal|forma de pago|informaci.n adicional|valor total/i.test(l),
  );
  const table = body.slice(0, end < 0 ? body.length : end).join('\n');
  if (!/\d[.,]\d{2}/.test(table)) return '';
  return table;
}

export function retryTable(text: string) {
  const body = damagedTable(text);
  if (!body) return false;
  return body
    .split('\n')
    .some(
      (row) =>
        /[a-z]{3}/i.test(row) &&
        /\d[.,]\d{2}/.test(row) &&
        (!/\b\d+[.,]0{2,6}\s+[^\d]/.test(row) ||
          !/[.,]\d{2}\s*$/.test(row) ||
          /\b0[.,]\d*[1-9]\d*\s+[^\d]/.test(row.split(/[a-z]{3}/i)[0])),
    );
}
