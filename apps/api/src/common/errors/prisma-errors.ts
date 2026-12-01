import { Prisma } from '@prisma/client';

/** Violation d'une contrainte d'unicité (ex. nom de compte déjà utilisé dans l'organisation). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
