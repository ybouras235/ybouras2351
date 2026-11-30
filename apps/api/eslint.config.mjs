import { nest } from '@financepilot/eslint-config/nest';

export default [
  { ignores: ['prisma/migrations/**'] },
  ...nest({ tsconfigRootDir: import.meta.dirname }),
];
