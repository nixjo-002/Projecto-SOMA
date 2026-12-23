// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import StatementDownload, { sendStatementToApp, statementFilename } from './StatementDownload';

afterEach(() => vi.unstubAllGlobals());

describe('descargar el estado de cuenta', () => {
  it('usa el nombre que propone el servidor', () => {
    expect(statementFilename('attachment; filename="estado-de-cuenta-soma-2027-2027-01-15.pdf"')).toBe('estado-de-cuenta-soma-2027-2027-01-15.pdf');
    expect(statementFilename(null)).toBe('estado-de-cuenta.pdf');
  });

  it('pide el PDF de la cuenta adicional que se está mirando', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="x.pdf"' }),
      blob: async () => new Blob(['%PDF-'], { type: 'application/pdf' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }));
    render(<StatementDownload slug="soma-2027" account="cuenta-2" />);
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/user/groups/soma-2027/statement?cuenta=cuenta-2', { cache: 'no-store' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si falla lo dice, sin descargar nada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, headers: new Headers({ 'Content-Type': 'application/json' }) }));
    render(<StatementDownload slug="soma-2027" />);
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

it('entrega el archivo sin URL ni credenciales solo a una app que admite PDF', async () => {
  const postMessage = vi.fn();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  const pdf = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
  expect(await sendStatementToApp(pdf)).toBe(false);
  vi.stubGlobal('__somaStatement', true);
  await expect(sendStatementToApp(new Blob([]))).rejects.toThrow();
  await expect(sendStatementToApp(new Blob([new Uint8Array(6 * 1024 * 1024 + 1)]))).rejects.toThrow();
  expect(await sendStatementToApp(pdf)).toBe(true);
  expect(postMessage).toHaveBeenCalledTimes(1);
  expect(JSON.parse(postMessage.mock.calls[0][0])).toEqual({ type: 'soma.statement', pdf: btoa('%PDF-1.4') });
});
