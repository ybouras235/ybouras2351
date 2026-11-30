import { type DynamicModule, Global, Module } from '@nestjs/common';
import { type Env } from './env.schema';

/** Jeton d'injection de la configuration validée. Usage : `@Inject(APP_CONFIG) config: Env`. */
export const APP_CONFIG = Symbol('APP_CONFIG');

@Global()
@Module({})
export class AppConfigModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppConfigModule,
      providers: [{ provide: APP_CONFIG, useValue: Object.freeze({ ...env }) }],
      exports: [APP_CONFIG],
    };
  }
}
