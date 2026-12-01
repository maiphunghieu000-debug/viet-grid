//! Vietnamese Telex input processor for physical (hardware) keyboards in GridCraft.
//!
//! Converts raw ASCII Telex key sequences (`aa` -> `â`, `aw` -> `ă`, `ee` -> `ê`, `oo` -> `ô`,
//! `ow` -> `ơ`, `uw` -> `ư`, `dd` -> `đ`, `uo`+`w` -> `ươ`, and tone marks `s`, `f`, `r`, `x`,
//! `j`, `z`) into precomposed Vietnamese Unicode while preserving Excel formula expressions outside
//! string literals (`=VLOOKUP(A1, AA1:DD10, 2)`).

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct VowelSpec {
    pub base: char,
    pub modifier: u8, // 0 = none, 1 = circumflex (^), 2 = breve/horn (ă, ơ, ư)
    pub tone: u8,     // 0 = ngang, 1 = sắc, 2 = huyền, 3 = hỏi, 4 = ngã, 5 = nặng
    pub upper: bool,
}

struct VowelRow {
    base: char,
    modifier: u8,
    lower: [char; 6],
    upper: [char; 6],
}

const VOWEL_TABLE: [VowelRow; 12] = [
    VowelRow { base: 'a', modifier: 0, lower: ['a', 'á', 'à', 'ả', 'ã', 'ạ'], upper: ['A', 'Á', 'À', 'Ả', 'Ã', 'Ạ'] },
    VowelRow { base: 'a', modifier: 1, lower: ['â', 'ấ', 'ầ', 'ẩ', 'ẫ', 'ậ'], upper: ['Â', 'Ấ', 'Ầ', 'Ẩ', 'Ẫ', 'Ậ'] },
    VowelRow { base: 'a', modifier: 2, lower: ['ă', 'ắ', 'ằ', 'ẳ', 'ẵ', 'ặ'], upper: ['Ă', 'Ắ', 'Ằ', 'Ẳ', 'Ẵ', 'Ặ'] },
    VowelRow { base: 'e', modifier: 0, lower: ['e', 'é', 'è', 'ẻ', 'ẽ', 'ẹ'], upper: ['E', 'É', 'È', 'Ẻ', 'Ẽ', 'Ẹ'] },
    VowelRow { base: 'e', modifier: 1, lower: ['ê', 'ế', 'ề', 'ể', 'ễ', 'ệ'], upper: ['Ê', 'Ế', 'Ề', 'Ể', 'Ễ', 'Ệ'] },
    VowelRow { base: 'i', modifier: 0, lower: ['i', 'í', 'ì', 'ỉ', 'ĩ', 'ị'], upper: ['I', 'Í', 'Ì', 'Ỉ', 'Ĩ', 'Ị'] },
    VowelRow { base: 'o', modifier: 0, lower: ['o', 'ó', 'ò', 'ỏ', 'õ', 'ọ'], upper: ['O', 'Ó', 'Ò', 'Ỏ', 'Õ', 'Ọ'] },
    VowelRow { base: 'o', modifier: 1, lower: ['ô', 'ố', 'ồ', 'ổ', 'ỗ', 'ộ'], upper: ['Ô', 'Ố', 'Ồ', 'Ổ', 'Ỗ', 'Ộ'] },
    VowelRow { base: 'o', modifier: 2, lower: ['ơ', 'ớ', 'ờ', 'ở', 'ỡ', 'ợ'], upper: ['Ơ', 'Ớ', 'Ờ', 'Ở', 'Ỡ', 'Ợ'] },
    VowelRow { base: 'u', modifier: 0, lower: ['u', 'ú', 'ù', 'ủ', 'ũ', 'ụ'], upper: ['U', 'Ú', 'Ù', 'Ủ', 'Ũ', 'Ụ'] },
    VowelRow { base: 'u', modifier: 2, lower: ['ư', 'ứ', 'ừ', 'ử', 'ữ', 'ự'], upper: ['Ư', 'Ứ', 'Ừ', 'Ử', 'Ữ', 'Ự'] },
    VowelRow { base: 'y', modifier: 0, lower: ['y', 'ý', 'ỳ', 'ỷ', 'ỹ', 'ỵ'], upper: ['Y', 'Ý', 'Ỳ', 'Ỷ', 'Ỹ', 'Ỵ'] },
];

const VALID_INITIALS: [&str; 28] = [
    "", "b", "c", "ch", "d", "đ", "g", "gh", "gi", "h", "k", "kh", "l", "m",
    "n", "ng", "ngh", "nh", "p", "ph", "qu", "r", "s", "t", "th", "tr", "v", "x",
];

const VALID_CODAS: [&str; 9] = ["", "c", "ch", "m", "n", "ng", "nh", "p", "t"];

pub fn decode_vowel(ch: char) -> Option<VowelSpec> {
    for row in &VOWEL_TABLE {
        for (tone, (&lo, &up)) in row.lower.iter().zip(row.upper.iter()).enumerate() {
            let t = u8::try_from(tone).unwrap_or(0);
            if ch == lo {
                return Some(VowelSpec { base: row.base, modifier: row.modifier, tone: t, upper: false });
            }
            if ch == up {
                return Some(VowelSpec { base: row.base, modifier: row.modifier, tone: t, upper: true });
            }
        }
    }
    None
}

pub fn encode_vowel(v: VowelSpec) -> char {
    let idx = usize::from(v.tone.min(5));
    for row in &VOWEL_TABLE {
        if row.base == v.base && row.modifier == v.modifier {
            return if v.upper { row.upper[idx] } else { row.lower[idx] };
        }
    }
    if v.upper { v.base.to_ascii_uppercase() } else { v.base }
}

pub fn is_vietnamese_word_char(ch: char) -> bool {
    ch.is_ascii_alphabetic() || ch == 'đ' || ch == 'Đ' || decode_vowel(ch).is_some()
}

pub fn is_unquoted_formula_at(full_text: &str, cursor_chars: usize) -> bool {
    if !full_text.trim_start().starts_with('=') {
        return false;
    }
    let quotes = full_text
        .chars()
        .take(cursor_chars)
        .filter(|&c| c == '"')
        .count();
    quotes % 2 == 0
}

#[derive(Clone, Debug)]
struct ParsedSyllable {
    initial: String,
    vowels: Vec<VowelSpec>,
    coda: String,
    tone: u8,
}

fn parse_syllable(word: &str) -> Option<ParsedSyllable> {
    let chars: Vec<char> = word.chars().collect();
    if chars.is_empty() {
        return None;
    }
    let n = chars.len();
    let mut v_start = chars.iter().position(|&c| decode_vowel(c).is_some())?;

    if v_start == 1
        && chars.first().is_some_and(|c| c.eq_ignore_ascii_case(&'q'))
        && chars.get(1).and_then(|&c| decode_vowel(c)).is_some_and(|v| v.base == 'u' && v.modifier == 0)
        && chars.get(2).and_then(|&c| decode_vowel(c)).is_some()
    {
        v_start = 2;
    } else if v_start == 1
        && chars.first().is_some_and(|c| c.eq_ignore_ascii_case(&'g'))
        && chars.get(1).and_then(|&c| decode_vowel(c)).is_some_and(|v| v.base == 'i' && v.modifier == 0)
        && chars.get(2).and_then(|&c| decode_vowel(c)).is_some()
    {
        v_start = 2;
    }

    let mut v_end = v_start;
    let mut vowels = Vec::new();
    let mut tone = 0_u8;

    while v_end < n {
        let Some(mut v) = chars.get(v_end).and_then(|&c| decode_vowel(c)) else {
            break;
        };
        if v.tone != 0 {
            tone = v.tone;
        }
        v.tone = 0;
        vowels.push(v);
        v_end += 1;
    }

    if chars.iter().skip(v_end).any(|&c| decode_vowel(c).is_some()) {
        return None;
    }

    let initial: String = chars.iter().take(v_start).collect();
    let coda: String = chars.iter().skip(v_end).collect();

    let init_lower = initial.to_lowercase();
    let coda_lower = coda.to_lowercase();

    if !VALID_INITIALS.contains(&init_lower.as_str()) {
        return None;
    }
    if !VALID_CODAS.contains(&coda_lower.as_str()) {
        return None;
    }
    if vowels.is_empty() || vowels.len() > 3 {
        return None;
    }

    Some(ParsedSyllable { initial, vowels, coda, tone })
}

fn canonical_tone_index(vowels: &[VowelSpec], coda: &str) -> usize {
    if vowels.len() <= 1 {
        return 0;
    }
    if let Some(idx) = vowels.iter().position(|v| v.base == 'o' && v.modifier == 2) {
        return idx;
    }
    if let Some(idx) = vowels.iter().position(|v| v.modifier != 0) {
        return idx;
    }
    if vowels.len() == 3 {
        return 1;
    }
    usize::from(!coda.is_empty())
}

fn build_syllable(s: &ParsedSyllable) -> String {
    let mut vowels: Vec<VowelSpec> = s
        .vowels
        .iter()
        .map(|v| VowelSpec { tone: 0, ..*v })
        .collect();

    if vowels.len() >= 2 && (!s.coda.is_empty() || vowels.len() >= 3) {
        for i in 0..(vowels.len() - 1) {
            let is_u_horn = vowels.get(i).is_some_and(|v| v.base == 'u' && v.modifier == 2);
            let is_plain_o = vowels.get(i + 1).is_some_and(|v| v.base == 'o' && v.modifier == 0);
            if is_u_horn && is_plain_o {
                if let Some(v_o) = vowels.get_mut(i + 1) {
                    v_o.modifier = 2;
                }
            }
        }
    }

    if s.tone != 0 && !vowels.is_empty() {
        let idx = canonical_tone_index(&vowels, &s.coda);
        if let Some(v) = vowels.get_mut(idx) {
            v.tone = s.tone;
        }
    }

    let mut out = String::with_capacity(s.initial.len() + vowels.len() * 2 + s.coda.len());
    out.push_str(&s.initial);
    for v in vowels {
        out.push(encode_vowel(v));
    }
    out.push_str(&s.coda);
    out
}

pub fn apply_telex_to_word(word: &str, key: char) -> String {
    if !key.is_ascii_alphabetic() {
        let mut s = String::from(word);
        s.push(key);
        return s;
    }
    if word.is_empty() {
        return key.to_string();
    }

    let k = key.to_ascii_lowercase();
    let chars: Vec<char> = word.chars().collect();
    let last_char = chars.last().copied().unwrap_or(key);

    if k == 'd' {
        if word == "đ" {
            return String::from("dd");
        }
        if word == "Đ" {
            return format!("D{key}");
        }
        if word == "d" {
            return String::from("đ");
        }
        if word == "D" {
            return String::from("Đ");
        }
        if let Some(mut parsed) = parse_syllable(word) {
            if parsed.initial == "d" {
                parsed.initial = String::from("đ");
                return build_syllable(&parsed);
            }
            if parsed.initial == "D" {
                parsed.initial = String::from("Đ");
                return build_syllable(&parsed);
            }
            if parsed.initial == "đ" && parsed.coda.is_empty() {
                parsed.initial = String::from("d");
                let mut s = build_syllable(&parsed);
                s.push(key);
                return s;
            }
            if parsed.initial == "Đ" && parsed.coda.is_empty() {
                parsed.initial = String::from("D");
                let mut s = build_syllable(&parsed);
                s.push(key);
                return s;
            }
        }
        let mut s = String::from(word);
        s.push(key);
        return s;
    }

    if matches!(k, 'a' | 'e' | 'o') {
        if let Some(last_v) = decode_vowel(last_char) {
            if last_v.base == k && last_v.modifier == 1 {
                let reverted = encode_vowel(VowelSpec { modifier: 0, ..last_v });
                let mut out: String = chars.iter().take(chars.len().saturating_sub(1)).collect();
                out.push(reverted);
                out.push(key);
                return out;
            }
        }
    }

    if k == 'w' {
        if let Some(last_v) = decode_vowel(last_char) {
            if last_v.modifier == 2 {
                if chars.len() >= 2 {
                    if let Some(prev_v) = chars.get(chars.len() - 2).and_then(|&c| decode_vowel(c)) {
                        if prev_v.base == 'u' && prev_v.modifier == 2 && last_v.base == 'o' {
                            let rev_u = encode_vowel(VowelSpec { modifier: 0, ..prev_v });
                            let rev_o = encode_vowel(VowelSpec { modifier: 0, ..last_v });
                            let mut out: String = chars.iter().take(chars.len().saturating_sub(2)).collect();
                            out.push(rev_u);
                            out.push(rev_o);
                            out.push(key);
                            return out;
                        }
                    }
                }
                let reverted = encode_vowel(VowelSpec { modifier: 0, ..last_v });
                let mut out: String = chars.iter().take(chars.len().saturating_sub(1)).collect();
                out.push(reverted);
                out.push(key);
                return out;
            }
        }
    }

    let Some(mut parsed) = parse_syllable(word) else {
        let mut s = String::from(word);
        s.push(key);
        return s;
    };

    if matches!(k, 'a' | 'e' | 'o') {
        if let Some(target_idx) = parsed.vowels.iter().position(|v| v.base == k && v.modifier == 0) {
            let v_bases: String = parsed.vowels.iter().map(|v| v.base).collect();
            let can_circumflex = (k == 'a' && matches!(v_bases.as_str(), "a" | "ay" | "au" | "ua" | "uay"))
                || (k == 'e' && matches!(v_bases.as_str(), "e" | "eu" | "ie" | "ye" | "ue" | "uye"))
                || (k == 'o' && matches!(v_bases.as_str(), "o" | "oi" | "uo"));
            if can_circumflex {
                if let Some(v) = parsed.vowels.get_mut(target_idx) {
                    v.modifier = 1;
                }
                return build_syllable(&parsed);
            }
        }
    }

    if k == 'w' {
        let v_bases: String = parsed.vowels.iter().map(|v| v.base).collect();
        let has_unmodified_uo = v_bases.starts_with("uo")
            && (parsed.vowels.first().is_some_and(|v| v.modifier == 0)
                || parsed.vowels.get(1).is_some_and(|v| v.modifier == 0));

        if !has_unmodified_uo && parsed.vowels.iter().any(|v| v.modifier == 2) {
            for v in &mut parsed.vowels {
                if v.modifier == 2 {
                    v.modifier = 0;
                }
            }
            let mut s = build_syllable(&parsed);
            s.push(key);
            return s;
        }

        if matches!(v_bases.as_str(), "uo" | "uoi" | "uou") {
            if let Some(v0) = parsed.vowels.get_mut(0) {
                v0.modifier = 2;
            }
            if let Some(v1) = parsed.vowels.get_mut(1) {
                v1.modifier = 2;
            }
            return build_syllable(&parsed);
        }

        if matches!(v_bases.as_str(), "a" | "oa") {
            if let Some(a_idx) = parsed.vowels.iter().position(|v| v.base == 'a') {
                if let Some(va) = parsed.vowels.get_mut(a_idx) {
                    va.modifier = 2;
                }
                return build_syllable(&parsed);
            }
        }

        if matches!(v_bases.as_str(), "o" | "oi" | "u" | "ua" | "ui" | "uu") {
            if let Some(v0) = parsed.vowels.get_mut(0) {
                v0.modifier = 2;
            }
            return build_syllable(&parsed);
        }

        let mut s = String::from(word);
        s.push(key);
        return s;
    }

    let new_tone = match k {
        's' => Some(1_u8),
        'f' => Some(2_u8),
        'r' => Some(3_u8),
        'x' => Some(4_u8),
        'j' => Some(5_u8),
        _ => None,
    };

    if let Some(t) = new_tone {
        if parsed.tone == t {
            parsed.tone = 0;
            let mut s = build_syllable(&parsed);
            s.push(key);
            return s;
        }
        parsed.tone = t;
        return build_syllable(&parsed);
    }

    if k == 'z' {
        if parsed.tone != 0 {
            parsed.tone = 0;
            return build_syllable(&parsed);
        }
        let mut s = String::from(word);
        s.push(key);
        return s;
    }

    let mut combined = String::from(word);
    combined.push(key);
    if let Some(reparsed) = parse_syllable(&combined) {
        if reparsed.tone != 0 || reparsed.vowels.iter().any(|v| v.modifier == 2) {
            return build_syllable(&reparsed);
        }
    }

    combined
}
