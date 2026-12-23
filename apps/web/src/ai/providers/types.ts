import type { ZodType } from 'zod';

export interface AIProviderOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIProvider {
  readonly name: string;

  completeStructured<T>(
    prompt: string,
    schema: ZodType<T>,
    options?: AIProviderOptions,
  ): Promise<T>;
}
