import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CHARACTER_PROVINCES } from '@/lib/character/provinces';

/**
 * Phase 38, DEVELOPMENT ONLY: serves a 2D design reference (docs/design/karakter/<slug>/<gender>-2d.jpg) to the
 * gallery at /dev/karakter-2d. In a production build it always answers 404 and the images are excluded from the
 * server bundle (next.config.ts `outputFileTracingExcludes`): the references are never shipped.
 */
const FILES = new Set(['laki-laki-2d.jpg', 'perempuan-2d.jpg']);

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  if (process.env.NODE_ENV !== 'development') return new Response('Not found', { status: 404 });
  const { slug, file } = await params;
  if (!CHARACTER_PROVINCES.some((p) => p.slug === slug) || !FILES.has(file)) return new Response('Not found', { status: 404 });
  try {
    const bytes = await readFile(path.join(process.cwd(), 'docs', 'design', 'karakter', slug, file));
    return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
