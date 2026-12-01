import { describe, expect, it } from 'vitest';
import { computeBalance } from '../../accounts/domain/balance';
import { computeDedupHash, normalizeDescription } from './dedup-hash';
import { checkAccount, checkCategory, lifecycle, resolveDirection } from './transaction-rules';

describe('resolveDirection', () => {
  it('impose le sens des revenus et des dépenses, exige un sens pour un ajustement', () => {
    expect(resolveDirection('INCOME', 'OUT')).toBe('IN');
    expect(resolveDirection('EXPENSE', undefined)).toBe('OUT');
    expect(resolveDirection('ADJUSTMENT', 'OUT')).toBe('OUT');
    expect(resolveDirection('ADJUSTMENT', undefined)).toBe('DIRECTION_REQUIRED');
  });
});

describe('checkAccount', () => {
  const account = { isActive: true, openingBalanceDate: '2026-01-01' };
  it('refuse un compte inactif ou une date antérieure au solde initial', () => {
    expect(checkAccount({ account, date: '2026-01-01' })).toBeNull();
    expect(checkAccount({ account, date: '2025-12-31' })).toBe('DATE_BEFORE_OPENING_BALANCE');
    expect(checkAccount({ account: { ...account, isActive: false }, date: '2026-06-01' })).toBe(
      'ACCOUNT_INACTIVE',
    );
  });
});

describe('checkCategory', () => {
  it('accepte l’absence de catégorie et une catégorie de même nature', () => {
    expect(checkCategory({ type: 'EXPENSE', category: null })).toBeNull();
    expect(
      checkCategory({ type: 'INCOME', category: { kind: 'INCOME', archived: false } }),
    ).toBeNull();
  });

  it('refuse une nature différente, une catégorie archivée, ou une catégorie sur un transfert', () => {
    expect(checkCategory({ type: 'INCOME', category: { kind: 'EXPENSE', archived: false } })).toBe(
      'CATEGORY_KIND_MISMATCH',
    );
    expect(checkCategory({ type: 'EXPENSE', category: { kind: 'INCOME', archived: false } })).toBe(
      'CATEGORY_KIND_MISMATCH',
    );
    expect(checkCategory({ type: 'EXPENSE', category: { kind: 'EXPENSE', archived: true } })).toBe(
      'CATEGORY_ARCHIVED',
    );
    expect(
      checkCategory({ type: 'TRANSFER', category: { kind: 'EXPENSE', archived: false } }),
    ).toBe('CATEGORY_NOT_ALLOWED');
    expect(
      checkCategory({ type: 'ADJUSTMENT', category: { kind: 'EXPENSE', archived: false } }),
    ).toBe('CATEGORY_NOT_ALLOWED');
  });
});

describe('cycle de vie', () => {
  it('ne modifie, ne supprime et ne valide que les brouillons', () => {
    for (const check of [lifecycle.canEdit, lifecycle.canDelete, lifecycle.canValidate]) {
      expect(check('DRAFT')).toBeNull();
      expect(check('VALIDATED')).toBe('TRANSACTION_NOT_DRAFT');
      expect(check('VOIDED')).toBe('TRANSACTION_NOT_DRAFT');
    }
  });

  it('annule un brouillon ou une écriture validée, une seule fois', () => {
    expect(lifecycle.canVoid('DRAFT')).toBeNull();
    expect(lifecycle.canVoid('VALIDATED')).toBeNull();
    expect(lifecycle.canVoid('VOIDED')).toBe('TRANSACTION_ALREADY_VOIDED');
  });
});

describe('détection des doublons', () => {
  const base = {
    accountId: 'a',
    date: '2026-12-01',
    amount: '8000.0000',
    direction: 'OUT' as const,
    description: 'Loyer Décembre',
    externalRef: null,
  };

  it('normalise casse, accents, ponctuation et espaces', () => {
    expect(normalizeDescription('  Loyer   Décembre. ')).toBe('loyer decembre');
    expect(computeDedupHash(base)).toBe(
      computeDedupHash({ ...base, description: 'LOYER decembre !' }),
    );
  });

  it('distingue compte, date, montant, sens et référence', () => {
    const hash = computeDedupHash(base);
    expect(computeDedupHash({ ...base, accountId: 'b' })).not.toBe(hash);
    expect(computeDedupHash({ ...base, date: '2026-12-02' })).not.toBe(hash);
    expect(computeDedupHash({ ...base, amount: '8000.0100' })).not.toBe(hash);
    expect(computeDedupHash({ ...base, direction: 'IN' })).not.toBe(hash);
    expect(computeDedupHash({ ...base, externalRef: 'VIR-123' })).not.toBe(hash);
  });
});

describe('computeBalance', () => {
  it('solde initial + entrées − sorties, en décimal exact', () => {
    expect(
      computeBalance({
        currency: 'MAD',
        openingBalance: '1000.1000',
        totalIn: '0.2000',
        totalOut: '500.3000',
      }).toString(),
    ).toBe('500.00');
    expect(
      computeBalance({
        currency: 'MAD',
        openingBalance: '0',
        totalIn: '0',
        totalOut: '120',
      }).toString(),
    ).toBe('-120.00');
  });
});
