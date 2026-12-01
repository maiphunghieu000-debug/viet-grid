import React, { useState } from 'react';
import {
  UploadCloud,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Download,
  FileArchive,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';

interface GitHubDeployPanelProps {
  defaultRepo: string;
  commitHash: string;
}

export const GitHubDeployPanel: React.FC<GitHubDeployPanelProps> = ({
  defaultRepo,
  commitHash,
}) => {
  const [repo, setRepo] = useState<string>(defaultRepo || 'maiphunghieu000-debug/viet-grid');
  const [branch, setBranch] = useState<string>('main');
  const [token, setToken] = useState<string>('');
  const [pushTag, setPushTag] = useState<boolean>(true);
  const [deploying, setDeploying] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    repoUrl: string;
    actionsUrl: string;
    releasesUrl: string;
    message: string;
    output: string;
  } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);

  const handleDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!repo.trim()) {
      setError('Vui lòng nhập kho lưu trữ đích (ví dụ: maiphunghieu000-debug/viet-grid).');
      return;
    }

    if (!token.trim()) {
      setError(
        'Vui lòng nhập GitHub Personal Access Token (PAT có quyền repo & workflow) để hệ thống đẩy trực tiếp commit đã sửa lên GitHub của bạn.'
      );
      return;
    }

    setDeploying(true);
    try {
      const response = await fetch('/api/deploy-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: repo.trim(),
          branch: branch.trim() || 'main',
          token: token.trim(),
          pushTag,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        setError(data.error || 'Không thể đẩy mã nguồn lên GitHub.');
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setDeploying(false);
    }
  };

  const manualCommands = `tar -xzf viet-grid-telex-fixed.tar.gz
cd viet-grid
git init && git branch -M main
git add -A && git commit -m "fix(android): support Vietnamese Telex input on physical keyboards"
git remote add origin https://github.com/${repo.trim() || 'maiphunghieu000-debug/viet-grid'}.git
git push -u origin main --force`;

  const copyCommands = () => {
    navigator.clipboard.writeText(manualCommands);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Direct Push Form */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
        <div className="border-b border-slate-200 pb-4">
          <div className="text-xs font-mono text-slate-500">
            Git Remote · https://github.com/{repo || 'maiphunghieu000-debug/viet-grid'}.git · Commit {commitHash}
          </div>
          <h2 className="text-lg font-semibold text-slate-900 mt-1">
            Triển khai trực tiếp lên GitHub ({repo || 'maiphunghieu000-debug/viet-grid'})
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Mã nguồn <code className="font-mono text-xs">gridcraft-android</code> đã được clone và tích hợp sẵn bộ gõ Telex cho bàn phím rời kèm workflow GitHub Actions tự động đóng gói file cài đặt APK.
          </p>
        </div>

        <form onSubmit={handleDeploy} className="space-y-4 pt-5" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="github-repo-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kho lưu trữ GitHub đích (owner/repo)
              </label>
              <input
                id="github-repo-input"
                type="text"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                placeholder="maiphunghieu000-debug/viet-grid"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="github-branch-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nhánh (Branch)
              </label>
              <input
                id="github-branch-input"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="github-token-input" className="block text-xs font-semibold text-slate-700">
                GitHub Personal Access Token (PAT)
              </label>
              <a
                href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=VietGrid+Deploy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
              >
                Tạo nhanh Token trên GitHub
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              id="github-token-input"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Token chỉ được sử dụng một lần để thực thi lệnh <code className="font-mono">git push</code> từ container lên <code className="font-mono">{repo}</code> và tuyệt đối không lưu lại trên đĩa.
            </p>
          </div>

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pushTag}
              onChange={(e) => setPushTag(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              Đẩy kèm tag phiên bản <code className="font-mono">v0.0.1-beta</code> để tự động kích hoạt workflow <strong>Release APK</strong> (biên dịch file <code className="font-mono">gridcraft-android-0.0.1-beta.apk</code> cho tablet ARM64 trên GitHub Actions).
            </span>
          </label>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {result && (
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="font-semibold">{result.message}</div>
              </div>
              {result.output && (
                <pre className="p-2.5 bg-slate-900 text-slate-100 rounded font-mono text-[11px] overflow-x-auto">
                  {result.output}
                </pre>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={result.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                >
                  Mở {repo}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={result.actionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                >
                  Xem tiến trình Build APK (GitHub Actions)
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              data-testid="deploy-submit-btn"
              disabled={deploying}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#185C37] hover:bg-[#13492b] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-4 h-4" />
              {deploying ? 'Đang đẩy mã nguồn lên GitHub...' : `Push & Deploy lên ${repo}`}
            </button>
          </div>
        </form>
      </div>

      {/* Offline Archive & CLI Push Alternative */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Tải gói mã nguồn hoặc đẩy qua Git CLI
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Bạn cũng có thể tải trực tiếp toàn bộ kho lưu trữ đã sửa lỗi Telex hoặc file Patch chuẩn Git về máy tính cá nhân:
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <a
            href="/api/download-archive"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileArchive className="w-4 h-4" />
            Tải viet-grid-telex-fixed.tar.gz
          </a>
          <a
            href="/api/download-patch"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Tải .patch
          </a>
        </div>

        <div className="pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Terminal className="w-3.5 h-3.5" />
              Lệnh đẩy thủ công lên {repo}
            </span>
            <button
              type="button"
              onClick={copyCommands}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? 'Đã sao chép' : 'Sao chép lệnh'}
            </button>
          </div>
          <pre className="p-3 bg-slate-950 text-slate-200 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
            {manualCommands}
          </pre>
        </div>
      </div>
    </div>
  );
};
