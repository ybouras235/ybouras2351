import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { ConfigValidationError, validateEnv } from './config/env.schema';
import { loadRootEnvFile } from './config/load-env-file';
import { WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  loadRootEnvFile();
  const env = validateEnv(process.env);

  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(env), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  app.get(Logger).log('Worker FinancePilot démarré', 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof ConfigValidationError ? error.message : String(error);
  process.stderr.write(`Échec du démarrage du worker.\n${message}\n`);
  process.exit(1);
});
