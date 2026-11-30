import { healthResponseSchema } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { zodToOpenApi } from './zod-to-openapi';

describe('zodToOpenApi', () => {
  it('produit un schéma OpenAPI sans clé $schema', () => {
    const schema = zodToOpenApi(healthResponseSchema);
    expect(schema).not.toHaveProperty('$schema');
    expect(schema.type).toBe('object');
    expect(schema.required).toEqual(['status', 'version', 'uptimeSeconds', 'checks']);
  });
});
