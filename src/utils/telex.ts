/**
 * Vietnamese Telex Input Engine for physical/hardware keyboards.
 *
 * Mirrors the exact logic used in the Android (Kotlin) and Rust engine fixes for GridCraft,
 * supporting:
 * - Standard Telex vowel modifiers: aa -> â, aw -> ă, ee -> ê, oo -> ô, ow -> ơ, uw -> ư
 * - Compound uo + w -> ươ (including nguwowif -> người, nguowif -> người, dduowcj -> được, quow -> quơ)
 * - Dyed consonant: dd -> đ (at start or end of syllable)
 * - Tone marks: s (sắc), f (huyền), r (hỏi), x (ngã), j (nặng), z (xóa dấu)
 * - Automatic canonical tone repositioning as vowels and final consonants are typed
 * - Double-key undo/escape for English words (see, too, free, class, off, add, law, row)
 * - Spreadsheet formula guard: skips Telex transformation inside formula expressions (=VLOOKUP, =IF, AA1:DD10)
 *   except when typing inside a double-quoted string literal (="Tiếng Việt").
 */

export interface VowelSpec {
  base: 'a' | 'e' | 'i' | 'o' | 'u' | 'y';
  mod: 0 | 1 | 2; // 0 = none, 1 = circumflex (^), 2 = breve/horn (ă, ơ, ư)
  tone: 0 | 1 | 2 | 3 | 4 | 5; // 0 = ngang, 1 = sắc, 2 = huyền, 3 = hỏi, 4 = ngã, 5 = nặng
  upper: boolean;
}

const VOWEL_TABLE: Array<{
  base: VowelSpec['base'];
  mod: VowelSpec['mod'];
  lower: string; // 6 chars for tones 0..5
  upper: string; // 6 chars for tones 0..5
}> = [
  { base: 'a', mod: 0, lower: 'aáàảãạ', upper: 'AÁÀẢÃẠ' },
  { base: 'a', mod: 1, lower: 'âấầẩẫậ', upper: 'ÂẤẦẨẪẬ' },
  { base: 'a', mod: 2, lower: 'ăắằẳẵặ', upper: 'ĂẮẰẲẴẶ' },
  { base: 'e', mod: 0, lower: 'eéèẻẽẹ', upper: 'EÉÈẺẼẸ' },
  { base: 'e', mod: 1, lower: 'êếềểễệ', upper: 'ÊẾỀỂỄỆ' },
  { base: 'i', mod: 0, lower: 'iíìỉĩị', upper: 'IÍÌỈĨỊ' },
  { base: 'o', mod: 0, lower: 'oóòỏõọ', upper: 'OÓÒỎÕỌ' },
  { base: 'o', mod: 1, lower: 'ôốồổỗộ', upper: 'ÔỐỒỔỖỘ' },
  { base: 'o', mod: 2, lower: 'ơớờởỡợ', upper: 'ƠỚỜỞỠỢ' },
  { base: 'u', mod: 0, lower: 'uúùủũụ', upper: 'UÚÙỦŨỤ' },
  { base: 'u', mod: 2, lower: 'ưứừửữự', upper: 'ƯỨỪỬỮỰ' },
  { base: 'y', mod: 0, lower: 'yýỳỷỹỵ', upper: 'YÝỲỶỸỴ' },
];

const CHAR_TO_VOWEL = new Map<string, VowelSpec>();

for (const row of VOWEL_TABLE) {
  for (let t = 0; t < 6; t++) {
    const tone = t as VowelSpec['tone'];
    CHAR_TO_VOWEL.set(row.lower[t], { base: row.base, mod: row.mod, tone, upper: false });
    CHAR_TO_VOWEL.set(row.upper[t], { base: row.base, mod: row.mod, tone, upper: true });
  }
}

export function decodeVowel(ch: string): VowelSpec | null {
  return CHAR_TO_VOWEL.get(ch) ?? null;
}

export function encodeVowel(v: VowelSpec): string {
  for (const row of VOWEL_TABLE) {
    if (row.base === v.base && row.mod === v.mod) {
      return v.upper ? row.upper[v.tone] : row.lower[v.tone];
    }
  }
  return v.upper ? v.base.toUpperCase() : v.base;
}

export function isVietnameseWordChar(ch: string): boolean {
  if (!ch || ch.length !== 1) return false;
  const code = ch.charCodeAt(0);
  if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return true;
  if (ch === 'đ' || ch === 'Đ') return true;
  return CHAR_TO_VOWEL.has(ch);
}

const VALID_INITIALS = new Set([
  '',
  'b',
  'c',
  'ch',
  'd',
  'đ',
  'g',
  'gh',
  'gi',
  'h',
  'k',
  'kh',
  'l',
  'm',
  'n',
  'ng',
  'ngh',
  'nh',
  'p',
  'ph',
  'qu',
  'r',
  's',
  't',
  'th',
  'tr',
  'v',
  'x',
]);

const VALID_CODAS = new Set(['', 'c', 'ch', 'm', 'n', 'ng', 'nh', 'p', 't']);

interface ParsedSyllable {
  initial: string;
  vowels: VowelSpec[];
  coda: string;
  tone: VowelSpec['tone'];
}

/**
 * Parses a word into [initial, vowels, coda, tone] according to Vietnamese syllable structure.
 * Handles 'qu' and 'gi' initial clusters properly.
 * Returns null if the word does not have a single contiguous vowel cluster or has invalid initial/coda.
 */
function parseSyllable(word: string): ParsedSyllable | null {
  if (!word) return null;
  const chars = Array.from(word);
  const n = chars.length;

  // Find first vowel index
  let vStart = -1;
  for (let i = 0; i < n; i++) {
    if (decodeVowel(chars[i]) !== null) {
      vStart = i;
      break;
    }
  }
  if (vStart === -1) return null;

  // Special handling for 'qu' and 'gi':
  // 1) If initial starts with 'q'/'Q' and the first vowel is plain 'u'/'U' followed by another vowel,
  //    'qu' is the initial consonant.
  if (
    vStart === 1 &&
    chars[0].toLowerCase() === 'q' &&
    decodeVowel(chars[1])?.base === 'u' &&
    decodeVowel(chars[1])?.mod === 0 &&
    n > 2 &&
    decodeVowel(chars[2]) !== null
  ) {
    vStart = 2;
  }
  // 2) If initial starts with 'g'/'G' and the first vowel is plain 'i'/'I' followed by another vowel,
  //    'gi' is the initial consonant.
  else if (
    vStart === 1 &&
    chars[0].toLowerCase() === 'g' &&
    decodeVowel(chars[1])?.base === 'i' &&
    decodeVowel(chars[1])?.mod === 0 &&
    n > 2 &&
    decodeVowel(chars[2]) !== null
  ) {
    vStart = 2;
  }

  let vEnd = vStart;
  const vowels: VowelSpec[] = [];
  let tone: VowelSpec['tone'] = 0;

  while (vEnd < n) {
    const v = decodeVowel(chars[vEnd]);
    if (!v) break;
    if (v.tone !== 0) {
      tone = v.tone;
    }
    vowels.push({ ...v, tone: 0 });
    vEnd++;
  }

  // Ensure no additional vowels appear after the coda starts
  for (let i = vEnd; i < n; i++) {
    if (decodeVowel(chars[i]) !== null) {
      return null;
    }
  }

  const initial = chars.slice(0, vStart).join('');
  const coda = chars.slice(vEnd).join('');

  const initLower = initial.toLowerCase();
  const codaLower = coda.toLowerCase();

  if (!VALID_INITIALS.has(initLower)) return null;
  if (!VALID_CODAS.has(codaLower)) return null;
  if (vowels.length === 0 || vowels.length > 3) return null;

  return { initial, vowels, coda, tone };
}

/**
 * Determines which vowel index (0..vowels.length-1) receives the tone mark.
 */
function canonicalToneIndex(vowels: VowelSpec[], coda: string): number {
  if (vowels.length <= 1) return 0;

  // If both ư and ơ are present (ươ, ươi, ươu), the tone goes on ơ
  const uoIdx = vowels.findIndex((v) => v.base === 'o' && v.mod === 2);
  if (uoIdx !== -1) return uoIdx;

  // Otherwise, if any vowel has a modifier (ă, â, ê, ô, ơ, ư), it takes the tone
  const modIdx = vowels.findIndex((v) => v.mod !== 0);
  if (modIdx !== -1) return modIdx;

  if (vowels.length === 3) {
    // oai, oay, uya, uyu -> middle vowel
    return 1;
  }

  // 2 unmodified vowels:
  // With final consonant (toán, hoàng, hoạt, quỳnh) -> 2nd vowel (index 1)
  // Open syllable without final consonant (hòa, khỏe, mái, mèo, mùa, thủy) -> 1st vowel (index 0)
  return coda.length > 0 ? 1 : 0;
}

function buildSyllable(s: ParsedSyllable): string {
  const vowels = s.vowels.map((v) => ({ ...v, tone: 0 as VowelSpec['tone'] }));
  // Auto-normalize "ưo" + coda/vowel (e.g. ngưoi -> người, nưoc -> nước) to "ươ"
  for (let i = 0; i + 1 < vowels.length; i++) {
    if (
      vowels[i].base === 'u' &&
      vowels[i].mod === 2 &&
      vowels[i + 1].base === 'o' &&
      vowels[i + 1].mod === 0 &&
      (s.coda.length > 0 || vowels.length > 2 || i + 1 < vowels.length)
    ) {
      // Only auto-upgrade ưo -> ươ when followed by another vowel (ưoi, ưou) or coda (ưoc, ương, ươn, ươt, ươp, ươm)
      if (s.coda.length > 0 || vowels.length >= 3) {
        vowels[i + 1].mod = 2;
      }
    }
  }
  if (s.tone !== 0 && vowels.length > 0) {
    const idx = canonicalToneIndex(vowels, s.coda);
    vowels[idx].tone = s.tone;
  }
  return s.initial + vowels.map(encodeVowel).join('') + s.coda;
}

/**
 * Checks whether the cursor inside `fullText` is currently inside an unquoted spreadsheet formula expression.
 * Returns true if `fullText` starts with `=` and the number of `"` before `cursorIndex` is even.
 */
export function isUnquotedFormulaAt(fullText: string, cursorIndex: number): boolean {
  const trimmed = fullText.trimStart();
  if (!trimmed.startsWith('=')) return false;
  let quotes = 0;
  const limit = Math.min(cursorIndex, fullText.length);
  for (let i = 0; i < limit; i++) {
    if (fullText[i] === '"') quotes++;
  }
  return quotes % 2 === 0;
}

/**
 * Transforms a single Vietnamese word when a new ASCII character `key` is typed at the end of `word`.
 * Returns the transformed word.
 */
export function applyTelexToWord(word: string, key: string): string {
  if (!key || key.length !== 1) return word + key;
  const code = key.charCodeAt(0);
  const isAsciiAlpha = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  if (!isAsciiAlpha) return word + key;
  if (!word) return key;

  const k = key.toLowerCase();
  const chars = Array.from(word);
  const lastChar = chars[chars.length - 1];

  // 1. Handle 'd' / 'D' -> 'đ' / 'Đ' (and 'đ' + 'd' -> 'dd' undo)
  if (k === 'd') {
    if (word === 'đ') return 'dd';
    if (word === 'Đ') return 'D' + key;
    if (word === 'd') return 'đ';
    if (word === 'D') return 'Đ';

    const parsed = parseSyllable(word);
    if (parsed) {
      if (parsed.initial === 'd') {
        return buildSyllable({ ...parsed, initial: 'đ' });
      }
      if (parsed.initial === 'D') {
        return buildSyllable({ ...parsed, initial: 'Đ' });
      }
      if (parsed.initial === 'đ' && parsed.coda === '') {
        return buildSyllable({ ...parsed, initial: 'd' }) + key;
      }
      if (parsed.initial === 'Đ' && parsed.coda === '') {
        return buildSyllable({ ...parsed, initial: 'D' }) + key;
      }
    }
    return word + key;
  }

  // 2. Check if the last character itself is an immediate circumflex undo:
  // e.g. â + a -> aa, ê + e -> ee, ô + o -> oo
  if (k === 'a' || k === 'e' || k === 'o') {
    const lastV = decodeVowel(lastChar);
    if (lastV && lastV.base === k && lastV.mod === 1) {
      const reverted = encodeVowel({ ...lastV, mod: 0 });
      return chars.slice(0, -1).join('') + reverted + key;
    }
  }

  // 3. Check if the last character is an immediate horn/breve undo with 'w':
  // e.g. ă + w -> aw, ư + w -> uw, ơ + w -> ow, ươ + w -> uow
  if (k === 'w') {
    const lastV = decodeVowel(lastChar);
    if (lastV && lastV.mod === 2) {
      // Check if preceding vowel is also mod 2 (ươ + w -> uow)
      if (chars.length >= 2) {
        const prevV = decodeVowel(chars[chars.length - 2]);
        if (prevV && prevV.base === 'u' && prevV.mod === 2 && lastV.base === 'o') {
          const revU = encodeVowel({ ...prevV, mod: 0 });
          const revO = encodeVowel({ ...lastV, mod: 0 });
          return chars.slice(0, -2).join('') + revU + revO + key;
        }
      }
      const reverted = encodeVowel({ ...lastV, mod: 0 });
      return chars.slice(0, -1).join('') + reverted + key;
    }
  }

  const parsed = parseSyllable(word);
  if (!parsed) {
    return word + key;
  }

  // 4. Circumflex modifiers: a -> â, e -> ê, o -> ô
  if (k === 'a' || k === 'e' || k === 'o') {
    // Check if syllable already has circumflex on `k` (delayed undo, e.g. tân + a -> tana? No, only undo if mod===1 and coda==='')
    const targetIdx = parsed.vowels.findIndex((v) => v.base === k && v.mod === 0);
    if (targetIdx !== -1) {
      // Avoid turning valid diphthongs unless they form a valid circumflex cluster:
      // - 'a' + 'a' -> 'â' (valid in a, ua, oa? Wait: in Vietnamese, 'oa' + 'a' -> 'oaa' doesn't use 'ôa', wait: 'toan' + 'a' is not 'toân', 'tuân' is 'tuan' + 'a')
      const vBases = parsed.vowels.map((v) => v.base).join('');
      const canCircumflex =
        (k === 'a' && (vBases === 'a' || vBases === 'ay' || vBases === 'au' || vBases === 'ua' || vBases === 'uay')) ||
        (k === 'e' && (vBases === 'e' || vBases === 'eu' || vBases === 'ie' || vBases === 'ye' || vBases === 'ue' || vBases === 'uye')) ||
        (k === 'o' && (vBases === 'o' || vBases === 'oi' || vBases === 'uo'));

      if (canCircumflex) {
        const nextVowels = parsed.vowels.map((v, idx) =>
          idx === targetIdx ? { ...v, mod: 1 as VowelSpec['mod'] } : v
        );
        return buildSyllable({ ...parsed, vowels: nextVowels });
      }
    }
  }

  // 5. Horn / Breve modifier: 'w'
  if (k === 'w') {
    const vBases = parsed.vowels.map((v) => v.base).join('');

    // Check delayed undo if already modified with mod=2 and no unmodified target exists
    const hasUnmodifiedUo =
      (vBases.startsWith('uo') && (parsed.vowels[0].mod === 0 || parsed.vowels[1].mod === 0));

    if (!hasUnmodifiedUo && parsed.vowels.some((v) => v.mod === 2)) {
      const revertedVowels = parsed.vowels.map((v) =>
        v.mod === 2 ? { ...v, mod: 0 as VowelSpec['mod'] } : v
      );
      return buildSyllable({ ...parsed, vowels: revertedVowels }) + key;
    }

    // Compound uo / ưo / uơ -> ươ (e.g. nuoc + w -> nước, nguoi + w -> ngươi, nguwo + w -> ngươ)
    if (vBases === 'uo' || vBases === 'uoi' || vBases === 'uou') {
      const nextVowels = parsed.vowels.map((v, idx) =>
        idx === 0 || idx === 1 ? { ...v, mod: 2 as VowelSpec['mod'] } : v
      );
      return buildSyllable({ ...parsed, vowels: nextVowels });
    }

    // Single 'a' -> 'ă' (in a, oa, ua when initial is not preventing it)
    if (vBases === 'a' || vBases === 'oa') {
      const aIdx = parsed.vowels.findIndex((v) => v.base === 'a');
      if (aIdx !== -1 && parsed.coda.length === 0 || parsed.coda.length > 0) {
        const nextVowels = parsed.vowels.map((v, idx) =>
          idx === aIdx ? { ...v, mod: 2 as VowelSpec['mod'] } : v
        );
        return buildSyllable({ ...parsed, vowels: nextVowels });
      }
    }

    // Single 'o' -> 'ơ' (in o, oi)
    if (vBases === 'o' || vBases === 'oi') {
      const nextVowels = parsed.vowels.map((v, idx) =>
        idx === 0 ? { ...v, mod: 2 as VowelSpec['mod'] } : v
      );
      return buildSyllable({ ...parsed, vowels: nextVowels });
    }

    // Single 'u' -> 'ư' (in u, ua, ui, uu)
    if (vBases === 'u' || vBases === 'ua' || vBases === 'ui' || vBases === 'uu') {
      const nextVowels = parsed.vowels.map((v, idx) =>
        idx === 0 ? { ...v, mod: 2 as VowelSpec['mod'] } : v
      );
      return buildSyllable({ ...parsed, vowels: nextVowels });
    }

    return word + key;
  }

  // 6. Tone marks: s (1), f (2), r (3), x (4), j (5), and tone removal z (0)
  const toneMap: Record<string, VowelSpec['tone']> = {
    s: 1,
    f: 2,
    r: 3,
    x: 4,
    j: 5,
  };

  if (k in toneMap) {
    const newTone = toneMap[k];
    if (parsed.tone === newTone) {
      // Pressing the same tone key twice undoes the tone and appends literal key (e.g. cá + s -> cas, ò + f -> of)
      return buildSyllable({ ...parsed, tone: 0 }) + key;
    }
    return buildSyllable({ ...parsed, tone: newTone });
  }

  if (k === 'z') {
    if (parsed.tone !== 0) {
      return buildSyllable({ ...parsed, tone: 0 });
    }
    return word + key;
  }

  // 7. Normal letter appended (e.g. vowel or final consonant):
  // If the syllable already had a tone mark or "ưo" compound, re-parse `word + key` and reposition tone!
  const combined = word + key;
  const reparsed = parseSyllable(combined);
  if (reparsed && (reparsed.tone !== 0 || reparsed.vowels.some((v) => v.mod === 2))) {
    return buildSyllable(reparsed);
  }

  return combined;
}

/**
 * Applies Telex transformation to a text editor transition `(oldText, newText, newCursor)`.
 *
 * Designed to be 100% safe alongside both physical keyboards and virtual keyboards:
 * - Only triggers when strictly 1 ASCII letter was inserted at `newCursor - 1` with the rest of `oldText` intact.
 * - If a virtual keyboard's own IME already replaced/composed Vietnamese text (or undid a Telex sequence),
 *   `oldText` won't match `newText` minus the single inserted ASCII character, so this function returns `newText` untouched.
 * - Skips Telex inside unquoted spreadsheet formulas (`=VLOOKUP(...)`, `=IF(...)`).
 */
export function transformTextOnAsciiInsert(
  oldText: string,
  newText: string,
  newCursor: number = newText.length
): { text: string; cursor: number } {
  if (newText.length !== oldText.length + 1 || newCursor < 1 || newCursor > newText.length) {
    return { text: newText, cursor: newCursor };
  }

  const insertedIndex = newCursor - 1;
  const insertedChar = newText[insertedIndex];
  const code = insertedChar.charCodeAt(0);
  const isAsciiAlpha = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  if (!isAsciiAlpha) {
    return { text: newText, cursor: newCursor };
  }

  // Verify that oldText wasn't mutated elsewhere by an active soft-keyboard IME composition
  const prefixBeforeInsert = newText.slice(0, insertedIndex);
  const suffixAfterInsert = newText.slice(newCursor);
  if (prefixBeforeInsert + suffixAfterInsert !== oldText) {
    return { text: newText, cursor: newCursor };
  }

  // Check spreadsheet formula guard
  if (isUnquotedFormulaAt(newText, newCursor)) {
    return { text: newText, cursor: newCursor };
  }

  // Extract the word immediately before insertedIndex
  let wordStart = insertedIndex;
  while (wordStart > 0 && isVietnameseWordChar(newText[wordStart - 1])) {
    wordStart--;
  }

  const wordBefore = newText.slice(wordStart, insertedIndex);
  if (!wordBefore) {
    return { text: newText, cursor: newCursor };
  }

  const transformedWord = applyTelexToWord(wordBefore, insertedChar);
  const finalPrefix = newText.slice(0, wordStart) + transformedWord;
  return {
    text: finalPrefix + suffixAfterInsert,
    cursor: finalPrefix.length,
  };
}

/**
 * Helper to simulate typing a sequence of raw physical keyboard characters into an editor.
 */
export function simulatePhysicalTyping(keys: string, initialText: string = ''): string {
  let text = initialText;
  let cursor = text.length;
  for (const ch of keys) {
    const nextText = text.slice(0, cursor) + ch + text.slice(cursor);
    const nextCursor = cursor + 1;
    const res = transformTextOnAsciiInsert(text, nextText, nextCursor);
    text = res.text;
    cursor = res.cursor;
  }
  return text;
}
