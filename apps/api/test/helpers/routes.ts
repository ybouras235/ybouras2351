import { type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { IS_PUBLIC, REQUIRED_PERMISSION } from '../../src/common/auth/decorators';

export interface RouteInfo {
  method: string;
  path: string;
  isPublic: boolean;
  permission: string | undefined;
}

const join = (...parts: string[]) =>
  `/${parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/')}`;

/** Liste toutes les routes HTTP déclarées par les contrôleurs de l'application. */
export function listRoutes(app: INestApplication): RouteInfo[] {
  const discovery = app.get(DiscoveryService);
  const scanner = app.get(MetadataScanner);
  const reflector = app.get(Reflector);
  const routes: RouteInfo[] = [];

  for (const wrapper of discovery.getControllers()) {
    const { instance, metatype } = wrapper;
    if (!instance || !metatype) continue;
    const prototype = Object.getPrototypeOf(instance) as object;
    const controllerPath =
      (Reflect.getMetadata(PATH_METADATA, metatype) as string | undefined) ?? '';
    const version = (Reflect.getMetadata(VERSION_METADATA, metatype) as string | undefined) ?? '1';

    for (const name of scanner.getAllMethodNames(prototype)) {
      const handler = (prototype as Record<string, unknown>)[name] as (
        ...args: unknown[]
      ) => unknown;
      const methodPath = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      if (methodPath === undefined || method === undefined) continue;
      routes.push({
        method: RequestMethod[method],
        path: join('api', `v${version}`, controllerPath, methodPath),
        isPublic:
          reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [handler, metatype]) === true,
        permission: reflector.get<string | undefined>(REQUIRED_PERMISSION, handler),
      });
    }
  }
  return routes;
}
