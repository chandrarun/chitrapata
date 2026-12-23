/**
 * Structured console logger for the Kannada News Agent.
 * Never log article bodies, secrets, or sensitive request headers.
 */

export type NewsAgentLogFields = Record<string, string | number | boolean | null | undefined>;

export function newsAgentLog(event: string, fields: NewsAgentLogFields = {}): void {
  const ts = new Date().toISOString();
  const parts = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v === null ? 'null' : String(v)}`);
  const line = parts.length
    ? `[NEWS_AGENT] [${ts}] ${event} ${parts.join(' ')}`
    : `[NEWS_AGENT] [${ts}] ${event}`;
  if (event.includes('FAILED') || event.includes('INVALID') || event.includes('EXHAUSTED')) {
    console.error(line);
  } else {
    console.log(line);
  }
}
