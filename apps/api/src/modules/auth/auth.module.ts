import { Global, Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { MailModule } from '../mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

@Global()
@Module({
  imports: [MailModule, AuditModule],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, TokenService],
  exports: [SessionService, TokenService, PasswordService],
})
export class AuthModule {}
