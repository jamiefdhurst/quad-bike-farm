// Which of a girl's written lines have no recording in her voice bank, so they would be said by the browser's speech instead.
// Pure: the same list of lines tools/generate_companion_voice.py records (her situations' string lines, and her side of the banter),
// checked against the bank's `clips` (keyed by the line's text, as companionAudio.ts looks them up).

/** A girl as her lines are read: her id and, for each situation, its lines (a line that isn't a string is made up as it is said). */
export interface SpeakingCharacter { id: string; lines: Record<string, { lines: readonly unknown[] }> }

/** A bit of banter: who says each line. */
export interface BanterEntry { lines: readonly (readonly [string, string])[] }

/** Every distinct line a character says, as { text: [situations it is said in] }. `banter` is BANTER from banterLines.js. */
export function spokenLines(character: SpeakingCharacter, banter: readonly BanterEntry[] = []): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [situation, entry] of Object.entries(character.lines)) {
    for (const line of entry.lines) if (typeof line === 'string') (out[line] ??= []).push(situation);
  }
  for (const entry of banter) {
    for (const [who, line] of entry.lines) if (who === character.id) (out[line] ??= []).push('banter');
  }
  return out;
}

/** The lines with no clip in `clips`: [{ text, situations }], in the order they are written. */
export function unrecordedLines(character: SpeakingCharacter, clips: Record<string, unknown> | null | undefined, banter: readonly BanterEntry[] = []): { text: string, situations: string[] }[] {
  return Object.entries(spokenLines(character, banter))
    .filter(([text]) => !clips?.[text])
    .map(([text, situations]) => ({ text, situations }));
}
