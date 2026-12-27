import {
  evenLighting,
  invoiceRows,
  removeRules,
  hasHorizontalRules,
  retryTable,
  damagedTable,
} from './invoice-layout';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { IsBase64, MaxLength } from 'class-validator';

export class ReadInvoiceDto {
  @IsBase64() @MaxLength(8000000) file: string;
}
const model = join(homedir(), '.local/share/soma-ocr/spa.traineddata');
let running = false;

// Processes have no network, business files or inherited credentials. Data travels over pipes.
function tool(name: string, args: string[], bytes: Buffer, deadline: number) {
  const timeout = deadline - Date.now();
  if (timeout <= 0) throw new Error('timeout');
  return new Promise<Buffer>((resolve, reject) => {
    const bin = '/usr/bin/' + name;
    const child = execFile(
      '/usr/bin/bwrap',
      [
        '--unshare-all',
        '--die-with-parent',
        '--new-session',
        '--clearenv',
        '--ro-bind',
        '/usr/lib',
        '/usr/lib',
        '--symlink',
        'usr/lib',
        '/lib',
        '--symlink',
        'usr/lib',
        '/lib64',
        '--ro-bind',
        bin,
        bin,
        '--ro-bind',
        '/usr/bin/prlimit',
        '/usr/bin/prlimit',
        '--ro-bind-try',
        '/usr/share/fonts',
        '/usr/share/fonts',
        '--ro-bind-try',
        '/etc/fonts',
        '/etc/fonts',
        '--ro-bind-try',
        model,
        '/models/spa.traineddata',
        '--proc',
        '/proc',
        '--dev',
        '/dev',
        '--tmpfs',
        '/tmp',
        '--setenv',
        'OMP_THREAD_LIMIT',
        '1',
        '--setenv',
        'LANG',
        'C.UTF-8',
        '/usr/bin/prlimit',
        '--as=536870912',
        '--cpu=10',
        '--',
        bin,
        ...args,
      ],
      {
        encoding: 'buffer',
        timeout,
        killSignal: 'SIGKILL',
        maxBuffer: ['magick', 'pdftoppm'].includes(name)
          ? 6500000
          : name === 'tesseract'
            ? 500000
            : 150000,
        env: {},
      },
      (err, out) => (err ? reject(new Error('reader failed')) : resolve(out)),
    );
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(bytes);
  });
}
export async function readInvoice(file: string) {
  const input = Buffer.from(file, 'base64');
  const pdf = input.subarray(0, 5).toString() === '%PDF-';
  if (!pdf && !file.startsWith('/9j/') && !file.startsWith('iVBORw0KGgo'))
    throw new BadRequestException('Usa PDF, JPG o PNG.');
  if (running)
    throw new ServiceUnavailableException(
      'Ya hay una lectura en curso. Inténtalo en unos segundos.',
    );
  running = true;
  try {
    const deadline = Date.now() + 12000;
    const layouts: string[] = [];
    const alternates: string[] = [];
    const ocr = async (image: Buffer) => {
      if (!existsSync(model))
        throw new ServiceUnavailableException(
          'El lector local de fotos no está instalado.',
        );
      const args = [
        'stdin',
        'stdout',
        '--tessdata-dir',
        '/models',
        '-l',
        'spa',
        '--psm',
      ];
      let gray = image;
      if (!pdf) {
        try {
          gray = await tool(
            'magick',
            [
              '-limit',
              'thread',
              '1',
              '-limit',
              'disk',
              '0',
              file.startsWith('/9j/') ? 'jpeg:-' : 'png:-',
              '-auto-orient',
              '-resize',
              '2200x2200>',
              '-colorspace',
              'Gray',
              '-depth',
              '8',
              'pgm:-',
            ],
            image,
            deadline,
          );
          if (!hasHorizontalRules(gray)) {
            gray = await tool(
              'magick',
              [
                '-limit',
                'thread',
                '1',
                '-limit',
                'disk',
                '0',
                'pgm:-',
                '-deskew',
                '40%',
                '-depth',
                '8',
                'pgm:-',
              ],
              gray,
              deadline,
            );
          }
        } catch {
          // The primary reader can also decode the original on hosts without ImageMagick.
        }
      }
      const normalized = evenLighting(gray);
      const plain = (
        await tool(
          'tesseract',
          [...args, '6'],
          normalized === gray ? image : normalized,
          deadline,
        )
      ).toString();
      let rows = '';
      if (deadline - Date.now() > 1500 && (pdf || gray !== image)) {
        try {
          const sparse = await tool(
            'tesseract',
            [...args, '11', '-c', 'tessedit_create_tsv=1'],
            removeRules(normalized),
            deadline,
          );
          rows = invoiceRows(sparse.toString());
        } catch {
          // Sparse reading is optional. Keep the first pass if time runs out.
        }
      }
      let alternate = '';
      if (!pdf && Date.now() + 2000 < deadline && retryTable(rows)) {
        try {
          const fractional = /\b0[.,]\d{3}\s+[|/ ]*[a-z]/i.test(
            damagedTable(rows),
          );
          const enhanced = await tool(
            'magick',
            [
              '-limit',
              'thread',
              '1',
              '-limit',
              'disk',
              '0',
              file.startsWith('/9j/') ? 'jpeg:-' : 'png:-',
              '-auto-orient',
              ...(fractional
                ? ['-resize', '2600x2600', '-threshold', '70%']
                : [
                    '-resize',
                    '2200x2200>',
                    '-deskew',
                    '40%',
                    '-threshold',
                    '65%',
                  ]),
              '-colorspace',
              'Gray',
              '-depth',
              '8',
              'pgm:-',
            ],
            image,
            deadline,
          );
          const retry = await tool(
            'tesseract',
            [...args, '11', '-c', 'tessedit_create_tsv=1'],
            removeRules(enhanced),
            deadline,
          );
          alternate = damagedTable(invoiceRows(retry.toString()));
        } catch {
          // Optional contrast pass must not replace the original reading.
        }
      }
      if (alternate && alternate.length <= 20000) alternates.push(alternate);
      layouts.push(rows);
      return plain.trim() || rows;
    };
    const pages: string[] = [];
    if (pdf) {
      const info = (await tool('pdfinfo', ['-'], input, deadline)).toString();
      const count = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
      if (!count || count > 4)
        throw new BadRequestException('Usa un PDF de una a cuatro páginas.');
      for (let i = 1; i <= count; i++) {
        const range = ['-f', String(i), '-l', String(i)];
        const text = (
          await tool(
            'pdftotext',
            [...range, '-layout', '-', '-'],
            input,
            deadline,
          )
        ).toString();
        if (text.trim().length > 70 && /\d+[.,]\d{2}/.test(text)) {
          layouts.push('');
          pages.push(text.replace(/\f/g, ''));
          continue;
        }
        pages.push(
          await ocr(
            await tool(
              'pdftoppm',
              [...range, '-gray', '-scale-to', '2200', '-singlefile', '-'],
              input,
              deadline,
            ),
          ),
        );
      }
    } else pages.push(await ocr(input));
    const text = pages.join('\f').trim();
    if (!text || text.length > 60000)
      throw new BadRequestException(
        'No se pudo leer el detalle. Usa el XML o una imagen más clara.',
      );
    return {
      text,
      alternates,
      layouts: layouts.join('\n').length <= 60000 ? layouts : [],
    };
  } catch (e) {
    if (
      e instanceof BadRequestException ||
      e instanceof ServiceUnavailableException
    )
      throw e;
    throw new BadRequestException(
      'No se pudo procesar el archivo. Prueba con el XML o una foto más clara.',
    );
  } finally {
    running = false;
  }
}
