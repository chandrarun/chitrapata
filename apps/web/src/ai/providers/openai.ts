import type { ZodType } from 'zod';
import type { AIProvider, AIProviderOptions } from './types.ts';

export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';
  private readonly apiKey?: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
  }

  async completeStructured<T>(
    _prompt: string,
    _schema: ZodType<T>,
    _options?: AIProviderOptions,
  ): Promise<T> {
    if (!this.apiKey) {
      throw new Error(
        'OpenAIProvider requires OPENAI_API_KEY. Use MockAIProvider for local/demo runs.',
      );
    }

    throw new Error(
      'OpenAIProvider is a Phase 3 stub. Wire real API integration in apps/agent NestJS service.',
    );
  }
}
