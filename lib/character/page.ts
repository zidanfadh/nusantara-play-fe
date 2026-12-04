/**
 * The character page's text and colours (Phase 37). Colours sampled from the design PDF (page 3, rendered at 96 dpi):
 * the province name #8B6045 (a muted brown, not terracotta), the selected avatar's ring and the arrows #D36118 (≈ the
 * brand terracotta #D4621A, used exactly), the glow a soft cream. Contrast tested in tests/character/page.test.tsx.
 */
import type { Gender } from './types';

export const CHARACTER_PAGE_COLORS = {
  /** Province name (large text, ≥ 3:1): light theme on the cream background, dark theme on the brown one. */
  nameLight: '#8B6045',
  nameDark: '#D9B28C',
  /** The selected avatar's ring and the arrows (graphics, ≥ 3:1 on the cream background). */
  ring: '#D4621A',
  arrow: '#D4621A',
  /** The soft radial glow behind the character (light theme: cream; dark theme: a faint amber). */
  glowInner: 'rgba(255, 250, 240, 0.95)',
  glowDark: 'rgba(244, 174, 82, 0.16)',
} as const;

export const CHARACTER_TEXT = {
  title: 'Karakter',
  back: 'Profil',
  genderLegend: 'Jenis kelamin',
  skinLegend: 'Warna Kulit',
  prev: 'Provinsi sebelumnya',
  next: 'Provinsi berikutnya',
  previewLabel: 'Pratinjau karakter',
  previewRole: 'pratinjau karakter',
  previewAria: (provinsi: string, gender: Gender) =>
    `Karakter ${gender === 'perempuan' ? 'perempuan' : 'laki-laki'} dengan pakaian adat ${provinsi}. Seret untuk memutar; panah kiri dan kanan untuk berganti provinsi.`,
  announce: (provinsi: string, provisional: boolean) => `Pakaian ${provinsi}${provisional ? ', sementara' : ''}`,
  provisional: 'Pakaian sementara: desain pakaian adat provinsi ini sedang disiapkan.',
  loading: 'Menyiapkan pratinjau…',
  savedLocal: 'Pilihanmu disimpan di perangkat ini dan dipakai di setiap desa.',
  savedAccount: 'Pilihanmu disimpan di akunmu dan dipakai di setiap desa.',
  saveError: 'Pilihanmu disimpan di perangkat ini; menyimpan ke akun gagal, coba lagi nanti.',
} as const;
