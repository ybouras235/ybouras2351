import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/**
 * Hachage des mots de passe en argon2id (paramètres minimaux recommandés par l'OWASP :
 * 19 Mio de mémoire, 2 itérations, parallélisme 1).
 */
const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /**
   * Vérification factice, en temps comparable à une vraie, lorsque le compte n'existe pas :
   * la durée de réponse ne révèle pas l'existence d'un email.
   */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('financepilot-dummy-password-for-timing');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
