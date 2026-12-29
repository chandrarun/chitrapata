import { Router } from 'express';
import { z } from 'zod';
import { TheatreType, TheatreVenueStatus } from '@prisma/client';
import { prisma } from '../prisma.js';
import { HttpError } from '../middleware/errorHandler.js';

export const adminTheatresRouter = Router();

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

const theatreBody = z
  .object({
    name: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(120),
    district: optionalText(120),
    address: optionalText(500),
    latitude: z.number().min(-90).max(90).nullish().transform((v) => v ?? null),
    longitude: z.number().min(-180).max(180).nullish().transform((v) => v ?? null),
    operator: optionalText(200),
    website: optionalText(500).refine((v) => v == null || /^https?:\/\/\S+$/i.test(v), {
      message: 'Website must start with http:// or https://',
    }),
    status: z.nativeEnum(TheatreVenueStatus).default(TheatreVenueStatus.ACTIVE),
    theatreType: z.nativeEnum(TheatreType).default(TheatreType.UNKNOWN),
    screenCount: z.number().int().min(1).max(50).nullish().transform((v) => v ?? null),
  })
  .refine((b) => (b.latitude == null) === (b.longitude == null), {
    message: 'Enter both latitude and longitude',
    path: ['latitude'],
  })
  .transform((b) => {
    if (b.theatreType === TheatreType.SINGLE_SCREEN) return { ...b, screenCount: 1 };
    if (b.theatreType === TheatreType.UNKNOWN && b.screenCount != null) {
      return { ...b, theatreType: b.screenCount > 1 ? TheatreType.MULTIPLEX : TheatreType.SINGLE_SCREEN };
    }
    return b;
  });

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'theatre'
  );
}

async function uniqueTheatreSlug(name: string, city: string): Promise<string> {
  const base = slugify(`${name} ${city}`);
  let slug = base;
  for (let n = 2; await prisma.theatre.findUnique({ where: { slug }, select: { id: true } }); n++) {
    slug = `${base}-${n}`;
  }
  return slug;
}

async function theatreData(body: z.infer<typeof theatreBody>, excludeId?: string) {
  const cityRef = await prisma.city.findFirst({
    where: {
      OR: [{ nameEn: { equals: body.city, mode: 'insensitive' } }, { slug: slugify(body.city) }],
    },
  });
  const city = cityRef?.nameEn ?? body.city;
  const duplicate = await prisma.theatre.findFirst({
    where: {
      name: { equals: body.name, mode: 'insensitive' },
      city: { equals: city, mode: 'insensitive' },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) throw new HttpError(409, `"${body.name}" already exists in ${city}.`);
  return { ...body, city, cityId: cityRef?.id ?? null, state: 'Karnataka' };
}

adminTheatresRouter.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.theatre.findMany({
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminTheatresRouter.get('/cities', async (_req, res, next) => {
  try {
    const data = await prisma.city.findMany({
      where: { active: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, nameEn: true },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminTheatresRouter.post('/', async (req, res, next) => {
  try {
    const data = await theatreData(theatreBody.parse(req.body ?? {}));
    const slug = await uniqueTheatreSlug(data.name, data.city);
    const created = await prisma.theatre.create({ data: { ...data, slug } });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

adminTheatresRouter.patch('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.theatre.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Theatre not found');
    const body = theatreBody.parse({ ...existing, ...(req.body ?? {}) });
    const identityChanged =
      body.name.toLowerCase() !== existing.name.toLowerCase() ||
      body.city.toLowerCase() !== existing.city.toLowerCase();
    const data = identityChanged ? await theatreData(body, existing.id) : { ...body, city: existing.city };
    const updated = await prisma.theatre.update({ where: { id: existing.id }, data });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminTheatresRouter.delete('/:id', async (req, res, next) => {
  try {
    const existing = await prisma.theatre.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!existing) throw new HttpError(404, 'Theatre not found');
    await prisma.theatre.delete({ where: { id: existing.id } });
    res.json({ data: { id: existing.id } });
  } catch (err) {
    next(err);
  }
});
