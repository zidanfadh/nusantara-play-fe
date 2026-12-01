/**
 * Phase 35, fix (b): every rich toast variant (success, info, warning, error) meets WCAG AA (4.5:1 for its text) in
 * both of sonner's themes. The light text colours come from app/globals.css (overriding sonner's), the backgrounds and
 * the dark theme from sonner's own stylesheet, so a sonner update that changes them is noticed here.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sonnerCss = readFileSync(require.resolve('sonner/dist/styles.css'), 'utf8');
const globals = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');

function rgb(value: string): number[] {
  const v = value.trim();
  if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  const m = v.match(/hsl\(\s*([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\s*\)/);
  if (!m) throw new Error(`unknown colour ${v}`);
  const [h, s, l] = [Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100];
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((x) => Math.round(x * 255));
}

function luminance(c: number[]): number {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** The custom properties of the first block whose selector matches. */
function block(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((x) => [x[1], x[2]]));
}

const sonnerLight = block(sonnerCss, "[data-sonner-toaster][data-sonner-theme='light']");
const sonnerDark = block(sonnerCss, "[data-sonner-toaster][data-sonner-theme='dark']");
const ours = block(globals, "html [data-sonner-toaster][data-sonner-theme='light']");

describe.each(['success', 'info', 'warning', 'error'])('%s toast', (type) => {
  it('light theme (the one the site shows in both site themes): AA for the text', () => {
    expect(contrast(rgb(ours[`--${type}-text`]), rgb(sonnerLight[`--${type}-bg`]))).toBeGreaterThanOrEqual(4.5);
  });

  it('the dark sonner theme: AA for the text', () => {
    expect(contrast(rgb(sonnerDark[`--${type}-text`]), rgb(sonnerDark[`--${type}-bg`]))).toBeGreaterThanOrEqual(4.5);
  });
});

it('the light success colour of sonner itself was below AA (the Phase 34 finding the override fixes)', () => {
  expect(contrast(rgb(sonnerLight['--success-text']), rgb(sonnerLight['--success-bg']))).toBeLessThan(4.5);
});
