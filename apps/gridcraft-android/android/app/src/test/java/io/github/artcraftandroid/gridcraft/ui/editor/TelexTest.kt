package io.github.artcraftandroid.gridcraft.ui.editor

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TelexTest {
    private fun typeKeys(keys: String, initial: String = ""): String {
        var value = TextFieldValue(initial, TextRange(initial.length))
        for (ch in keys) {
            value = Telex.appendHardwareChar(value, ch.toString())
        }
        return value.text
    }

    @Test
    fun vowels_and_dyed_d() {
        assertEquals("â", typeKeys("aa"))
        assertEquals("ă", typeKeys("aw"))
        assertEquals("ê", typeKeys("ee"))
        assertEquals("ô", typeKeys("oo"))
        assertEquals("ơ", typeKeys("ow"))
        assertEquals("ư", typeKeys("uw"))
        assertEquals("đ", typeKeys("dd"))
        assertEquals("Đ", typeKeys("DD"))
        assertEquals("Đ", typeKeys("Dd"))
    }

    @Test
    fun common_vietnamese_words_and_phrases() {
        assertEquals("Tiếng Việt", typeKeys("Tieengs Vieetj"))
        assertEquals("tiếng việt", typeKeys("tiengse vietje"))
        assertEquals("người", typeKeys("nguwowif"))
        assertEquals("người", typeKeys("nguowif"))
        assertEquals("người", typeKeys("nguoiwf"))
        assertEquals("được", typeKeys("dduwowcj"))
        assertEquals("được", typeKeys("dduowcj"))
        assertEquals("được", typeKeys("duocwjd"))
        assertEquals("hương", typeKeys("huwowng"))
        assertEquals("trường", typeKeys("truowfng"))
        assertEquals("nước", typeKeys("nuowcs"))
        assertEquals("hòa", typeKeys("hoaf"))
        assertEquals("hoàng", typeKeys("hoafng"))
        assertEquals("toán", typeKeys("toans"))
        assertEquals("toán", typeKeys("tosan"))
        assertEquals("quốc", typeKeys("quoocs"))
        assertEquals("quớ", typeKeys("quows"))
        assertEquals("quá", typeKeys("quas"))
        assertEquals("giá", typeKeys("gias"))
        assertEquals("gì", typeKeys("gif"))
        assertEquals("giữ", typeKeys("giuwx"))
        assertEquals("giữa", typeKeys("giuwax"))
        assertEquals("tuấn", typeKeys("tuaans"))
        assertEquals("luật", typeKeys("luaatj"))
        assertEquals("ngoài", typeKeys("ngoaif"))
        assertEquals("khuỷu", typeKeys("khuyur"))
        assertEquals("nguyễn", typeKeys("nguyeenx"))
        assertEquals("chuyện", typeKeys("chuyeenj"))
        assertEquals("tuyết", typeKeys("tuyeets"))
    }

    @Test
    fun double_key_undo_and_english_words() {
        assertEquals("free", typeKeys("free"))
        assertEquals("class", typeKeys("class"))
        assertEquals("add", typeKeys("add"))
        assertEquals("see", typeKeys("seee"))
        assertEquals("too", typeKeys("tooo"))
        assertEquals("off", typeKeys("offf"))
        assertEquals("law", typeKeys("laww"))
        assertEquals("row", typeKeys("roww"))
        assertEquals("dd", typeKeys("ddd"))
        assertEquals("aa", typeKeys("aaa"))
        assertEquals("aw", typeKeys("aww"))
    }

    @Test
    fun formulas_stay_intact_outside_string_literals() {
        assertTrue(Telex.isUnquotedFormulaAt("=VLOOKUP(A1, AA1:DD10, 2)", 15))
        assertFalse(Telex.isUnquotedFormulaAt("=IF(A1>0, \"Đạt", 14))
        assertEquals("=VLOOKUP(A1, AA1:DD10, 2, FALSE)", typeKeys("=VLOOKUP(A1, AA1:DD10, 2, FALSE)"))
        assertEquals("=IF(A1>=5, \"Đạt\", \"Trượt\")", typeKeys("=IF(A1>=5, \"DDajt\", \"Truwowjt\")"))
    }
}
