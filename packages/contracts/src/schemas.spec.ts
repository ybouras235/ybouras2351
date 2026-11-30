import { describe, expect, it } from 'vitest';
import { ISO_4217_CURRENCIES, isIsoCurrency } from './currencies.js';
import { DEFAULT_CURRENCY, LOCALES, ROLES, RTL_LOCALES, Role } from './enums.js';
import {
  businessDateSchema,
  decimalStringSchema,
  healthResponseSchema,
  moneySchema,
  paginationQuerySchema,
} from './schemas.js';

describe('decimalStringSchema', () => {
  it.each(['0', '-12', '1234.5', '999999999999999.9999', '0.0001'])('accepte %s', (value) => {
    expect(decimalStringSchema.safeParse(value).success).toBe(true);
  });

  it.each(['', '1.23456', '1e3', '12,5', ' 1', '1000000000000000', '.5', '+1'])(
    'refuse « %s »',
    (value) => {
      expect(decimalStringSchema.safeParse(value).success).toBe(false);
    },
  );

  it('refuse un montant transmis comme nombre JSON', () => {
    expect(moneySchema.safeParse({ amount: 12.5, currency: 'MAD' }).success).toBe(false);
  });
});

describe('moneySchema', () => {
  it('accepte un montant en MAD et refuse une devise inconnue', () => {
    expect(moneySchema.parse({ amount: '10.00', currency: 'MAD' })).toEqual({
      amount: '10.00',
      currency: 'MAD',
    });
    expect(moneySchema.safeParse({ amount: '10', currency: 'XYZ' }).success).toBe(false);
  });
});

describe('devises ISO 4217', () => {
  it('contient MAD, sans doublon', () => {
    expect(isIsoCurrency(DEFAULT_CURRENCY)).toBe(true);
    expect(isIsoCurrency('ABC')).toBe(false);
    expect(new Set(ISO_4217_CURRENCIES).size).toBe(ISO_4217_CURRENCIES.length);
  });
});

describe('businessDateSchema', () => {
  it('accepte AAAA-MM-JJ uniquement', () => {
    expect(businessDateSchema.safeParse('2026-02-28').success).toBe(true);
    expect(businessDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(businessDateSchema.safeParse('28/02/2026').success).toBe(false);
  });
});

describe('paginationQuerySchema', () => {
  it('applique les valeurs par défaut et convertit les chaînes de requête', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it('plafonne la taille de page à 100', () => {
    expect(paginationQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });
});

describe('healthResponseSchema', () => {
  it('valide une réponse de santé', () => {
    const payload = {
      status: 'ok',
      version: '0.0.0',
      uptimeSeconds: 1.5,
      checks: { database: 'up', redis: 'up' },
    };
    expect(healthResponseSchema.parse(payload)).toEqual(payload);
  });
});

describe('énumérations', () => {
  it('expose les 6 rôles du cahier des charges', () => {
    expect(ROLES).toEqual([
      Role.OWNER,
      Role.ADMIN,
      Role.FINANCE_MANAGER,
      Role.ACCOUNTANT,
      Role.ANALYST,
      Role.VIEWER,
    ]);
  });

  it('déclare l’arabe comme langue RTL', () => {
    expect(LOCALES).toContain('ar');
    expect(RTL_LOCALES).toEqual(['ar']);
  });
});
