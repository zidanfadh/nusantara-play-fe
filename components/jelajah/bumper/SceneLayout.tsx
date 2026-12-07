'use client';

/**
 * Shared layout and motion of the bumper scenes (Phase 16). Movement is only translate/scale on top of
 * opacity. With reduced motion (`BumperReducedMotion`) every variant is a plain fade, so the scenes only
 * cross-fade.
 */
import { motion, type Variants } from 'framer-motion';
import { createContext, useContext, type ReactNode } from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

export const sceneVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.35, staggerChildren: 0.12, delayChildren: 0.05 } },
  exit: { opacity: 0, transition: { duration: 0.25 } },
};

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

export const popVariants: Variants = {
  hidden: { opacity: 0, scale: 0.85 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.6, ease: EASE } },
};

/**
 * Phase 42: a quick entrance for the game scene: everything has its final colours within about 0.45 s of the scene
 * mounting (the default stagger took ~1.1 s, so an accessibility check 600 ms in could catch the buttons mid-fade).
 */
export const QUICK_SETTLE_S = 0.04 * 4 + 0.28;
const quickScene: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.2, staggerChildren: 0.04, delayChildren: 0 } },
  exit: { opacity: 0, transition: { duration: 0.25 } },
};
const quickItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE } },
};
const quickPop: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.28, ease: EASE } },
};

/** Reduced motion (set by JelajahBumper): opacity only, shorter fades, no stagger. */
export const BumperReducedMotion = createContext(false);

const fadeOnly: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.3 } },
};

/** The item and pop variants, or plain fades with reduced motion (Phase 42: or the quick ones). */
export function useSceneVariants(quick = false) {
  const reduced = useContext(BumperReducedMotion);
  if (reduced) return { item: fadeOnly, pop: fadeOnly };
  return quick ? { item: quickItem, pop: quickPop } : { item: itemVariants, pop: popVariants };
}

interface SceneLayoutProps {
  kicker: string;
  title: ReactNode;
  text?: ReactNode;
  /** Visual above the title (logo, photos, map, icon). */
  visual?: ReactNode;
  /** Below the text (number tiles, buttons). */
  children?: ReactNode;
  /**
   * Phase 23: on short screens (landscape phones, at most 500 px high) hide the visual and tighten the type, so a
   * scene with several buttons (the game scene) fits without scrolling. Phase 25: every scene uses it (each was
   * taller than the screen at 844x390 and 740x360); taller screens are unchanged.
   */
  dense?: boolean;
  /** Phase 42: settle within about 0.45 s (QUICK_SETTLE_S): the game scene. */
  quick?: boolean;
}

/** Short-screen classes of a dense scene (literal strings, so Tailwind generates them). */
const DENSE = {
  visual: '[@media(max-height:500px)]:hidden',
  title: '[@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-2xl',
  text: '[@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-sm',
  children: '[@media(max-height:500px)]:mt-3',
} as const;

export function SceneLayout({ kicker, title, text, visual, children, dense = false, quick = false }: SceneLayoutProps) {
  const short = (part: keyof typeof DENSE) => (dense ? DENSE[part] : '');
  const { item, pop } = useSceneVariants(quick);
  return (
    <motion.div
      variants={quick ? quickScene : sceneVariants}
      initial="hidden"
      animate="show"
      exit="exit"
      className="mx-auto flex w-full max-w-md flex-col items-center px-6 text-center md:max-w-xl"
    >
      {visual && (
        <motion.div variants={pop} className={`mb-6 w-full ${short('visual')}`}>
          {visual}
        </motion.div>
      )}
      <motion.p
        variants={item}
        className="text-xs font-bold uppercase tracking-[0.2em] text-primary md:text-sm"
      >
        {kicker}
      </motion.p>
      <motion.h2
        variants={item}
        className={`mt-2 text-3xl font-extrabold leading-tight tracking-tight text-foreground md:text-5xl ${short('title')}`}
      >
        {title}
      </motion.h2>
      {text && (
        <motion.p variants={item} className={`mt-3 text-base leading-relaxed text-muted-foreground md:text-lg ${short('text')}`}>
          {text}
        </motion.p>
      )}
      {children && (
        <motion.div variants={item} className={`mt-6 w-full ${short('children')}`}>
          {children}
        </motion.div>
      )}
    </motion.div>
  );
}
