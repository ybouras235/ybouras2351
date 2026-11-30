import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

let cached: string | undefined;

/** Version applicative : variable APP_VERSION (ex. SHA Git en CI) ou version du package.json. */
export function appVersion(): string {
  if (cached !== undefined) return cached;
  let dir = __dirname;
  let found = '0.0.0';
  for (;;) {
    const candidate = join(dir, 'package.json');
    if (existsSync(candidate)) {
      const pkg = JSON.parse(readFileSync(candidate, 'utf8')) as {
        name?: string;
        version?: string;
      };
      if (pkg.name === '@financepilot/api' && pkg.version) {
        found = pkg.version;
        break;
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  cached = process.env.APP_VERSION ?? found;
  return cached;
}
