import globals from 'globals';
import { base } from './base.js';

/** @param {{ tsconfigRootDir: string }} options */
export function nest(options) {
  return [
    ...base(options),
    {
      languageOptions: { globals: { ...globals.node } },
      rules: {
        // Les classes Nest (modules, DTO) sont souvent vides ou statiques par conception.
        '@typescript-eslint/no-extraneous-class': 'off',
        // Les décorateurs Nest exigent des imports de valeurs, pas uniquement de types.
        '@typescript-eslint/consistent-type-imports': 'off',
        // Les options Nest sont déclarées comme classes mais s'utilisent comme interfaces.
        '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      },
    },
  ];
}
