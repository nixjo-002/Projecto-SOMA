// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useGroupPageLogic } from './useGroupPageLogic';

vi.mock('next/navigation', () => ({
    useParams: () => ({ slug: 'sol' }),
    useRouter: () => ({}),
    useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock('@/context/TimeContext', () => {
    const currentTime = new Date('2027-01-01T12:00:00Z');
    return { useTime: () => ({ currentTime, now: () => currentTime }) };
});

afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
});

it('cambia las pestañas del grupo sin volver a cargar los socios y sin salir de una ficha', async () => {
    history.replaceState(null, '', '/admin/groups/sol?tab=overview');
    const request = vi.fn(async () => ({ json: async () => ({ id: 'sol', cycle_year: 2027, members: [], fees: [] }) }));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('scrollTo', vi.fn());
    const { result, rerender, unmount } = renderHook(useGroupPageLogic);
    await waitFor(() => expect(result.current.loading).toBe(false));
    const count = request.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    const select = (detail: string) => window.dispatchEvent(new CustomEvent('soma:group-tab', { cancelable: true, detail }));
    for (const tab of ['reportes', 'config', 'overview']) {
        act(() => { expect(select(tab)).toBe(false); });
        rerender();
        expect(result.current.activeTab).toBe(tab);
    }
    expect(request).toHaveBeenCalledTimes(count);
    expect(select('pagos')).toBe(true);
    history.replaceState(null, '', '?tab=overview&member=2');
    expect(select('config')).toBe(true);
    expect(location.search).toContain('member=2');
    unmount();
    history.replaceState(null, '', '?tab=overview');
    expect(select('config')).toBe(true);
});

it('entra al resumen sin descargar cargos individuales y los recupera al abrir Miembros', async () => {
    history.replaceState(null, '', '/admin/groups/sol?tab=reportes');
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        calls.push(url);
        return { json: async () => ({ id: 'sol', cycle_year: 2027, members: [], fees: [{ id: 'cargo' }] }) };
    }));
    const { result, rerender } = renderHook(useGroupPageLogic);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(calls.some(url => url.includes('/fees?'))).toBe(false);
    history.replaceState(null, '', '/admin/groups/sol?tab=overview');
    rerender();
    await waitFor(() => expect(result.current.fees).toHaveLength(1));
    expect(calls.filter(url => url.includes('/fees?'))).toHaveLength(1);
});
