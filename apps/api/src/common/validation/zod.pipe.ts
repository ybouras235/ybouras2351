import { type PipeTransform } from '@nestjs/common';
import { type z } from 'zod';

/**
 * Valide et normalise une entrée avec un schéma Zod partagé (packages/contracts).
 * En cas d'échec, la ZodError est convertie en 400 VALIDATION_FAILED par ProblemDetailsFilter.
 */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    return this.schema.parse(value);
  }
}
