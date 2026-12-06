/**
 * The flat 2D character as a static SVG (Phase 38): UI badges and still pictures (the villages' 2d tier, the
 * character page without 3D, the dev gallery). Built from the same data and draw list as the games' canvas
 * (lib/character/flat), so a badge always matches the racer. Decorative unless `label` is given.
 */
'use client';

import { useId, useMemo } from 'react';
import { buildFlatCharacter, bustBox, figureBox, flatSvgModel, referencePose, standPose, type FlatPose } from '@/lib/character/flat';
import type { Gender, SkinToneId } from '@/lib/character/types';

export interface FlatCharacterProps {
  /** Province slug for the costume; 'plain' = the white T-shirt of the avatars. */
  province: string;
  gender: Gender;
  skinTone: SkinToneId;
  /** 'stand' (default), 'reference' (arms out like the design references) or any pose. */
  pose?: 'stand' | 'reference' | FlatPose;
  /** 'figure' = the whole character, 'bust' = head and shoulders (badges). */
  crop?: 'figure' | 'bust';
  flip?: boolean;
  headwearTint?: 'default' | 'alt';
  className?: string;
  label?: string;
}

export function FlatCharacter({ province, gender, skinTone, pose = 'stand', crop = 'figure', flip = false, headwearTint = 'default', className, label }: FlatCharacterProps) {
  const uid = `fc${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const model = useMemo(() => {
    const ch = buildFlatCharacter({ province, gender, skinTone, headwearTint });
    const p = pose === 'stand' ? standPose() : pose === 'reference' ? referencePose() : pose;
    return flatSvgModel(ch, p, { uid, flip, viewBox: crop === 'bust' ? bustBox(ch) : figureBox(ch) });
  }, [province, gender, skinTone, headwearTint, pose, flip, crop, uid]);
  return (
    <svg
      viewBox={model.viewBox}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-flat-character={`${province}:${gender}:${skinTone}`}
    >
      {model.patterns.length > 0 && (
        <defs>
          {model.patterns.map((p) => (
            <pattern key={p.id} id={p.id} patternUnits="userSpaceOnUse" width={p.w} height={p.h} patternTransform={p.transform}>
              <rect width={p.w} height={p.h} fill={p.bg} />
              {p.shapes.map((s, i) => (
                <path key={i} d={s.d} fill={s.fill} />
              ))}
            </pattern>
          ))}
        </defs>
      )}
      <g transform={model.flip ? 'scale(-1 1)' : undefined}>
        {model.groups.map((g, i) => (
          <g key={i} transform={g.transform}>
            {g.paths.map((p, j) => (
              <path key={j} d={p.d} fill={p.fill} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
