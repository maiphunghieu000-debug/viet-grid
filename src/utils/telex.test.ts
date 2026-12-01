import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simulatePhysicalTyping,
  transformTextOnAsciiInsert,
  isUnquotedFormulaAt,
} from './telex';

test('Telex vowels and consonant dd', () => {
  assert.equal(simulatePhysicalTyping('aa'), 'â');
  assert.equal(simulatePhysicalTyping('aw'), 'ă');
  assert.equal(simulatePhysicalTyping('ee'), 'ê');
  assert.equal(simulatePhysicalTyping('oo'), 'ô');
  assert.equal(simulatePhysicalTyping('ow'), 'ơ');
  assert.equal(simulatePhysicalTyping('uw'), 'ư');
  assert.equal(simulatePhysicalTyping('dd'), 'đ');
  assert.equal(simulatePhysicalTyping('DD'), 'Đ');
  assert.equal(simulatePhysicalTyping('Dd'), 'Đ');
});

test('Telex common Vietnamese words and phrases', () => {
  assert.equal(simulatePhysicalTyping('Tieengs Vieetj'), 'Tiếng Việt');
  assert.equal(simulatePhysicalTyping('tiengse vietje'), 'tiếng việt');
  assert.equal(simulatePhysicalTyping('nguwowif'), 'người');
  assert.equal(simulatePhysicalTyping('nguowif'), 'người');
  assert.equal(simulatePhysicalTyping('nguoiwf'), 'người');
  assert.equal(simulatePhysicalTyping('dduwowcj'), 'được');
  assert.equal(simulatePhysicalTyping('dduowcj'), 'được');
  assert.equal(simulatePhysicalTyping('duocwj'), 'dược');
  assert.equal(simulatePhysicalTyping('duocwjd'), 'được');
  assert.equal(simulatePhysicalTyping('huwowng'), 'hương');
  assert.equal(simulatePhysicalTyping('thuowng'), 'thương');
  assert.equal(simulatePhysicalTyping('truowfng'), 'trường');
  assert.equal(simulatePhysicalTyping('nuowcs'), 'nước');
  assert.equal(simulatePhysicalTyping('hoaf'), 'hòa');
  assert.equal(simulatePhysicalTyping('hoafng'), 'hoàng');
  assert.equal(simulatePhysicalTyping('toans'), 'toán');
  assert.equal(simulatePhysicalTyping('tosan'), 'toán');
  assert.equal(simulatePhysicalTyping('quoocs'), 'quốc');
  assert.equal(simulatePhysicalTyping('quows'), 'quớ');
  assert.equal(simulatePhysicalTyping('quas'), 'quá');
  assert.equal(simulatePhysicalTyping('gias'), 'giá');
  assert.equal(simulatePhysicalTyping('gif'), 'gì');
  assert.equal(simulatePhysicalTyping('giuwx'), 'giữ');
  assert.equal(simulatePhysicalTyping('giuwax'), 'giữa');
  assert.equal(simulatePhysicalTyping('tuaans'), 'tuấn');
  assert.equal(simulatePhysicalTyping('tuansa'), 'tuấn');
  assert.equal(simulatePhysicalTyping('luaatj'), 'luật');
  assert.equal(simulatePhysicalTyping('ngoaif'), 'ngoài');
  assert.equal(simulatePhysicalTyping('khuyur'), 'khuỷu');
  assert.equal(simulatePhysicalTyping('nguyeenx'), 'nguyễn');
  assert.equal(simulatePhysicalTyping('chuyeenj'), 'chuyện');
  assert.equal(simulatePhysicalTyping('tuyeets'), 'tuyết');
  assert.equal(simulatePhysicalTyping('hoawcj'), 'hoặc');
  assert.equal(simulatePhysicalTyping('quawng'), 'quăng');
  assert.equal(simulatePhysicalTyping('xooong'), 'xoong');
});

test('Telex double-key undo and English cluster preservation', () => {
  // English clusters not valid in Vietnamese (fr, cl) stay English naturally
  assert.equal(simulatePhysicalTyping('free'), 'free');
  assert.equal(simulatePhysicalTyping('class'), 'class');
  assert.equal(simulatePhysicalTyping('add'), 'add');
  // Double-key Telex escape for syllables that match Vietnamese initials
  assert.equal(simulatePhysicalTyping('seee'), 'see');
  assert.equal(simulatePhysicalTyping('seeem'), 'seem');
  assert.equal(simulatePhysicalTyping('tooo'), 'too');
  assert.equal(simulatePhysicalTyping('offf'), 'off');
  assert.equal(simulatePhysicalTyping('laww'), 'law');
  assert.equal(simulatePhysicalTyping('lawws'), 'laws');
  assert.equal(simulatePhysicalTyping('cass'), 'cas');
  assert.equal(simulatePhysicalTyping('casse'), 'case');
  assert.equal(simulatePhysicalTyping('roww'), 'row');
  assert.equal(simulatePhysicalTyping('ddd'), 'dd');
  assert.equal(simulatePhysicalTyping('aaa'), 'aa');
  assert.equal(simulatePhysicalTyping('aww'), 'aw');
});

test('Telex tone removal with z', () => {
  assert.equal(simulatePhysicalTyping('toansz'), 'toan');
  assert.equal(simulatePhysicalTyping('size'), 'size');
  assert.equal(simulatePhysicalTyping('zero'), 'zero');
});

test('Spreadsheet formula guard preserves Excel formulas and cell references', () => {
  assert.equal(isUnquotedFormulaAt('=VLOOKUP(A1, AA1:DD10, 2)', 15), true);
  assert.equal(isUnquotedFormulaAt('=IF(A1>0, "Đạt', 14), false);

  assert.equal(simulatePhysicalTyping('=VLOOKUP(A1, AA1:DD10, 2, FALSE)'), '=VLOOKUP(A1, AA1:DD10, 2, FALSE)');
  assert.equal(simulatePhysicalTyping('=WEEKDAY(A1)+ROWS(B1:B5)+ADDRESS(1,1)'), '=WEEKDAY(A1)+ROWS(B1:B5)+ADDRESS(1,1)');
  assert.equal(
    simulatePhysicalTyping('=IF(A1>=5, "DDajt", "Truwowjt")'),
    '=IF(A1>=5, "Đạt", "Trượt")'
  );
});

test('Virtual keyboard IME composition does not double-trigger', () => {
  // When virtual keyboard already converted "a" -> "á", length did not increase by 1 ASCII char
  const imeComposed = transformTextOnAsciiInsert('a', 'á', 1);
  assert.equal(imeComposed.text, 'á');

  // When virtual keyboard undid "á" -> "as", oldText ("á") != prefix ("a")
  const imeUndone = transformTextOnAsciiInsert('á', 'as', 2);
  assert.equal(imeUndone.text, 'as');
});
