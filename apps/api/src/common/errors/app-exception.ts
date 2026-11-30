import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Exception métier portant un code stable, exposé au client dans le champ `code`
 * de la réponse problem+json (ex. CURRENCY_MISMATCH, PAYMENT_EXCEEDS_BALANCE).
 */
export class AppException extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, status);
  }
}
