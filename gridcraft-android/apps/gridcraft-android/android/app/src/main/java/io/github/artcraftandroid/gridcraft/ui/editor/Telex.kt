package io.github.artcraftandroid.gridcraft.ui.editor

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue

/**
 * Vietnamese Telex input processor for physical (hardware) keyboards.
 *
 * When a physical keyboard is attached to an Android tablet, hardware key presses often bypass the
 * soft keyboard's Vietnamese IME composition (or arrive directly through [GridView]'s hardware key
 * listener before the formula bar's [androidx.compose.foundation.text.BasicTextField] establishes an
 * InputConnection). This processor transforms raw ASCII Telex sequences into precomposed Vietnamese
 * Unicode while coexisting transparently with soft keyboards and preserving Excel formula syntax.
 */
object Telex {
    data class VowelSpec(
        val base: Char,
        val mod: Int, // 0 = none, 1 = circumflex (^), 2 = breve/horn (ă, ơ, ư)
        val tone: Int, // 0 = ngang, 1 = sắc, 2 = huyền, 3 = hỏi, 4 = ngã, 5 = nặng
        val upper: Boolean,
    )

    private data class VowelRow(
        val base: Char,
        val mod: Int,
        val lower: String,
        val upper: String,
    )

    private val VOWEL_TABLE = listOf(
        VowelRow('a', 0, "aáàảãạ", "AÁÀẢÃẠ"),
        VowelRow('a', 1, "âấầẩẫậ", "ÂẤẦẨẪẬ"),
        VowelRow('a', 2, "ăắằẳẵặ", "ĂẮẰẲẴẶ"),
        VowelRow('e', 0, "eéèẻẽẹ", "EÉÈẺẼẸ"),
        VowelRow('e', 1, "êếềểễệ", "ÊẾỀỂỄỆ"),
        VowelRow('i', 0, "iíìỉĩị", "IÍÌỈĨỊ"),
        VowelRow('o', 0, "oóòỏõọ", "OÓÒỎÕỌ"),
        VowelRow('o', 1, "ôốồổỗộ", "ÔỐỒỔỖỘ"),
        VowelRow('o', 2, "ơớờởỡợ", "ƠỚỜỞỠỢ"),
        VowelRow('u', 0, "uúùủũụ", "UÚÙỦŨỤ"),
        VowelRow('u', 2, "ưứừửữự", "ƯỨỪỬỮỰ"),
        VowelRow('y', 0, "yýỳỷỹỵ", "YÝỲỶỸỴ"),
    )

    private val CHAR_TO_VOWEL: Map<Char, VowelSpec> = buildMap {
        for (row in VOWEL_TABLE) {
            for (tone in 0..5) {
                put(row.lower[tone], VowelSpec(row.base, row.mod, tone, upper = false))
                put(row.upper[tone], VowelSpec(row.base, row.mod, tone, upper = true))
            }
        }
    }

    private val VALID_INITIALS = setOf(
        "", "b", "c", "ch", "d", "đ", "g", "gh", "gi", "h", "k", "kh", "l", "m",
        "n", "ng", "ngh", "nh", "p", "ph", "qu", "r", "s", "t", "th", "tr", "v", "x",
    )

    private val VALID_CODAS = setOf("", "c", "ch", "m", "n", "ng", "nh", "p", "t")

    private data class ParsedSyllable(
        val initial: String,
        val vowels: List<VowelSpec>,
        val coda: String,
        val tone: Int,
    )

    fun decodeVowel(ch: Char): VowelSpec? = CHAR_TO_VOWEL[ch]

    fun encodeVowel(v: VowelSpec): Char {
        for (row in VOWEL_TABLE) {
            if (row.base == v.base && row.mod == v.mod) {
                return if (v.upper) row.upper[v.tone] else row.lower[v.tone]
            }
        }
        return if (v.upper) v.base.uppercaseChar() else v.base
    }

    private fun isAsciiAlpha(ch: Char): Boolean = ch in 'a'..'z' || ch in 'A'..'Z'

    fun isVietnameseWordChar(ch: Char): Boolean =
        isAsciiAlpha(ch) || ch == 'đ' || ch == 'Đ' || CHAR_TO_VOWEL.containsKey(ch)

    /**
     * True when [cursorIndex] inside [fullText] is in an unquoted spreadsheet formula expression
     * (starts with `=` and has an even number of `"` quotes before the cursor).
     */
    fun isUnquotedFormulaAt(fullText: String, cursorIndex: Int): Boolean {
        if (!fullText.trimStart().startsWith("=")) return false
        var quotes = 0
        val limit = cursorIndex.coerceIn(0, fullText.length)
        for (i in 0 until limit) {
            if (fullText[i] == '"') quotes++
        }
        return quotes % 2 == 0
    }

    private fun parseSyllable(word: String): ParsedSyllable? {
        if (word.isEmpty()) return null
        val n = word.length
        var vStart = -1
        for (i in 0 until n) {
            if (decodeVowel(word[i]) != null) {
                vStart = i
                break
            }
        }
        if (vStart == -1) return null

        // Handle 'qu' and 'gi' initial clusters when followed by another vowel
        val firstV = decodeVowel(word[vStart])
        if (vStart == 1 && word[0].lowercaseChar() == 'q' && firstV?.base == 'u' && firstV.mod == 0 && n > 2 && decodeVowel(word[2]) != null) {
            vStart = 2
        } else if (vStart == 1 && word[0].lowercaseChar() == 'g' && firstV?.base == 'i' && firstV.mod == 0 && n > 2 && decodeVowel(word[2]) != null) {
            vStart = 2
        }

        var vEnd = vStart
        val vowels = mutableListOf<VowelSpec>()
        var tone = 0
        while (vEnd < n) {
            val v = decodeVowel(word[vEnd]) ?: break
            if (v.tone != 0) tone = v.tone
            vowels.add(v.copy(tone = 0))
            vEnd++
        }

        for (i in vEnd until n) {
            if (decodeVowel(word[i]) != null) return null
        }

        val initial = word.substring(0, vStart)
        val coda = word.substring(vEnd)
        if (initial.lowercase() !in VALID_INITIALS) return null
        if (coda.lowercase() !in VALID_CODAS) return null
        if (vowels.isEmpty() || vowels.size > 3) return null

        return ParsedSyllable(initial, vowels, coda, tone)
    }

    private fun canonicalToneIndex(vowels: List<VowelSpec>, coda: String): Int {
        if (vowels.size <= 1) return 0
        val uoIdx = vowels.indexOfFirst { it.base == 'o' && it.mod == 2 }
        if (uoIdx != -1) return uoIdx
        val modIdx = vowels.indexOfFirst { it.mod != 0 }
        if (modIdx != -1) return modIdx
        if (vowels.size == 3) return 1
        return if (coda.isNotEmpty()) 1 else 0
    }

    private fun buildSyllable(s: ParsedSyllable): String {
        val vowels = s.vowels.map { it.copy(tone = 0) }.toMutableList()
        for (i in 0 until vowels.size - 1) {
            if (vowels[i].base == 'u' && vowels[i].mod == 2 && vowels[i + 1].base == 'o' && vowels[i + 1].mod == 0) {
                if (s.coda.isNotEmpty() || vowels.size >= 3) {
                    vowels[i + 1] = vowels[i + 1].copy(mod = 2)
                }
            }
        }
        if (s.tone != 0 && vowels.isNotEmpty()) {
            val idx = canonicalToneIndex(vowels, s.coda)
            vowels[idx] = vowels[idx].copy(tone = s.tone)
        }
        val sb = StringBuilder(s.initial)
        for (v in vowels) sb.append(encodeVowel(v))
        sb.append(s.coda)
        return sb.toString()
    }

    /**
     * Transforms a single word when ASCII character [key] is typed at its end.
     */
    fun applyTelexToWord(word: String, key: Char): String {
        if (!isAsciiAlpha(key)) return word + key
        if (word.isEmpty()) return key.toString()

        val k = key.lowercaseChar()
        val lastChar = word.last()

        // 1. Consonant stroke: d + d -> đ, đ + d -> dd
        if (k == 'd') {
            if (word == "đ") return "dd"
            if (word == "Đ") return "D$key"
            if (word == "d") return "đ"
            if (word == "D") return "Đ"

            val parsed = parseSyllable(word)
            if (parsed != null) {
                when {
                    parsed.initial == "d" -> return buildSyllable(parsed.copy(initial = "đ"))
                    parsed.initial == "D" -> return buildSyllable(parsed.copy(initial = "Đ"))
                    parsed.initial == "đ" && parsed.coda.isEmpty() -> return buildSyllable(parsed.copy(initial = "d")) + key
                    parsed.initial == "Đ" && parsed.coda.isEmpty() -> return buildSyllable(parsed.copy(initial = "D")) + key
                }
            }
            return word + key
        }

        // 2. Immediate circumflex undo: â + a -> aa, ê + e -> ee, ô + o -> oo
        if (k == 'a' || k == 'e' || k == 'o') {
            val lastV = decodeVowel(lastChar)
            if (lastV != null && lastV.base == k && lastV.mod == 1) {
                val reverted = encodeVowel(lastV.copy(mod = 0))
                return word.dropLast(1) + reverted + key
            }
        }

        // 3. Immediate horn/breve undo: ă + w -> aw, ư + w -> uw, ơ + w -> ow, ươ + w -> uow
        if (k == 'w') {
            val lastV = decodeVowel(lastChar)
            if (lastV != null && lastV.mod == 2) {
                if (word.length >= 2) {
                    val prevV = decodeVowel(word[word.length - 2])
                    if (prevV != null && prevV.base == 'u' && prevV.mod == 2 && lastV.base == 'o') {
                        val revU = encodeVowel(prevV.copy(mod = 0))
                        val revO = encodeVowel(lastV.copy(mod = 0))
                        return word.dropLast(2) + revU + revO + key
                    }
                }
                val reverted = encodeVowel(lastV.copy(mod = 0))
                return word.dropLast(1) + reverted + key
            }
        }

        val parsed = parseSyllable(word) ?: return word + key

        // 4. Circumflex modifiers: a -> â, e -> ê, o -> ô
        if (k == 'a' || k == 'e' || k == 'o') {
            val targetIdx = parsed.vowels.indexOfFirst { it.base == k && it.mod == 0 }
            if (targetIdx != -1) {
                val vBases = parsed.vowels.map { it.base }.joinToString("")
                val canCircumflex =
                    (k == 'a' && vBases in setOf("a", "ay", "au", "ua", "uay")) ||
                    (k == 'e' && vBases in setOf("e", "eu", "ie", "ye", "ue", "uye")) ||
                    (k == 'o' && vBases in setOf("o", "oi", "uo"))
                if (canCircumflex) {
                    val nextVowels = parsed.vowels.mapIndexed { idx, v ->
                        if (idx == targetIdx) v.copy(mod = 1) else v
                    }
                    return buildSyllable(parsed.copy(vowels = nextVowels))
                }
            }
        }

        // 5. Horn / breve modifier: w -> ă, ơ, ư, ươ
        if (k == 'w') {
            val vBases = parsed.vowels.map { it.base }.joinToString("")
            val hasUnmodifiedUo = vBases.startsWith("uo") && (parsed.vowels[0].mod == 0 || parsed.vowels[1].mod == 0)

            if (!hasUnmodifiedUo && parsed.vowels.any { it.mod == 2 }) {
                val revertedVowels = parsed.vowels.map { if (it.mod == 2) it.copy(mod = 0) else it }
                return buildSyllable(parsed.copy(vowels = revertedVowels)) + key
            }

            if (vBases in setOf("uo", "uoi", "uou")) {
                val nextVowels = parsed.vowels.mapIndexed { idx, v ->
                    if (idx == 0 || idx == 1) v.copy(mod = 2) else v
                }
                return buildSyllable(parsed.copy(vowels = nextVowels))
            }

            if (vBases in setOf("a", "oa")) {
                val aIdx = parsed.vowels.indexOfFirst { it.base == 'a' }
                if (aIdx != -1) {
                    val nextVowels = parsed.vowels.mapIndexed { idx, v ->
                        if (idx == aIdx) v.copy(mod = 2) else v
                    }
                    return buildSyllable(parsed.copy(vowels = nextVowels))
                }
            }

            if (vBases in setOf("o", "oi")) {
                val nextVowels = parsed.vowels.mapIndexed { idx, v ->
                    if (idx == 0) v.copy(mod = 2) else v
                }
                return buildSyllable(parsed.copy(vowels = nextVowels))
            }

            if (vBases in setOf("u", "ua", "ui", "uu")) {
                val nextVowels = parsed.vowels.mapIndexed { idx, v ->
                    if (idx == 0) v.copy(mod = 2) else v
                }
                return buildSyllable(parsed.copy(vowels = nextVowels))
            }

            return word + key
        }

        // 6. Tone marks: s (1), f (2), r (3), x (4), j (5), and tone removal z (0)
        val newTone = when (k) {
            's' -> 1
            'f' -> 2
            'r' -> 3
            'x' -> 4
            'j' -> 5
            else -> -1
        }
        if (newTone != -1) {
            return if (parsed.tone == newTone) {
                buildSyllable(parsed.copy(tone = 0)) + key
            } else {
                buildSyllable(parsed.copy(tone = newTone))
            }
        }

        if (k == 'z') {
            return if (parsed.tone != 0) {
                buildSyllable(parsed.copy(tone = 0))
            } else {
                word + key
            }
        }

        // 7. Normal character appended: reposition tone if syllable already has a tone or horn/breve
        val combined = word + key
        val reparsed = parseSyllable(combined)
        if (reparsed != null && (reparsed.tone != 0 || reparsed.vowels.any { it.mod == 2 })) {
            return buildSyllable(reparsed)
        }

        return combined
    }

    /**
     * Transforms a single-character ASCII insertion transition `(oldText -> newText)` at [newCursor].
     * Leaves soft-keyboard IME multi-character replacements and unquoted formulas untouched.
     */
    fun transformTextOnAsciiInsert(
        oldText: String,
        newText: String,
        newCursor: Int = newText.length,
    ): Pair<String, Int> {
        if (newText.length != oldText.length + 1 || newCursor < 1 || newCursor > newText.length) {
            return newText to newCursor
        }
        val insertedIndex = newCursor - 1
        val insertedChar = newText[insertedIndex]
        if (!isAsciiAlpha(insertedChar)) {
            return newText to newCursor
        }

        val prefixBeforeInsert = newText.substring(0, insertedIndex)
        val suffixAfterInsert = newText.substring(newCursor)
        if (prefixBeforeInsert + suffixAfterInsert != oldText) {
            return newText to newCursor
        }

        if (isUnquotedFormulaAt(newText, newCursor)) {
            return newText to newCursor
        }

        var wordStart = insertedIndex
        while (wordStart > 0 && isVietnameseWordChar(newText[wordStart - 1])) {
            wordStart--
        }

        val wordBefore = newText.substring(wordStart, insertedIndex)
        if (wordBefore.isEmpty()) {
            return newText to newCursor
        }

        val transformedWord = applyTelexToWord(wordBefore, insertedChar)
        val finalPrefix = newText.substring(0, wordStart) + transformedWord
        return (finalPrefix + suffixAfterInsert) to finalPrefix.length
    }

    /**
     * Transforms a [TextFieldValue] transition inside Compose's [androidx.compose.foundation.text.BasicTextField].
     */
    fun transformTextFieldValue(oldValue: TextFieldValue, newValue: TextFieldValue): TextFieldValue {
        // If an external soft-keyboard IME is actively modifying a multi-char composing span
        // that altered existing characters, transformTextOnAsciiInsert will detect the prefix mismatch
        // and leave newValue untouched.
        val cursor = newValue.selection.end.coerceIn(0, newValue.text.length)
        if (!newValue.selection.collapsed) return newValue
        val (transformedText, transformedCursor) = transformTextOnAsciiInsert(oldValue.text, newValue.text, cursor)
        if (transformedText == newValue.text) return newValue
        return TextFieldValue(
            text = transformedText,
            selection = TextRange(transformedCursor),
        )
    }

    /**
     * Transforms a plain [String] `onValueChange` transition (e.g. in [androidx.compose.material3.OutlinedTextField]).
     */
    fun transformStringChange(oldText: String, newText: String): String {
        if (newText.length != oldText.length + 1) return newText
        // Find where the single character was inserted
        var diffIdx = 0
        while (diffIdx < oldText.length && oldText[diffIdx] == newText[diffIdx]) {
            diffIdx++
        }
        return transformTextOnAsciiInsert(oldText, newText, diffIdx + 1).first
    }

    /**
     * Appends a character from a hardware [androidx.compose.ui.input.key.KeyEvent] directly into [current]
     * at the cursor position and applies Telex transformation.
     */
    fun appendHardwareChar(current: TextFieldValue, inserted: String): TextFieldValue {
        val text = current.text
        val start = minOf(current.selection.start, current.selection.end).coerceIn(0, text.length)
        val end = maxOf(current.selection.start, current.selection.end).coerceIn(0, text.length)
        val baseText = text.substring(0, start) + text.substring(end)
        val rawNext = baseText.substring(0, start) + inserted + baseText.substring(start)
        val nextCursor = start + inserted.length
        if (inserted.length == 1) {
            val (transformedText, transformedCursor) = transformTextOnAsciiInsert(baseText, rawNext, nextCursor)
            return TextFieldValue(transformedText, TextRange(transformedCursor))
        }
        return TextFieldValue(rawNext, TextRange(nextCursor))
    }
}
