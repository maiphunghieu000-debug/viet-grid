import React, { useState, useRef, useEffect } from 'react';
import {
  Keyboard,
  Check,
  X,
  RotateCcw,
  Play,
  CornerDownLeft,
} from 'lucide-react';
import {
  transformTextOnAsciiInsert,
  simulatePhysicalTyping,
  isUnquotedFormulaAt,
} from '../utils/telex';

interface CellData {
  formula: string;
  display: string;
}

const INITIAL_CELLS: Record<string, CellData> = {
  A1: { formula: 'Họ và tên', display: 'Họ và tên' },
  B1: { formula: 'Phòng ban', display: 'Phòng ban' },
  C1: { formula: 'Điểm đánh giá', display: 'Điểm đánh giá' },
  D1: { formula: 'Xếp loại', display: 'Xếp loại' },
  A2: { formula: 'Nguyễn Văn An', display: 'Nguyễn Văn An' },
  B2: { formula: 'Kỹ thuật Phần mềm', display: 'Kỹ thuật Phần mềm' },
  C2: { formula: '8.5', display: '8.5' },
  D2: { formula: '=IF(C2>=5, "Đạt", "Trượt")', display: 'Đạt' },
  A3: { formula: 'Trần Thị Bình', display: 'Trần Thị Bình' },
  B3: { formula: 'Thiết kế Sản phẩm', display: 'Thiết kế Sản phẩm' },
  C3: { formula: '9.2', display: '9.2' },
  D3: { formula: '=IF(C3>=5, "Đạt", "Trượt")', display: 'Đạt' },
  A4: { formula: 'Lê Hoàng Cường', display: 'Lê Hoàng Cường' },
  B4: { formula: 'Kiểm thử Hệ thống', display: 'Kiểm thử Hệ thống' },
  C4: { formula: '4.5', display: '4.5' },
  D4: { formula: '=IF(C4>=5, "Đạt", "Trượt")', display: 'Trượt' },
  A5: { formula: '', display: '' },
  B5: { formula: '', display: '' },
  C5: { formula: '=AVERAGE(C2:C4)', display: '7.40' },
  D5: { formula: '', display: '' },
};

const COLS = ['A', 'B', 'C', 'D'];
const ROWS = [1, 2, 3, 4, 5, 6];

const TELEX_PRESETS = [
  {
    label: 'Gõ họ tên tiếng Việt',
    targetCell: 'A5',
    rawKeys: 'Phajm Minh DDuwcs',
    description: 'Thử nghiệm phụ âm dd -> đ, nguyên âm uw -> ư và dấu thanh',
  },
  {
    label: 'Gõ cụm nguyên âm ươ',
    targetCell: 'B5',
    rawKeys: 'Truwowfng Phoofng Duwowcj',
    description: 'Thử nghiệm uow / uwow -> ươ, oo -> ô trên bàn phím rời',
  },
  {
    label: 'Gõ công thức kèm chuỗi tiếng Việt',
    targetCell: 'D5',
    rawKeys: '=IF(C5>=8, "Xuaats sawcs", "Khas")',
    description: 'Giữ nguyên tên hàm =IF(...) nhưng vẫn gõ được Telex bên trong dấu ngoặc kép "..."',
  },
  {
    label: 'Gõ hàm Excel không bị lỗi dấu',
    targetCell: 'C6',
    rawKeys: '=VLOOKUP(A2, AA1:DD10, 2, FALSE)',
    description: 'Bảo vệ tuyệt đối tên hàm VLOOKUP (OO) và địa chỉ ô AA1:DD10 khỏi bị biến thành Ô hay Â/Đ',
  },
];

function evaluateSimpleFormula(formula: string, cells: Record<string, CellData>): string {
  const trimmed = formula.trim();
  if (!trimmed.startsWith('=')) return formula;

  // Handle =IF(C5>=8, "...", "...")
  const ifMatch = trimmed.match(/^=IF\(\s*([A-D][1-6])\s*(>=|>|<=|<|=)\s*([0-9.]+)\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\)$/i);
  if (ifMatch) {
    const [, ref, op, rhsStr, trueVal, falseVal] = ifMatch;
    const lhs = parseFloat(cells[ref.toUpperCase()]?.display || '0');
    const rhs = parseFloat(rhsStr);
    let cond = false;
    if (op === '>=') cond = lhs >= rhs;
    else if (op === '>') cond = lhs > rhs;
    else if (op === '<=') cond = lhs <= rhs;
    else if (op === '<') cond = lhs < rhs;
    else if (op === '=') cond = lhs === rhs;
    return cond ? trueVal : falseVal;
  }

  if (/^=AVERAGE\(C2:C4\)$/i.test(trimmed)) {
    const nums = ['C2', 'C3', 'C4'].map((r) => parseFloat(cells[r]?.display || '0'));
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return avg.toFixed(2);
  }

  return trimmed;
}

export const SpreadsheetTestbed: React.FC = () => {
  const [cells, setCells] = useState<Record<string, CellData>>(INITIAL_CELLS);
  const [activeCell, setActiveCell] = useState<string>('A5');
  const [editing, setEditing] = useState<boolean>(true);
  const [editText, setEditText] = useState<string>('');
  const [rawKeystrokeLog, setRawKeystrokeLog] = useState<string>('');
  const [fixEnabled, setFixEnabled] = useState<boolean>(true);
  const [traceSteps, setTraceSteps] = useState<Array<{ key: string; output: string }>>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = cells[activeCell]?.formula ?? '';
    setEditText(current);
  }, [activeCell]);

  const selectCell = (cellId: string, startEditing = true) => {
    if (editing && activeCell) {
      commitCurrentCell(activeCell, editText);
    }
    setActiveCell(cellId);
    setEditing(startEditing);
    setEditText(cells[cellId]?.formula ?? '');
    setRawKeystrokeLog('');
    setTraceSteps([]);
    if (startEditing) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  };

  const commitCurrentCell = (cellId: string, textToCommit: string) => {
    setCells((prev) => {
      const next = { ...prev };
      next[cellId] = {
        formula: textToCommit,
        display: evaluateSimpleFormula(textToCommit, next),
      };
      // Re-evaluate formulas
      for (const k of Object.keys(next)) {
        if (next[k].formula.startsWith('=')) {
          next[k] = {
            ...next[k],
            display: evaluateSimpleFormula(next[k].formula, next),
          };
        }
      }
      return next;
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    const cursor = e.target.selectionStart ?? newValue.length;

    if (!fixEnabled) {
      setEditText(newValue);
      return;
    }

    if (newValue.length === editText.length + 1 && cursor >= 1) {
      const insertedChar = newValue[cursor - 1];
      setRawKeystrokeLog((prev) => prev + insertedChar);
      const transformed = transformTextOnAsciiInsert(editText, newValue, cursor);
      setEditText(transformed.text);
      setTraceSteps((prev) => [...prev.slice(-11), { key: insertedChar, output: transformed.text }]);
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.setSelectionRange(transformed.cursor, transformed.cursor);
        }
      }, 0);
    } else {
      setEditText(newValue);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitCurrentCell(activeCell, editText);
      const col = activeCell[0];
      const row = Math.min(6, parseInt(activeCell.slice(1), 10) + 1);
      const nextId = `${col}${row}`;
      setActiveCell(nextId);
      setEditText(cells[nextId]?.formula ?? '');
      setRawKeystrokeLog('');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitCurrentCell(activeCell, editText);
      const colIdx = Math.min(COLS.length - 1, COLS.indexOf(activeCell[0]) + (e.shiftKey ? -1 : 1));
      const row = activeCell.slice(1);
      const nextId = `${COLS[Math.max(0, colIdx)]}${row}`;
      setActiveCell(nextId);
      setEditText(cells[nextId]?.formula ?? '');
      setRawKeystrokeLog('');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setEditText(cells[activeCell]?.formula ?? '');
      setRawKeystrokeLog('');
      setTraceSteps([]);
    }
  };

  const runPreset = (preset: (typeof TELEX_PRESETS)[number]) => {
    commitCurrentCell(activeCell, editText);
    setActiveCell(preset.targetCell);
    setEditing(true);
    setRawKeystrokeLog(preset.rawKeys);

    const steps: Array<{ key: string; output: string }> = [];
    let current = '';
    for (const ch of preset.rawKeys) {
      if (fixEnabled) {
        const res = transformTextOnAsciiInsert(current, current + ch, current.length + 1);
        current = res.text;
      } else {
        current = current + ch;
      }
      steps.push({ key: ch, output: current });
    }

    setEditText(current);
    setTraceSteps(steps.slice(-12));
    commitCurrentCell(preset.targetCell, current);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const resetGrid = () => {
    setCells(INITIAL_CELLS);
    setActiveCell('A5');
    setEditText('');
    setRawKeystrokeLog('');
    setTraceSteps([]);
  };

  const formulaModeActive = isUnquotedFormulaAt(editText, editText.length);

  return (
    <div className="space-y-6">
      {/* Control Strip & Mode Comparison */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Trình mô phỏng GridCraft Android Tablet & Bàn phím rời (Telex Engine)
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Chọn một ô bất kỳ và gõ trực tiếp bằng bàn phím của bạn hoặc chạy các kịch bản kiểm thử bên dưới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              data-testid="toggle-telex-fixed"
              onClick={() => {
                setFixEnabled(true);
                if (rawKeystrokeLog) {
                  const fixed = simulatePhysicalTyping(rawKeystrokeLog);
                  setEditText(fixed);
                  commitCurrentCell(activeCell, fixed);
                }
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                fixEnabled
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bản đã sửa (Telex Bàn phím rời: BẬT)
            </button>
            <button
              type="button"
              data-testid="toggle-telex-raw"
              onClick={() => {
                setFixEnabled(false);
                if (rawKeystrokeLog) {
                  setEditText(rawKeystrokeLog);
                  commitCurrentCell(activeCell, rawKeystrokeLog);
                }
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !fixEnabled
                  ? 'bg-rose-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bản gốc bị lỗi (Raw KeyEvent)
            </button>
          </div>

          <button
            type="button"
            data-testid="reset-grid-btn"
            onClick={resetGrid}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại bảng tính
          </button>
        </div>
      </div>

      {/* Preset Test Scenarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {TELEX_PRESETS.map((preset, idx) => (
          <button
            key={preset.label}
            type="button"
            data-testid={`preset-btn-${idx}`}
            onClick={() => runPreset(preset)}
            className="text-left bg-white border border-slate-200 hover:border-emerald-600 rounded-xl p-4 transition-colors group cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-500">
                Ô {preset.targetCell} · Phím rời
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                <Play className="w-3 h-3" />
                Chạy thử
              </span>
            </div>
            <div className="text-sm font-semibold text-slate-900 mt-1">
              {preset.label}
            </div>
            <div className="mt-2 font-mono text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-md px-2.5 py-1.5 truncate">
              {preset.rawKeys}
            </div>
            <p className="text-xs text-slate-500 mt-2 line-clamp-2">
              {preset.description}
            </p>
          </button>
        ))}
      </div>

      {/* Simulated GridCraft Android Tablet Interface */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Android Status / App Header Bar */}
        <div className="bg-[#185C37] text-white px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs text-emerald-100">
              Book1.xlsx
            </span>
            <span aria-hidden="true" className="text-emerald-300/60">·</span>
            <span className="text-xs text-emerald-100 truncate">
              Ô đang chọn: <strong className="font-mono text-white">{activeCell}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-emerald-100 shrink-0">
            <Keyboard className="w-4 h-4" />
            <span>
              {fixEnabled
                ? formulaModeActive
                  ? 'Chế độ Công thức Excel (Bảo vệ tên hàm)'
                  : 'Bàn phím rời: Telex Tiếng Việt Hoạt động'
                : 'Bàn phím rời: Chưa qua bộ xử lý Telex'}
            </span>
          </div>
        </div>

        {/* Grid Viewport */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-xs font-mono text-slate-600">
                <th className="w-12 py-2 px-2 border-r border-slate-200 text-center font-medium select-none">
                  #
                </th>
                {COLS.map((col) => (
                  <th
                    key={col}
                    className={`py-2 px-3 border-r border-slate-200 text-center font-semibold select-none ${
                      activeCell.startsWith(col) ? 'bg-emerald-50 text-emerald-800' : ''
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row} className="border-b border-slate-200">
                  <td
                    className={`py-2 px-2 border-r border-slate-200 text-center font-mono text-xs text-slate-500 bg-slate-50 select-none ${
                      activeCell.endsWith(String(row)) ? 'bg-emerald-50 text-emerald-800 font-semibold' : ''
                    }`}
                  >
                    {row}
                  </td>
                  {COLS.map((col) => {
                    const cellId = `${col}${row}`;
                    const isSelected = activeCell === cellId;
                    const cell = cells[cellId] || { formula: '', display: '' };
                    const isHeaderRow = row === 1;
                    const isNumeric = col === 'C' && row > 1;
                    return (
                      <td
                        key={cellId}
                        onClick={() => selectCell(cellId, true)}
                        data-testid={`grid-cell-${cellId}`}
                        className={`py-2.5 px-3 border-r border-slate-200 cursor-pointer transition-colors min-w-[160px] ${
                          isSelected
                            ? 'ring-2 ring-inset ring-[#185C37] bg-emerald-50/30'
                            : isHeaderRow
                            ? 'bg-slate-50/80 font-semibold text-slate-800'
                            : 'hover:bg-slate-50'
                        } ${isNumeric ? 'text-right font-mono tabular-nums' : 'text-left'}`}
                      >
                        <div className="min-h-[20px] truncate text-slate-900">
                          {isSelected && editing ? editText : cell.display}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* GridCraft Formula Bar (Chrome.kt FormulaBar replica) */}
        <div className="bg-slate-50 border-t border-slate-200 px-3 py-2 flex items-center gap-2">
          <div className="px-2.5 py-1 text-sm font-serif italic font-semibold text-slate-700 border-r border-slate-300 select-none">
            fx
          </div>
          <label htmlFor="gridcraft-formula-input" className="sr-only">
            Thanh công thức và nhập liệu ô {activeCell}
          </label>
          <input
            id="gridcraft-formula-input"
            ref={inputRef}
            type="text"
            value={editText}
            onChange={handleInputChange}
            onKeyDown={handleInputKeyDown}
            placeholder="Nhập văn bản tiếng Việt kiểu Telex hoặc công thức (=SUM, =IF...)"
            className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="button"
            aria-label="Hủy sửa ô"
            onClick={() => {
              setEditText(cells[activeCell]?.formula ?? '');
              setRawKeystrokeLog('');
              setTraceSteps([]);
            }}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Xác nhận nhập ô"
            onClick={() => commitCurrentCell(activeCell, editText)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#185C37] hover:bg-[#13492b] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            Nhập (Enter)
          </button>
        </div>

        {/* Keystroke Trace Footer */}
        <div className="bg-slate-900 text-slate-200 px-4 py-3 text-xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-400">Chuỗi phím vật lý đã gõ:</span>
            <code className="font-mono text-amber-300 bg-slate-800 px-2 py-0.5 rounded">
              {rawKeystrokeLog || '(chưa gõ phím)'}
            </code>
            <span aria-hidden="true" className="text-slate-600">→</span>
            <span className="text-slate-400">Kết quả tại ô {activeCell}:</span>
            <code
              data-testid="formula-output-preview"
              className="font-mono text-emerald-300 bg-slate-800 px-2 py-0.5 rounded"
            >
              {editText || '(trống)'}
            </code>
          </div>
          {traceSteps.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto text-slate-400 font-mono">
              <CornerDownLeft className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              {traceSteps.slice(-5).map((step, idx) => (
                <span key={idx} className="whitespace-nowrap">
                  [{step.key} → {step.output}]
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
