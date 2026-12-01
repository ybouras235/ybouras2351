import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { type Browser, chromium } from 'playwright-core';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { escapeHtml } from './domain/render';

/**
 * Rendu HTML → PDF par Chromium (ADR 0009) : mise en page CSS, arabe et RTL corrects.
 * Un navigateur est lancé au premier rapport puis réutilisé ; chaque rendu a son propre contexte,
 * sans réseau ni JavaScript (le HTML est entièrement produit et échappé par le serveur).
 */
@Injectable()
export class PdfService implements OnModuleDestroy {
  private readonly logger = new Logger(PdfService.name);
  private browser: Promise<Browser> | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: Env) {}

  async render(html: string, options: { footer: string; rtl: boolean }): Promise<Buffer> {
    const browser = await this.launch();
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true });
    try {
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '16mm', bottom: '18mm', left: '14mm', right: '14mm' },
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div dir="${options.rtl ? 'rtl' : 'ltr'}" style="font-family:'DejaVu Sans',sans-serif;font-size:8px;color:#666;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><bdi>${escapeHtml(options.footer)}</bdi><span dir="ltr"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      });
    } finally {
      await context.close();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.browser) await (await this.browser).close().catch(() => undefined);
  }

  private launch(): Promise<Browser> {
    this.browser ??= chromium
      .launch({
        headless: true,
        ...(this.config.PDF_CHROMIUM_PATH ? { executablePath: this.config.PDF_CHROMIUM_PATH } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      })
      .then((browser) => {
        browser.on('disconnected', () => {
          this.browser = null;
        });
        return browser;
      })
      .catch((error: unknown) => {
        this.browser = null;
        this.logger.error({ err: error }, 'Chromium indisponible pour les rapports PDF');
        throw error;
      });
    return this.browser;
  }
}
