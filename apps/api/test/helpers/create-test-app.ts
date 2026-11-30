import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { type Env } from '../../src/config/env.schema';

/** Démarre l'application HTTP complète (mêmes modules et configuration qu'en production). */
export async function createTestApp(env: Env): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, env);
  await app.init();
  return app;
}

/** Client HTTP Supertest typé vers l'application de test. */
export function api(app: INestApplication): ReturnType<typeof request> {
  return request(app.getHttpServer() as App);
}
