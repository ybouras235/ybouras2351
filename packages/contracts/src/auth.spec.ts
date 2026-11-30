import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema, resetPasswordSchema } from './auth.js';
import {
  createInvitationSchema,
  createOrganizationSchema,
  updateOrganizationSchema,
} from './organizations.js';

describe('registerSchema', () => {
  it('normalise l’email et applique la langue par défaut', () => {
    expect(
      registerSchema.parse({
        fullName: ' Amina ',
        email: ' Amina@Exemple.MA ',
        password: 'x'.repeat(12),
      }),
    ).toEqual({
      fullName: 'Amina',
      email: 'amina@exemple.ma',
      password: 'x'.repeat(12),
      locale: 'fr',
    });
  });

  it('exige un mot de passe de 12 à 128 caractères', () => {
    const base = { fullName: 'Amina', email: 'a@b.ma' };
    expect(registerSchema.safeParse({ ...base, password: 'x'.repeat(11) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'x'.repeat(129) }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ token: 't'.repeat(43), password: 'court' }).success,
    ).toBe(false);
  });

  it('refuse un email invalide et une langue inconnue', () => {
    const base = { fullName: 'Amina', password: 'x'.repeat(12) };
    expect(registerSchema.safeParse({ ...base, email: 'pas-un-email' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, email: 'a@b.ma', locale: 'de' }).success).toBe(
      false,
    );
  });
});

describe('loginSchema', () => {
  it('accepte tout mot de passe non vide', () => {
    expect(loginSchema.safeParse({ email: 'a@b.ma', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.ma', password: '' }).success).toBe(false);
  });
});

describe('createOrganizationSchema', () => {
  it('applique les valeurs par défaut marocaines', () => {
    expect(createOrganizationSchema.parse({ legalName: '[DEMO] Atlas SARL' })).toMatchObject({
      legalName: '[DEMO] Atlas SARL',
      countryCode: 'MA',
      baseCurrency: 'MAD',
      timezone: 'Africa/Casablanca',
      locale: 'fr',
      fiscalYearStartMonth: 1,
    });
  });

  it('convertit les champs texte vides en null', () => {
    const parsed = createOrganizationSchema.parse({
      legalName: 'Atlas',
      tradeName: '  ',
      email: '',
    });
    expect(parsed.tradeName).toBeNull();
    expect(parsed.email).toBeNull();
  });

  it('refuse un fuseau, une devise ou un mois invalides', () => {
    expect(
      createOrganizationSchema.safeParse({ legalName: 'Atlas', timezone: 'Mars/Olympus' }).success,
    ).toBe(false);
    expect(
      createOrganizationSchema.safeParse({ legalName: 'Atlas', baseCurrency: 'XYZ' }).success,
    ).toBe(false);
    expect(
      createOrganizationSchema.safeParse({ legalName: 'Atlas', fiscalYearStartMonth: 13 }).success,
    ).toBe(false);
  });

  it('autorise les mises à jour partielles', () => {
    expect(updateOrganizationSchema.parse({ industry: 'Commerce' })).toEqual({
      industry: 'Commerce',
    });
  });
});

describe('createInvitationSchema', () => {
  it('valide l’email et le rôle', () => {
    expect(createInvitationSchema.parse({ email: 'X@Y.MA', role: 'ACCOUNTANT' })).toEqual({
      email: 'x@y.ma',
      role: 'ACCOUNTANT',
    });
    expect(createInvitationSchema.safeParse({ email: 'x@y.ma', role: 'GOD' }).success).toBe(false);
  });
});
