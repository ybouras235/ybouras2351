// Attend qu'un fichier existe (ex. dist/worker.js produit par `nest start --watch`), 2 minutes au plus.
import { existsSync } from 'node:fs';

const [file] = process.argv.slice(2);
const deadline = Date.now() + 120_000;
while (!existsSync(file)) {
  if (Date.now() > deadline) {
    process.stderr.write(`Fichier introuvable après 2 minutes : ${file}\n`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}
