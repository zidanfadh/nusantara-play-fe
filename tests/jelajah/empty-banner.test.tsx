/**
 * Phase 35, fix (c): the "PROT … sedang dalam proses kurasi" banner. On short viewports (landscape phones) it is one
 * compact line (truncated visually, the whole sentence still in the DOM for screen readers and in `title`); it stays
 * dismissible and keeps its link back to the map.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyProvinceBanner, emptyProvinceMessage } from '@/components/jelajah/EmptyProvinceBanner';

describe('EmptyProvinceBanner', () => {
  const html = renderToStaticMarkup(<EmptyProvinceBanner nama="Aceh" onClose={() => {}} />);

  it('is a status message with the whole sentence (also in the title)', () => {
    const message = emptyProvinceMessage('Aceh');
    expect(message).toBe('PROT Aceh sedang dalam proses kurasi. Sementara itu, jelajahi PROT dari provinsi lain di peta.');
    expect(html).toContain('role="status"');
    expect(html).toContain(`>${message}</p>`);
    expect(html).toContain(`title="${message}"`);
  });

  it('stays dismissible and links back to the map', () => {
    expect(html).toContain('aria-label="Tutup pemberitahuan"');
    expect(html).toContain('href="/jelajah"');
    expect(html).toContain('Kembali ke peta');
  });

  it('is one compact line on viewports at most 500 px high', () => {
    for (const cls of ['[@media(max-height:500px)]:flex-nowrap', '[@media(max-height:500px)]:truncate', '[@media(max-height:500px)]:py-1.5', '[@media(max-height:500px)]:w-auto']) {
      expect(html).toContain(cls);
    }
  });
});
