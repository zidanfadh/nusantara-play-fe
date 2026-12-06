/**
 * The character as a small flat picture (Phase 37): head and shoulders in the design's art-toy style (half-closed
 * eyes, thick brows, rosy cheeks, a small smile), the chosen skin tone, the gender's hair, and optionally the province's
 * headwear in simple shapes. SVG only, no three.js: the profile page's gender avatars, the page's still picture on the
 * 2d tier / reduced data, and the player badge on the villages' 2d tier. Decorative unless `label` is given.
 */
import { skinHex, type Gender, type SkinToneId } from '@/lib/character/types';

export interface CharacterBadgeProps {
  gender: Gender;
  skinTone: SkinToneId;
  /** Province slug for the headwear and the top's colour; null = the plain white T-shirt look (the avatars). */
  province?: string | null;
  className?: string;
  /** Accessible name; without it the picture is aria-hidden. */
  label?: string;
}

const INK = '#1E1816';
const HAIR = '#2A211D';

/** The top's colour per province and gender (the costume's main colour). */
const TOP: Record<string, Record<Gender, string>> = {
  aceh: { 'laki-laki': '#1E1A19', perempuan: '#6B1A1E' },
  'sumatera-selatan': { 'laki-laki': '#8C1C22', perempuan: '#DDAE36' },
  'kepulauan-riau': { 'laki-laki': '#F3E1C2', perempuan: '#F0A94E' },
  'jawa-tengah': { 'laki-laki': '#22201E', perempuan: '#22201E' },
  'sulawesi-selatan': { 'laki-laki': '#1F1C1B', perempuan: '#3EC3C9' },
};

function Headwear({ province, gender }: { province: string; gender: Gender }) {
  const g = '#D3A64C';
  switch (`${province}:${gender}`) {
    case 'aceh:laki-laki':
      return (
        <g>
          <path d="M27 26 Q27 4 50 3 Q73 4 73 26 Z" fill="#B5262A" />
          <path d="M28 18 H72 M30 11 H70" stroke="#2F7A3A" strokeWidth="4" />
          <path d="M28 23 H72" stroke="#E2B23A" strokeWidth="3" />
          <path d="M44 4 L50 -3 L56 4 Z" fill={g} />
          <rect x="21" y="24" width="58" height="10" rx="4" fill="#1E1A19" />
          <circle cx="50" cy="29" r="5.5" fill="#E6C46A" />
        </g>
      );
    case 'aceh:perempuan':
      return (
        <g>
          <path d="M50 9 L58 -1 L64 11 L74 3 L76 16 L66 20 H34 L24 16 L26 3 L36 11 L42 -1 Z" fill={g} />
          <rect x="28" y="17" width="44" height="6" rx="3" fill="#E6C46A" />
        </g>
      );
    case 'sumatera-selatan:laki-laki':
      return (
        <g>
          <path d="M23 28 L50 -4 L77 28 Z" fill="#8C1F24" />
          <path d="M37 13 L50 4 L63 13 M30 21 L50 9 L70 21" stroke="#D9AE55" strokeWidth="2.5" fill="none" />
          <rect x="22" y="25" width="56" height="5" rx="2.5" fill={g} />
        </g>
      );
    case 'sumatera-selatan:perempuan':
      return (
        <g fill={g}>
          {[-60, -30, 0, 30, 60].map((a) => (
            <circle key={a} cx={50 + Math.sin((a * Math.PI) / 180) * 30} cy={14 - Math.cos((a * Math.PI) / 180) * 14} r="5" />
          ))}
          <path d="M28 22 Q50 2 72 22 Z" fill="#E8C66E" />
        </g>
      );
    case 'jawa-tengah:laki-laki':
      return (
        <g>
          <path d="M23 26 Q24 6 50 5 Q76 6 77 26 Q50 18 23 26 Z" fill="#5A3A24" />
          <path d="M30 18 Q50 10 70 18 M34 12 Q50 7 66 12" stroke="#F1E6D6" strokeWidth="2" fill="none" strokeDasharray="3 3" />
          <circle cx="76" cy="24" r="5" fill="#5A3A24" />
        </g>
      );
    case 'jawa-tengah:perempuan':
      return (
        <g fill={g}>
          {[30, 40, 50, 60, 70].map((x) => (
            <circle key={x} cx={x} cy={x === 50 ? 5 : x === 40 || x === 60 ? 7 : 11} r="3.2" />
          ))}
        </g>
      );
    case 'sulawesi-selatan:laki-laki':
      return (
        <g>
          <rect x="25" y="4" width="50" height="25" rx="4" fill="#1F1C1B" />
          <rect x="25" y="19" width="50" height="5" fill={g} />
          <rect x="25" y="11" width="50" height="2.5" fill={g} />
        </g>
      );
    case 'sulawesi-selatan:perempuan':
      return (
        <g fill="#E9C873">
          {[-70, -45, -20, 0, 20, 45, 70].map((a) => (
            <ellipse key={a} cx={50 + Math.sin((a * Math.PI) / 180) * 27} cy={20 - Math.cos((a * Math.PI) / 180) * 17} rx="3.5" ry="6" transform={`rotate(${a} ${50 + Math.sin((a * Math.PI) / 180) * 27} ${20 - Math.cos((a * Math.PI) / 180) * 17})`} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

export function CharacterBadge({ gender, skinTone, province = null, className, label }: CharacterBadgeProps) {
  const skin = skinHex(skinTone);
  const top = province ? (TOP[province]?.[gender] ?? '#F4F1EC') : '#F4F1EC';
  const hijab = province === 'aceh' && gender === 'perempuan';
  const girl = gender === 'perempuan';
  return (
    <svg
      viewBox="0 -6 100 106"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {/* Shoulders and neck */}
      <path d="M14 100 Q16 78 36 74 H64 Q84 78 86 100 Z" fill={top} />
      <rect x="44" y="66" width="12" height="10" fill={skin} />
      {/* Girls' hair behind the head */}
      {girl && !hijab && <path d="M20 46 Q18 12 50 10 Q82 12 80 46 Q80 64 72 68 H28 Q20 64 20 46 Z" fill={HAIR} />}
      {hijab && <path d="M16 50 Q14 6 50 6 Q86 6 84 50 Q84 76 64 80 H36 Q16 76 16 50 Z" fill="#E9D39A" />}
      {/* Ears and head */}
      {!hijab && <circle cx="21" cy="44" r="6" fill={skin} />}
      {!hijab && <circle cx="79" cy="44" r="6" fill={skin} />}
      <ellipse cx="50" cy="42" rx="29" ry="27" fill={skin} />
      {/* Boys' hair: a cap with pointed locks over the forehead */}
      {!girl && <path d="M21 36 Q20 12 50 12 Q80 12 79 36 L72 28 L68 38 L61 27 L55 37 L49 26 L43 37 L37 27 L32 38 L27 29 Z" fill={HAIR} />}
      {girl && !hijab && <path d="M23 34 Q24 14 50 14 Q76 14 77 34 Q64 24 50 26 Q36 24 23 34 Z" fill={HAIR} />}
      {/* Cheeks */}
      <circle cx="32" cy="52" r="6" fill="#E8806E" opacity="0.45" />
      <circle cx="68" cy="52" r="6" fill="#E8806E" opacity="0.45" />
      {/* Eyes: white below a heavy lid, the iris glancing aside */}
      {[38, 62].map((x) => (
        <g key={x}>
          <path d={`M${x - 8} 44 H${x + 8} Q${x + 8} 51 ${x} 51 Q${x - 8} 51 ${x - 8} 44 Z`} fill="#FFFFFF" />
          <circle cx={x - 2} cy="47" r="3.6" fill={INK} />
          <path d={`M${x - 9} 43.5 H${x + 9}`} stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
          {girl && <path d={`M${x + (x < 50 ? -9 : 9)} 43.5 l${x < 50 ? -3 : 3} -3`} stroke={INK} strokeWidth="1.6" strokeLinecap="round" />}
        </g>
      ))}
      {/* Brows angled down towards the nose */}
      <path d="M28 33 L45 37 L44 39.5 L28 36 Z" fill={INK} />
      <path d="M72 33 L55 37 L56 39.5 L72 36 Z" fill={INK} />
      {/* Smile */}
      <path d="M45 59 Q50 62 56 57.5" stroke="#6E3426" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {province && <Headwear province={province} gender={gender} />}
    </svg>
  );
}
