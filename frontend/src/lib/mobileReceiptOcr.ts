import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { suggestReceiptAmount } from './manualReceiptAmount';

let running = false;

// Local Spanish model. No temp files, external uploads or OCR text in logs.
function recognize(image: Buffer, layout: boolean): Promise<string> {
  const args = ['stdin', 'stdout', '--tessdata-dir', join(homedir(), '.local/share/soma-ocr'),
    '-l', 'spa', '--psm', layout ? '6' : '7'];
  if (layout) args.push('-c', 'tessedit_create_tsv=1');
  return new Promise((resolve, reject) => {
    const child = execFile('tesseract', args, {
      timeout: 5500, maxBuffer: 512 * 1024, env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, OMP_THREAD_LIMIT: '1' },
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin?.on('error', reject);
    child.stdin?.end(image);
  });
}

export function amountRegion(tsv: string, height: number) {
  const rows = new Map<string, { text: string; top: number; bottom: number }>();
  for (const line of tsv.split('\n')) {
    const fields = line.split('\t');
    if (fields[0] !== '5' || !fields[11]?.trim()) continue;
    const key = fields.slice(1, 5).join('/');
    const y = Number(fields[7]);
    const bottom = y + Number(fields[9]);
    const row = rows.get(key) ?? { text: '', top: y, bottom };
    row.text = (row.text + ' ' + fields[11]).trim();
    row.top = Math.min(row.top, y);
    row.bottom = Math.max(row.bottom, bottom);
    rows.set(key, row);
  }
  // A large dollar sign can become S or $S. Only use it to locate a
  // standalone price. The cropped pass must actually see a dollar sign.
  const lines = [...rows.values()].map(row => {
    const text = row.text.replace(/^\$?S\s*(?=\d+[.,]\d{2}$)/, '$');
    return { ...row, text, inferred: text !== row.text };
  });
  const amount = suggestReceiptAmount(lines.map(row => row.text).join('\n'));
  if (!amount) return null;
  const row = lines.find(line => suggestReceiptAmount(line.text) === amount)
    ?? lines.find(line => suggestReceiptAmount('Monto ' + line.text) === amount);
  if (!row || row.top < 0 || row.bottom > height || row.bottom <= row.top) return null;
  const pad = Math.ceil((row.bottom - row.top) / 4);
  const top = Math.max(0, row.top - pad);
  return { amount, top, height: Math.min(height, row.bottom + pad) - top, inferred: row.inferred };
}

export function verifyStrip(check: string, region: { amount: number; inferred: boolean }) {
  const text = check.trim();
  if (region.inferred && !/^\$\s*\d+[.,]\d{2}$/.test(text)) return false;
  return suggestReceiptAmount('Monto\n' + text) === region.amount;
}

export async function readReceiptCents(jpeg: string): Promise<number | null> {
  if (running) return null;
  running = true;
  try {
    const { data, info } = await sharp(Buffer.from(jpeg, 'base64'), { limitInputPixels: 4000000 })
      .resize(1500, 2400, { fit: 'inside' }).grayscale().normalize().png().toBuffer({ resolveWithObject: true });
    const region = amountRegion(await recognize(data, true), info.height);
    if (!region) return null;
    const crop = sharp(data).extract({ left: 0, top: region.top, width: info.width, height: region.height })
      .resize(2000, 600, { fit: 'inside' });
    for (const threshold of [155, 185]) {
      const check = await recognize(await crop.clone().threshold(threshold).png().toBuffer(), false);
      if (verifyStrip(check, region)) return Math.round(region.amount * 100);
      // Retry only an unreadable strip or a missing currency symbol, never a conflicting amount.
      const value = suggestReceiptAmount('Monto\n' + check);
      if (value !== undefined && value !== region.amount) break;
    }
    return null;
  } catch {
    return null;
  } finally {
    running = false;
  }
}
