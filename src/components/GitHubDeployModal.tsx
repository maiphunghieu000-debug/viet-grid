import React, { useState, useEffect, useRef } from 'react';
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
  KeyRound,
  RefreshCw,
} from 'lucide-react';

interface GitHubDeployPanelProps {
  defaultRepo: string;
  commitHash: string;
}

interface DeployResult {
  success: boolean;
  repo: string;
  branch: string;
  repoUrl: string;
  actionsUrl: string;
  releasesUrl: string;
  message: string;
  output: string;
}

interface RemoteRepoStatus {
  exists: boolean;
  repo?: string;
  htmlUrl?: string;
  defaultBranch?: string;
  updatedAt?: string | null;
  latestSha?: string | null;
  latestMessage?: string | null;
  latestRun?: {
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    htmlUrl: string;
    createdAt: string;
  } | null;
  latestRelease?: {
    tagName: string;
    name: string;
    htmlUrl: string;
    assets: Array<{ name: string; downloadUrl: string; size: number }>;
  } | null;
}

interface DeviceFlowSession {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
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
  const [result, setResult] = useState<DeployResult | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Remote status on GitHub
  const [remoteStatus, setRemoteStatus] = useState<RemoteRepoStatus | null>(null);
  const [loadingRemote, setLoadingRemote] = useState<boolean>(false);

  // 1-Click GitHub Device Flow state
  const [deviceSession, setDeviceSession] = useState<DeviceFlowSession | null>(null);
  const [startingDevice, setStartingDevice] = useState<boolean>(false);
  const [pollingDevice, setPollingDevice] = useState<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);

  const fetchRemoteStatus = async (targetRepo: string) => {
    setLoadingRemote(true);
    try {
      const resp = await fetch(`/api/github-remote-status?repo=${encodeURIComponent(targetRepo)}`);
      if (resp.ok) {
        const data = await resp.json();
        setRemoteStatus(data);
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoadingRemote(false);
    }
  };

  useEffect(() => {
    fetchRemoteStatus(repo);
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  const startDeviceFlow = async () => {
    setError(null);
    setResult(null);
    setStartingDevice(true);

    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    try {
      const resp = await fetch('/api/github-device/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await resp.json();
      if (!resp.ok || !data.device_code) {
        setError(data.error || 'Không thể khởi tạo mã đăng nhập GitHub Device Flow.');
        setStartingDevice(false);
        return;
      }

      setDeviceSession(data);
      setStartingDevice(false);
      setPollingDevice(true);

      // Copy user_code automatically if clipboard available
      try {
        await navigator.clipboard.writeText(data.user_code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 3000);
      } catch {
        // Ignore clipboard failure
      }

      const intervalMs = Math.max((Number(data.interval) || 5) + 1, 5) * 1000;
      pollTimerRef.current = window.setInterval(async () => {
        try {
          const pollResp = await fetch('/api/github-device/poll', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              device_code: data.device_code,
              repo: repo.trim(),
              branch: branch.trim(),
              pushTag,
            }),
          });
          const pollData = await pollResp.json();

          if (pollData.status === 'completed' && pollData.success) {
            if (pollTimerRef.current) {
              window.clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            setPollingDevice(false);
            setDeviceSession(null);
            setResult(pollData);
            fetchRemoteStatus(repo.trim());
          } else if (pollData.status === 'failed') {
            if (pollTimerRef.current) {
              window.clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            setPollingDevice(false);
            setError(pollData.error || 'Xác thực GitHub Device Flow thất bại.');
          }
        } catch {
          // Keep polling on transient errors
        }
      }, intervalMs);
    } catch (err) {
      setStartingDevice(false);
      setError(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.');
    }
  };

  const handleDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!token.trim()) {
      setError(
        'Vui lòng nhập GitHub Personal Access Token (PAT có quyền repo & workflow) hoặc nhấn nút "Đăng nhập GitHub 1-Click & Tự động Push" ở khung bên trên.'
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
          branch: branch.trim(),
          token: token.trim(),
          pushTag,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        setError(data.error || 'Không thể đẩy mã nguồn lên GitHub.');
      } else {
        setResult(data);
        setToken('');
        fetchRemoteStatus(repo.trim());
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Lỗi kết nối tới máy chủ triển khai.'
      );
    } finally {
      setDeploying(false);
    }
  };

  const manualGitCommands = `tar -xzf viet-grid-telex-fixed.tar.gz
cd viet-grid
git init && git branch -M ${branch || 'main'}
git add -A && git commit -m "fix(android): support Vietnamese Telex input on physical keyboards"
git remote add origin https://github.com/${repo || 'maiphunghieu000-debug/viet-grid'}.git
git push -u origin ${branch || 'main'} --force`;

  const copyCommands = async () => {
    try {
      await navigator.clipboard.writeText(manualGitCommands);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Ignore
    }
  };

  const copyUserCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: 1-Click Device Flow + PAT Push */}
      <div className="lg:col-span-7 space-y-6">
        {/* Method 1: 1-Click GitHub Device Flow (No PAT creation needed) */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <div className="text-xs font-mono text-emerald-700 font-semibold">
                CÁCH 1 (KHUYÊN DÙNG · KHÔNG CẦN TẠO TOKEN) · Commit {commitHash}
              </div>
              <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                Đăng nhập GitHub 1-Click & Tự động Push lên {repo}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Ủy quyền trực tiếp qua mã thiết bị GitHub chuẩn (Device Flow). Ngay khi bạn bấm xác nhận trên GitHub, hệ thống sẽ tự động <code className="font-mono">git push --force</code> toàn bộ mã nguồn Rust/Android đã sửa Telex kèm tag <code className="font-mono">v0.0.1-beta</code>.
              </p>
            </div>
          </div>

          {!deviceSession ? (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-testid="device-flow-start-btn"
                onClick={startDeviceFlow}
                disabled={startingDevice}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {startingDevice
                  ? 'Đang lấy mã xác thực GitHub...'
                  : `Lấy mã 1-Click & Tự động Push lên ${repo}`}
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    Bước 1: Sao chép mã xác thực thiết bị
                  </div>
                  <div className="flex items-center gap-2.5 mt-1">
                    <span
                      data-testid="github-user-code"
                      className="font-mono text-2xl font-bold tracking-widest text-slate-900 bg-white px-3.5 py-1.5 rounded-lg border border-emerald-300 tabular-nums"
                    >
                      {deviceSession.user_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyUserCode(deviceSession.user_code)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          Đã chép mã
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Sao chép mã
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800 mb-1.5">
                    Bước 2: Mở trang xác nhận GitHub
                  </div>
                  <a
                    href={deviceSession.verification_uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Mở github.com/login/device
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-200/80 text-xs text-emerald-900">
                <span className="inline-flex items-center gap-2 font-medium">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                  {pollingDevice
                    ? `Đang chờ bạn nhập mã ${deviceSession.user_code} trên GitHub để tự động push lên ${repo}...`
                    : 'Đã sẵn sàng'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (pollTimerRef.current) {
                      window.clearInterval(pollTimerRef.current);
                      pollTimerRef.current = null;
                    }
                    setPollingDevice(false);
                    setDeviceSession(null);
                  }}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Method 2: Direct Personal Access Token Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="border-b border-slate-200 pb-4">
            <div className="text-xs font-mono text-slate-500">
              CÁCH 2 · DÙNG PERSONAL ACCESS TOKEN (PAT)
            </div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              Đẩy trực tiếp bằng GitHub Personal Access Token
            </h3>
          </div>

          <form onSubmit={handleDeploy} className="space-y-4 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="github-repo-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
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
                <label
                  htmlFor="github-branch-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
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
                <label
                  htmlFor="github-token-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  GitHub Personal Access Token (PAT)
                </label>
                <a
                  href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=VietGrid+Telex+Deploy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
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
                  <a
                    href={result.releasesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                  >
                    Tải APK tại GitHub Releases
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
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#185C37] hover:bg-[#13492b] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <UploadCloud className="w-4 h-4" />
                {deploying ? 'Đang đẩy mã nguồn lên GitHub...' : `Push & Deploy lên ${repo}`}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Right Column: Live GitHub Status & Direct Archive/Patch Downloads */}
      <div className="lg:col-span-5 space-y-4">
        {/* Live GitHub Repo Status Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Trạng thái trực tiếp trên GitHub ({repo})
            </h3>
            <button
              type="button"
              onClick={() => fetchRemoteStatus(repo)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRemote ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>

          {remoteStatus?.exists ? (
            <div className="text-xs text-slate-600 space-y-2 pt-1">
              <div>
                Kho lưu trữ:{' '}
                <a
                  href={`https://github.com/${repo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-semibold text-emerald-700 hover:underline"
                >
                  github.com/{repo}
                </a>{' '}
                · Nhánh mặc định: <strong className="font-mono text-slate-800">{remoteStatus.defaultBranch}</strong>
              </div>
              {remoteStatus.latestSha && (
                <div>
                  Commit mới nhất trên GitHub:{' '}
                  <code className="font-mono font-semibold text-slate-800 tabular-nums">
                    {remoteStatus.latestSha}
                  </code>{' '}
                  — <span className="text-slate-700">{remoteStatus.latestMessage}</span>
                </div>
              )}

              {remoteStatus.latestRun && (
                <div className="pt-1.5 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      GitHub Actions ({remoteStatus.latestRun.name}):{' '}
                      <strong
                        className={
                          remoteStatus.latestRun.conclusion === 'success'
                            ? 'text-emerald-700'
                            : remoteStatus.latestRun.conclusion === 'failure'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                        }
                      >
                        {remoteStatus.latestRun.status === 'completed'
                          ? remoteStatus.latestRun.conclusion === 'success'
                            ? 'Build APK thành công'
                            : `Lỗi (${remoteStatus.latestRun.conclusion})`
                          : 'Đang biên dịch APK...'}
                      </strong>
                    </span>
                    <a
                      href={remoteStatus.latestRun.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Xem nhật ký
                    </a>
                  </div>
                </div>
              )}

              {remoteStatus.latestRelease && remoteStatus.latestRelease.assets.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="font-semibold text-slate-800">
                    Bản phát hành APK ({remoteStatus.latestRelease.tagName}):
                  </div>
                  <div className="space-y-1">
                    {remoteStatus.latestRelease.assets.map((asset) => (
                      <a
                        key={asset.name}
                        href={asset.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 transition-colors"
                      >
                        <span className="font-mono truncate">{asset.name}</span>
                        <span className="text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums">
                          {(asset.size / (1024 * 1024)).toFixed(1)} MB
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={`https://github.com/${repo}/actions`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors"
                >
                  Mở GitHub Actions (Build APK)
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={`https://github.com/${repo}/releases`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  Mở trang Releases (.apk)
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Đang kiểm tra trạng thái kho lưu trữ <code className="font-mono">{repo}</code>...
            </p>
          )}
        </div>

        {/* Download Archive / Patch Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tải gói mã nguồn hoặc đồng bộ qua GitHub Sync
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Toàn bộ cây mã nguồn Rust/Android (<code className="font-mono">Cargo.toml</code>, <code className="font-mono">apps/</code>, <code className="font-mono">crates/</code>) và workflow <code className="font-mono">.github/workflows/release.yml</code> đã được đồng bộ sẵn ở thư mục gốc để GitHub Actions tự động đóng gói file <code className="font-mono">.apk</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href="/api/download-archive"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileArchive className="w-4 h-4" />
              Tải viet-grid-telex-fixed.tar.gz
            </a>
            <a
              href="/api/download-patch"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Tải .patch
            </a>
          </div>

          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Terminal className="w-3.5 h-3.5 text-slate-500" />
                Lệnh đẩy thủ công lên {repo}
              </span>
              <button
                type="button"
                onClick={copyCommands}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Đã chép
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép lệnh
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 bg-slate-950 text-slate-100 rounded-lg font-mono text-[11px] leading-relaxed overflow-x-auto">
              {manualGitCommands}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
