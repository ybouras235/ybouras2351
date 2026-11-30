import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { type ProblemDetails } from '@financepilot/contracts';
import { MoneyError } from '@financepilot/money';
import { ThrottlerException } from '@nestjs/throttler';
import { type Request, type Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { ZodError } from 'zod';
import { AppException } from '../errors/app-exception';

const PROBLEM_TYPE_BASE = 'https://docs.financepilot.app/errors/';

/** Code métier par défaut selon le statut HTTP lorsque l'exception n'en fournit pas. */
const DEFAULT_CODES: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};

/**
 * Transforme toute exception en réponse RFC 9457 (application/problem+json).
 * Les erreurs inattendues sont journalisées avec leur pile, mais seul un message générique
 * est renvoyé au client (aucune fuite d'information interne).
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request & { id?: unknown }>();
    const response = context.getResponse<Response>();

    const problem = this.toProblem(exception);
    problem.instance = request.originalUrl;
    if (typeof request.id === 'string') problem.requestId = request.id;

    if (problem.status >= 500) {
      this.logger.error(
        { err: exception, requestId: problem.requestId },
        'Erreur inattendue lors du traitement de la requête',
      );
    }

    response.status(problem.status).type('application/problem+json').json(problem);
  }

  toProblem(exception: unknown): ProblemDetails {
    if (exception instanceof ZodError) {
      return this.build(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Données invalides', {
        errors: exception.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        })),
      });
    }

    if (exception instanceof MoneyError) {
      return this.build(HttpStatus.BAD_REQUEST, exception.code, exception.message);
    }

    if (exception instanceof ThrottlerException) {
      return this.build(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        'Trop de requêtes, veuillez réessayer plus tard',
      );
    }

    if (exception instanceof AppException) {
      return this.build(exception.getStatus(), exception.code, exception.message);
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return this.build(
        status,
        DEFAULT_CODES[status] ?? `HTTP_${status}`,
        this.messageOf(exception),
      );
    }

    return this.build(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'INTERNAL_ERROR',
      'Une erreur interne est survenue',
    );
  }

  private build(
    status: number,
    code: string,
    detail: string,
    extra: Pick<ProblemDetails, 'errors'> = {},
  ): ProblemDetails {
    return {
      type: `${PROBLEM_TYPE_BASE}${code.toLowerCase().replaceAll('_', '-')}`,
      title: STATUS_CODES[status] ?? 'Error',
      status,
      code,
      detail,
      ...extra,
    };
  }

  private messageOf(exception: HttpException): string {
    const body = exception.getResponse();
    if (typeof body === 'string') return body;
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.map(String).join(', ');
    return exception.message;
  }
}
