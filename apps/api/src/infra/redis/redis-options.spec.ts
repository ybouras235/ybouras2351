import { describe, expect, it } from 'vitest';
import { redisOptionsFromUrl } from './redis-options';

describe('redisOptionsFromUrl', () => {
  it('lit hôte, port et base par défaut', () => {
    expect(redisOptionsFromUrl('redis://localhost')).toEqual({
      host: 'localhost',
      port: 6379,
      db: 0,
    });
  });

  it('lit identifiants, base et TLS', () => {
    expect(redisOptionsFromUrl('rediss://user:p%40ss@cache.example.com:6380/2')).toEqual({
      host: 'cache.example.com',
      port: 6380,
      db: 2,
      username: 'user',
      password: 'p@ss',
      tls: {},
    });
  });

  it('ignore une base non numérique', () => {
    expect(redisOptionsFromUrl('redis://localhost:6379/abc').db).toBe(0);
  });
});
