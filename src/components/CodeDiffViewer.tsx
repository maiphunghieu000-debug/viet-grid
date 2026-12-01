import React, { useState, useEffect } from 'react';
import { FileCode, GitCommit, Download, FileArchive, Check, Copy } from 'lucide-react';

export interface ChangedFileItem {
  path: string;
  language: string;
  status: 'added' | 'modified';
  summary: string;
}

interface CodeDiffViewerProps {
  commitHash: string;
  commitSubject: string;
  files: ChangedFileItem[];
}

export const CodeDiffViewer: React.FC<CodeDiffViewerProps> = ({
  commitHash,
  commitSubject,
  files,
}) => {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path || '');
  const [viewMode, setViewMode] = useState<'diff' | 'content'>('diff');
  const [fileData, setFileData] = useState<{
    content: string;
    diff: string;
    summary: string;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedPath && files.length > 0) {
      setSelectedPath(files[0].path);
    }
  }, [files, selectedPath]);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setLoading(true);
    fetch(`/api/file-content?path=${encodeURIComponent(selectedPath)}`)
      .then((res) => res.json())
      .then((data) => {
        if (active && !data.error) {
          setFileData(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  const handleCopy = () => {
    if (!fileData) return;
    const text = viewMode === 'diff' ? fileData.diff : fileData.content;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Root Cause Analysis Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <GitCommit className="w-3.5 h-3.5 text-emerald-700" />
              <span>Commit {commitHash}</span>
              <span aria-hidden="true">·</span>
              <span>10 tệp đã sửa đổi (+1,000 / -29 dòng)</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1">
              {commitSubject}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/download-patch"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Tải bản vá (.patch)
            </a>
            <a
              href="/api/download-archive"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileArchive className="w-3.5 h-3.5" />
              Tải trọn bộ mã nguồn (.tar.gz)
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 text-sm">
          <div>
            <div className="font-semibold text-slate-900">
              01. Nguyên nhân mất dấu trên GridView &amp; gridKey()
            </div>
            <p className="text-slate-600 text-xs leading-relaxed mt-1">
              Khi chọn ô trên lưới mà chưa mở sẵn thanh công thức, tiêu điểm nằm ở <code className="font-mono">Canvas</code> (không có <code className="font-mono">InputConnection</code>). Phím đầu tiên và các phím gõ nhanh từ bàn phím rời đi qua <code className="font-mono">vm.gridKey(e)</code> dưới dạng mã ASCII thô (<code className="font-mono">utf16CodePoint</code>), làm mất trạng thái ghép dấu Telex.
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">
              02. Kẹt phím rời khi bật bàn phím số (keypad = true)
            </div>
            <p className="text-slate-600 text-xs leading-relaxed mt-1">
              Trong <code className="font-mono">AppViewModel.kt</code> dòng 1719, lệnh <code className="font-mono">if (keypad) return false</code> chặn hoàn toàn phím từ bàn phím rời khi ô có định dạng số/tiền tệ. Bản vá tự động chuyển <code className="font-mono">keypad = false</code> ngay khi phát hiện phím gõ từ bàn phím rời.
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">
              03. Bộ gõ Telex tích hợp trong Kotlin &amp; Rust
            </div>
            <p className="text-slate-600 text-xs leading-relaxed mt-1">
              Bổ sung <code className="font-mono">Telex.kt</code> và <code className="font-mono">telex.rs</code> xử lý trọn vẹn nguyên âm (<code className="font-mono">aa, aw, ee, oo, ow, uw, uow</code>), phụ âm <code className="font-mono">dd</code>, 5 dấu thanh (<code className="font-mono">s, f, r, x, j</code>) + xóa dấu (<code className="font-mono">z</code>), tự động giữ nguyên công thức Excel (<code className="font-mono">=VLOOKUP</code>).
            </p>
          </div>
        </div>
      </div>

      {/* File Browser & Code/Diff Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Danh sách tệp đã sửa trong kho lưu trữ ({files.length})
          </div>
          <div className="divide-y divide-slate-200">
            {files.map((file) => {
              const shortName = file.path.split('/').pop() || file.path;
              const isSelected = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {shortName}
                    </span>
                    <span className="text-xs font-mono text-slate-500 shrink-0">
                      {file.status === 'added' ? 'Mới' : 'Sửa'} · {file.language}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                    {file.path}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                    {file.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode className="w-4 h-4 text-slate-600 shrink-0" />
              <span className="font-mono text-xs font-medium text-slate-800 truncate">
                {selectedPath}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('diff')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'diff'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Git Diff
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('content')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'content'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Toàn bộ tệp
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Đã chép' : 'Sao chép'}
              </button>
            </div>
          </div>

          {fileData?.summary && (
            <div className="px-4 py-2.5 bg-slate-50/50 border-b border-slate-200 text-xs text-slate-600">
              {fileData.summary}
            </div>
          )}

          <div className="bg-slate-950 text-slate-100 p-4 overflow-x-auto max-h-[600px] overflow-y-auto">
            {loading ? (
              <div className="py-12 text-center text-xs font-mono text-slate-400">
                Đang tải nội dung tệp từ kho Git...
              </div>
            ) : (
              <pre className="text-xs font-mono leading-relaxed">
                {(viewMode === 'diff' ? fileData?.diff : fileData?.content) || ''}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
