import type {
  NotificationEntityType,
  NotificationType,
  Prisma,
  PrismaClient,
  VerificationStatus,
} from '@prisma/client';
import { buildDedupeKey, notificationTitle } from './categories.js';

export type EmitNotificationInput = {
  type: NotificationType;
  title?: string;
  message: string;
  entityType: NotificationEntityType;
  entityId: string;
  entitySlug?: string | null;
  entityLabel?: string | null;
  imageUrl?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  verificationStatus?: VerificationStatus | null;
  deduplicationKey?: string;
  dedupeExtra?: string | null;
  metadata?: Record<string, unknown> | null;
  newsAgentRunId?: string | null;
};

export type EmitNotificationResult = {
  status: 'created' | 'skipped' | 'failed';
  notificationId?: string;
  error?: string;
};

export type NotificationEmitStats = {
  notificationsCreated: number;
  notificationsSkipped: number;
  notificationsFailed: number;
};

export function emptyNotificationEmitStats(): NotificationEmitStats {
  return { notificationsCreated: 0, notificationsSkipped: 0, notificationsFailed: 0 };
}

export function mergeEmitResult(
  stats: NotificationEmitStats,
  result: EmitNotificationResult,
): void {
  if (result.status === 'created') stats.notificationsCreated += 1;
  else if (result.status === 'skipped') stats.notificationsSkipped += 1;
  else stats.notificationsFailed += 1;
}

function isUniqueViolation(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    (e as { code?: string }).code === 'P2002'
  );
}

/**
 * Idempotent notification create. Never throws to callers.
 * On unique conflict → skipped. On other failure → outbox row + failed.
 */
export async function emitNotification(
  prisma: PrismaClient,
  input: EmitNotificationInput,
): Promise<EmitNotificationResult> {
  const deduplicationKey =
    input.deduplicationKey ??
    buildDedupeKey(input.type, input.entityId, input.dedupeExtra);

  const label = (input.entityLabel ?? input.entitySlug ?? input.entityId).slice(0, 200);
  const title = (input.title ?? notificationTitle(input.type, label)).slice(0, 300);
  const message = input.message.slice(0, 4000);

  const data: Prisma.NotificationCreateInput = {
    type: input.type,
    title,
    message,
    entityType: input.entityType,
    entityId: input.entityId,
    entitySlug: input.entitySlug ?? undefined,
    imageUrl: input.imageUrl ?? undefined,
    sourceUrl: input.sourceUrl ?? undefined,
    sourceName: input.sourceName ?? undefined,
    verificationStatus: input.verificationStatus ?? undefined,
    deduplicationKey,
    metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    newsAgentRunId: input.newsAgentRunId ?? undefined,
  };

  try {
    const row = await prisma.notification.create({ data });
    // Clear any prior outbox for this key
    await prisma.notificationOutbox
      .deleteMany({ where: { deduplicationKey } })
      .catch(() => undefined);
    return { status: 'created', notificationId: row.id };
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { status: 'skipped' };
    }
    const errMsg = e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500);
    const payload = {
      type: input.type,
      title,
      message,
      entityType: input.entityType,
      entityId: input.entityId,
      entitySlug: input.entitySlug ?? null,
      imageUrl: input.imageUrl ?? null,
      sourceUrl: input.sourceUrl ?? null,
      sourceName: input.sourceName ?? null,
      verificationStatus: input.verificationStatus ?? null,
      metadata: input.metadata ?? null,
      newsAgentRunId: input.newsAgentRunId ?? null,
    } as Prisma.InputJsonValue;
    try {
      await prisma.notificationOutbox.upsert({
        where: { deduplicationKey },
        create: {
          deduplicationKey,
          payload,
          attempts: 1,
          lastError: errMsg,
        },
        update: {
          attempts: { increment: 1 },
          lastError: errMsg,
          payload,
        },
      });
    } catch {
      /* outbox write itself failed — still report failed */
    }
    return { status: 'failed', error: errMsg };
  }
}

/** Best-effort drain of pending outbox rows. Piggybacks on agent runs — no separate cron. */
export async function drainNotificationOutbox(
  prisma: PrismaClient,
  opts?: { limit?: number },
): Promise<NotificationEmitStats> {
  const stats = emptyNotificationEmitStats();
  const limit = opts?.limit ?? 25;
  const pending = await prisma.notificationOutbox.findMany({
    where: { processedAt: null },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });

  for (const row of pending) {
    const p = row.payload as Record<string, unknown>;
    const result = await emitNotification(prisma, {
      type: p.type as NotificationType,
      title: typeof p.title === 'string' ? p.title : undefined,
      message: typeof p.message === 'string' ? p.message : 'Catalogue update',
      entityType: p.entityType as NotificationEntityType,
      entityId: String(p.entityId ?? ''),
      entitySlug: typeof p.entitySlug === 'string' ? p.entitySlug : null,
      imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : null,
      sourceUrl: typeof p.sourceUrl === 'string' ? p.sourceUrl : null,
      sourceName: typeof p.sourceName === 'string' ? p.sourceName : null,
      verificationStatus: (p.verificationStatus as VerificationStatus | null) ?? null,
      deduplicationKey: row.deduplicationKey,
      metadata: (p.metadata as Record<string, unknown> | null) ?? null,
      newsAgentRunId: typeof p.newsAgentRunId === 'string' ? p.newsAgentRunId : null,
    });
    mergeEmitResult(stats, result);
    if (result.status === 'created' || result.status === 'skipped') {
      await prisma.notificationOutbox
        .update({
          where: { id: row.id },
          data: { processedAt: new Date() },
        })
        .catch(() => undefined);
    }
  }
  return stats;
}

export function notificationHref(
  entityType: NotificationEntityType,
  slug: string | null | undefined,
  entityId: string,
): string {
  const s = slug?.trim();
  switch (entityType) {
    case 'MOVIE':
      return s ? `/movies/${s}` : `/movies/${entityId}`;
    case 'PERSON':
      return s ? `/people/${s}` : `/people/${entityId}`;
    case 'NEWS':
      return s ? `/news/${s}` : `/news/${entityId}`;
    case 'EVENT':
      return s ? `/calendar` : `/calendar`;
    default:
      return '/';
  }
}
