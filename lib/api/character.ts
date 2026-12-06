import { apiClient } from './client';
import { parseChoice, type CharacterChoice } from '@/lib/character/types';

/**
 * Phase 37: the logged-in user's player character on the backend (`GET / PUT /api/users/me/character`). Only called
 * while `NEXT_PUBLIC_CHARACTER_SYNC` is on (lib/character/preference.ts); null when the account has no choice yet.
 */
export async function getAccountCharacter(): Promise<CharacterChoice | null> {
  return parseChoice(await apiClient.get<unknown>('/users/me/character'));
}

export async function putAccountCharacter(choice: CharacterChoice): Promise<CharacterChoice | null> {
  return parseChoice(await apiClient.put<unknown>('/users/me/character', { gender: choice.gender, skinTone: choice.skinTone }));
}
