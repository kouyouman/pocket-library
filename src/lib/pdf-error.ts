export class PdfImportError extends Error {
  readonly stage: string;
  readonly page?: number;
  readonly detail: string;
  constructor(error: unknown, stage: string, page?: number) {
    super('pdf-processing-failed');
    this.name = 'PdfImportError'; this.stage = stage; this.page = page;
    this.detail = (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).replace(/[\u0000-\u001f]/g, ' ').slice(0, 240);
  }
}
export function pdfError(error: unknown, stage: string, page?: number): Error {
  if (error instanceof PdfImportError || (error instanceof Error && (/^pdf-/.test(error.message) || error.name === 'AbortError'))) return error;
  return new PdfImportError(error, stage, page);
}
export function pdfErrorDetail(error: PdfImportError): string {
  return `[${error.stage}${error.page ? ` / page ${error.page}` : ''} / ${error.detail}]`;
}
