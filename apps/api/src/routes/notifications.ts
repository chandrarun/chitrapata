import { Router } from 'express';
import { prisma } from '../prisma.js';
import { paginate, parsePagination } from '../lib/pagination.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { AuthedRequest } from '../middleware/auth.js';
import { notificationHref } from '@chitrapata/intelligence';

export const notificationsRouter = Router();

function adminId(req: AuthedRequest): string {
  const id = req.admin?.sub;
  if (!id) throw new HttpError(401, 'Admin login required');
  return id;
}

notificationsRouter.get('/unread-count', async (req, res, next) => {
  try {
    const uid = adminId(req as AuthedRequest);
    const unreadCount = await prisma.notification.count({
      where: {
        reads: { none: { adminUserId: uid } },
      },
    });
    res.json({ data: { unreadCount } });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const uid = adminId(req as AuthedRequest);
    const { page, pageSize, skip } = parsePagination(req.query as Record<string, unknown>, {
      maxPageSize: 50,
    });
    const unreadOnly =
      req.query.unreadOnly === 'true' || req.query.unreadOnly === '1';

    const where = unreadOnly
      ? { reads: { none: { adminUserId: uid } } }
      : {};

    const [total, rows] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
        include: {
          reads: {
            where: { adminUserId: uid },
            select: { readAt: true },
            take: 1,
          },
        },
      }),
    ]);

    const data = rows.map((n) => {
      const readAt = n.reads[0]?.readAt ?? null;
      return {
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        entityType: n.entityType,
        entityId: n.entityId,
        entitySlug: n.entitySlug,
        imageUrl: n.imageUrl,
        sourceUrl: n.sourceUrl,
        sourceName: n.sourceName,
        verificationStatus: n.verificationStatus,
        createdAt: n.createdAt.toISOString(),
        read: Boolean(readAt),
        readAt: readAt?.toISOString() ?? null,
        href: notificationHref(n.entityType, n.entitySlug, n.entityId),
      };
    });

    res.json(paginate(data, total, page, pageSize));
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/read-all', async (req, res, next) => {
  try {
    const uid = adminId(req as AuthedRequest);
    // Ignore any client-supplied adminUserId / userId
    void req.body;

    const unread = await prisma.notification.findMany({
      where: { reads: { none: { adminUserId: uid } } },
      select: { id: true },
    });

    if (unread.length === 0) {
      res.json({ data: { markedCount: 0 } });
      return;
    }

    await prisma.notificationRead.createMany({
      data: unread.map((n) => ({
        notificationId: n.id,
        adminUserId: uid,
      })),
      skipDuplicates: true,
    });

    res.json({ data: { markedCount: unread.length } });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const uid = adminId(req as AuthedRequest);
    void req.body; // never trust client adminUserId
    const id = req.params.id;

    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification) throw new HttpError(404, 'Notification not found');

    const read = await prisma.notificationRead.upsert({
      where: {
        notificationId_adminUserId: {
          notificationId: id,
          adminUserId: uid,
        },
      },
      create: { notificationId: id, adminUserId: uid },
      update: {},
    });

    res.json({
      data: {
        id,
        read: true,
        readAt: read.readAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});
