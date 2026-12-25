import { describe, expect, it } from 'vitest';
import { accountChoices, accountPhrase, accountQuery, selectedAccount } from './memberAccount';

const accounts = [{ id: 'a2', label: 'Cuenta 2', fullName: 'Pérez López - Cuenta 2 de Ana María' }];

describe('cuenta adicional en el panel del socio', () => {
    it('solo usa la cuenta guardada si es una de las suyas', () => {
        expect(selectedAccount('a2', accounts)?.label).toBe('Cuenta 2');
        expect(selectedAccount('otra', accounts)).toBeNull();
        expect(selectedAccount(null, accounts)).toBeNull();
        expect(selectedAccount('a2', [])).toBeNull();
    });

    it('agrega ?cuenta solo cuando mira la cuenta adicional', () => {
        expect(accountQuery(null)).toBe('');
        expect(accountQuery('a2')).toBe('?cuenta=a2');
    });

    it('suma las cuentas a su cargo después de las adicionales, sin repetir', () => {
        const choices = accountChoices({
            extraAccounts: accounts,
            managed: [{ id: 'a2', label: 'Repetida' }, { id: 'h1', label: 'Pérez Mora - Mateo José' }],
        });
        expect(choices.map((a) => a.id)).toEqual(['a2', 'h1']);
        expect(choices[1]).toEqual({ id: 'h1', label: 'Pérez Mora - Mateo José', fullName: 'Pérez Mora - Mateo José', managed: true });
        expect(accountChoices(null)).toEqual([]);
        expect(accountChoices({ managed: [{ id: 'h1', label: 'X' }] })[0].managed).toBe(true);
    });

    it('la nombra en una frase según el tipo', () => {
        expect(accountPhrase(accounts[0])).toBe('tu cuenta 2');
        expect(accountPhrase({ id: 'h1', label: 'Pérez Mora - Mateo José', fullName: '', managed: true })).toBe('Pérez Mora - Mateo José');
    });
});
