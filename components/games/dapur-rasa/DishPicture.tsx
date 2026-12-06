'use client';

/**
 * A dish drawn in code on a small canvas (Phase 39): the "Tentang hidangan" sheet and the end screen's "Kenali
 * hidangan" cards. Decorative: the dish name is always next to it as text.
 */
import { useEffect, useRef } from 'react';
import type { MenuDef } from '@/lib/games/dapur-rasa/types';
import { drawDish } from './food-art';

export function DishPicture({ menu, dish, size = 72, className }: { menu: MenuDef; dish: string; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const px = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(size * px);
    cv.height = Math.round(size * px);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(px, 0, 0, px, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawDish(ctx, menu, dish, size / 2, size / 2, size * 0.94);
  }, [menu, dish, size]);
  return <canvas ref={ref} width={size} height={size} style={{ width: size, height: size }} className={className} aria-hidden data-dish={dish} />;
}
