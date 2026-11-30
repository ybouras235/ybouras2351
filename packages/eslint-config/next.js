import globals from 'globals';
import { base } from './base.js';

/** @param {{ tsconfigRootDir: string }} options */
export function next(options) {
  return [
    ...base(options),
    { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  ];
}
