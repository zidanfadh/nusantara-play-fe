/** Vitest stand-in for `next/font/local` (a Next.js compile-time feature): the class and variable names only. */
export default function localFont(o: { variable?: string }) {
  return { className: 'font-local', variable: o.variable ?? '', style: { fontFamily: 'serif' } };
}
