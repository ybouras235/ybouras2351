import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { ConfigValidationError, validateEnv } from './config/env.schema';
import { loadRootEnvFile } from './config/load-env-file';

async function bootstrap(): Promise<void> {
  loadRootEnvFile();
  const env = validateEnv(process.env);

  const app = await NestFactory.create(AppModule.forRoot(env), { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app, env);

  await app.listen(env.API_PORT);
  app.get(Logger).log(`API FinancePilot démarrée sur le port ${env.API_PORT}`, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  // Avant l'initialisation du logger : sortie brute, lisible, puis arrêt.
  const message = error instanceof ConfigValidationError ? error.message : String(error);
  process.stderr.write(`Échec du démarrage de l'API.\n${message}\n`);
  process.exit(1);
});
