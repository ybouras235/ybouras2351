import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MoneyError } from '@financepilot/money';
import { ThrottlerException } from '@nestjs/throttler';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppException } from '../errors/app-exception';
import { ProblemDetailsFilter } from './problem-details.filter';

// Les erreurs 5xx sont journalisées par le filtre : silence pendant les tests.
Logger.overrideLogger(false);

const filter = new ProblemDetailsFilter();

describe('ProblemDetailsFilter.toProblem', () => {
  it('convertit une erreur Zod en 400 VALIDATION_FAILED avec le détail des champs', () => {
    const result = z.object({ amount: z.string() }).safeParse({ amount: 12 });
    const problem = filter.toProblem(result.error);
    expect(problem).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      title: 'Bad Request',
      type: 'https://docs.financepilot.app/errors/validation-failed',
    });
    expect(problem.errors).toEqual([
      expect.objectContaining({ path: 'amount', code: 'invalid_type' }),
    ]);
  });

  it('expose le code d’une erreur monétaire (ex. CURRENCY_MISMATCH)', () => {
    const problem = filter.toProblem(new MoneyError('CURRENCY_MISMATCH', 'MAD vs EUR'));
    expect(problem).toMatchObject({ status: 400, code: 'CURRENCY_MISMATCH', detail: 'MAD vs EUR' });
  });

  it('expose le code d’une exception métier', () => {
    const problem = filter.toProblem(
      new AppException(
        'PAYMENT_EXCEEDS_BALANCE',
        'Paiement supérieur au solde',
        HttpStatus.CONFLICT,
      ),
    );
    expect(problem).toMatchObject({ status: 409, code: 'PAYMENT_EXCEEDS_BALANCE' });
  });

  it('traduit la limitation de débit en 429 RATE_LIMITED', () => {
    expect(filter.toProblem(new ThrottlerException())).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
    });
  });

  it('mappe les exceptions HTTP standard vers un code par défaut', () => {
    expect(filter.toProblem(new NotFoundException())).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(filter.toProblem(new BadRequestException(['a', 'b']))).toMatchObject({
      status: 400,
      detail: 'a, b',
    });
    expect(filter.toProblem(new BadRequestException('simple'))).toMatchObject({ detail: 'simple' });
  });

  it('utilise HTTP_<statut> pour un statut sans code connu', () => {
    expect(filter.toProblem(new HttpException({ other: true }, 418))).toMatchObject({
      status: 418,
      code: 'HTTP_418',
    });
  });

  it('masque le détail des erreurs inattendues', () => {
    const problem = filter.toProblem(new Error('secret de connexion: postgres://admin:pw@db'));
    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(JSON.stringify(problem)).not.toContain('postgres://');
  });
});

describe('ProblemDetailsFilter.catch', () => {
  it('écrit une réponse problem+json avec l’instance et l’identifiant de requête', () => {
    const json = vi.fn();
    const type = vi.fn(() => ({ json }));
    const status = vi.fn(() => ({ type }));
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ originalUrl: '/api/v1/x', id: 'req-12345678' }),
        getResponse: () => ({ status }),
      }),
    };
    filter.catch(new Error('boom'), host as never);
    expect(status).toHaveBeenCalledWith(500);
    expect(type).toHaveBeenCalledWith('application/problem+json');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        instance: '/api/v1/x',
        requestId: 'req-12345678',
        code: 'INTERNAL_ERROR',
      }),
    );
  });
});
