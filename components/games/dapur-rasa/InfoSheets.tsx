'use client';

/**
 * "Cara bermain" (generated from rules.ts) and "Tentang hidangan" (the province's four dishes: picture, recipe and the
 * "Tahukah kamu?" line) of Dapur Rasa (Phase 39), on the shared native-<dialog> DemoDialog.
 */
import { DemoDialog } from '@/components/jelajah/DemoDialog';
import { RULES_NAME } from '@/lib/games/dapur-rasa/rules';
import { CURATOR_NOTE, DIFFICULTY_TEXTS, END_TEXT, MENUS, SIMPLIFICATIONS, UI, recipeText, rulesSections } from '@/lib/games/dapur-rasa/texts';
import type { Difficulty, ProvinceSlug } from '@/lib/games/dapur-rasa/types';
import { DishPicture } from './DishPicture';

export function RulesSheet({ open, onClose, difficulty }: { open: boolean; onClose: () => void; difficulty: Difficulty }) {
  return (
    <DemoDialog open={open} onClose={onClose} title={UI.rules} subtitle={`${RULES_NAME} · ${DIFFICULTY_TEXTS.find((d) => d.value === difficulty)?.label ?? ''}`}>
      <div className="space-y-3 text-sm leading-relaxed" data-testid="dapur-rules">
        {rulesSections(difficulty).map((s) => (
          <section key={s.title}>
            <h3 className="font-semibold">{s.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {s.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{UI.keysHint}</p>
      <div className="mt-3 space-y-1 rounded-xl bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <p>{SIMPLIFICATIONS}</p>
        <p className="font-semibold">{CURATOR_NOTE}</p>
      </div>
    </DemoDialog>
  );
}

export function MenuSheet({ open, onClose, province }: { open: boolean; onClose: () => void; province: ProvinceSlug }) {
  const menu = MENUS[province];
  return (
    <DemoDialog open={open} onClose={onClose} title={UI.menu} subtitle={`${menu.warungName} · ${menu.provinceName}`}>
      <ul className="space-y-3" data-testid="dapur-menu">
        {menu.dishes.map((d) => (
          <li key={d.id} className="flex gap-3">
            <DishPicture menu={menu} dish={d.id} size={64} className="shrink-0" />
            <div className="min-w-0 text-sm leading-relaxed">
              <h3 className="font-semibold">{d.name}</h3>
              <p className="text-xs text-muted-foreground">{recipeText(province, d.id)}</p>
              <p className="mt-0.5">
                <span className="font-semibold">{END_TEXT.fact}</span> {d.fact}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs font-semibold leading-relaxed text-muted-foreground">{CURATOR_NOTE}</p>
    </DemoDialog>
  );
}
