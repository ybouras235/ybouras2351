import { type SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { z } from 'zod';

/**
 * Convertit un schéma Zod partagé (packages/contracts) en schéma OpenAPI,
 * pour que la documentation Swagger reste alignée sur les contrats réellement validés.
 */
export function zodToOpenApi(schema: z.ZodType, io: 'input' | 'output' = 'output'): SchemaObject {
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io,
    // Les transformations (ex. texte vide → null) ne sont pas représentables : on les ignore.
    unrepresentable: 'any',
  });
  return jsonSchema as SchemaObject;
}
