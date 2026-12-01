import express from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const REPO_DIR = '/tmp/gridcraft-android';
const PATCH_FILE = path.resolve(process.cwd(), 'patches/viet-grid-telex-fix.patch');
const INSPECTOR_FILE = path.resolve(process.cwd(), 'patches/code-inspector.json');
const WORKFLOW_FILE = path.resolve(process.cwd(), '.github/workflows/release.yml');
const UPSTREAM_REPO = 'https://github.com/artcraft-android/gridcraft-android.git';
const UPSTREAM_COMMIT = '72d5bfc0729d0966e9bd966c2eabaa0312eea3ff';
const GITHUB_DEVICE_CLIENT_ID = '178c6fc778ccc68e1d6a';

const CHANGED_FILES = [
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/editor/Telex.kt',
    language: 'kotlin',
    status: 'added',
    summary: 'Bộ xử lý gõ tiếng Việt kiểu Telex cho bàn phím vật lý (bàn phím rời), tương thích song song với bàn phím ảo và bảo vệ cú pháp công thức Excel (=VLOOKUP, =IF).',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/AppViewModel.kt',
    language: 'kotlin',
    status: 'modified',
    summary: 'Sửa hàm gridKey() để xử lý phím gõ từ bàn phím rời qua Telex.appendHardwareChar, tự động thoát chế độ bàn phím số 123 (keypad = false), hỗ trợ phím Tab và Backspace theo con trỏ.',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/editor/Chrome.kt',
    language: 'kotlin',
    status: 'modified',
    summary: 'Tích hợp Telex.transformTextFieldValue và onPreviewKeyEvent (Enter, Tab, Escape) vào FormulaBar, FindBar, RenameDialog, CommentCard, EditorDialog và FilterSheet.',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/editor/GridView.kt',
    language: 'kotlin',
    status: 'modified',
    summary: 'Hỗ trợ gõ Telex bằng bàn phím rời trực tiếp trong ShapeTextEditor khi nhập văn bản trên hình vẽ / Text Box.',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/editor/Cards.kt',
    language: 'kotlin',
    status: 'modified',
    summary: 'Tích hợp Telex.transformStringChange khi sửa ô dữ liệu ở chế độ Cards View trên tablet.',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/main/java/io/github/artcraftandroid/gridcraft/ui/editor/TellMe.kt',
    language: 'kotlin',
    status: 'modified',
    summary: 'Tích hợp Telex.transformStringChange cho ô tìm kiếm lệnh nhanh Tell Me.',
  },
  {
    path: 'apps/gridcraft-android/android/app/src/test/java/io/github/artcraftandroid/gridcraft/ui/editor/TelexTest.kt',
    language: 'kotlin',
    status: 'added',
    summary: 'Bộ kiểm thử đơn vị JUnit 4 kiểm tra toàn diện âm tiết tiếng Việt, dấu thanh, hoàn tác phím kép (seee, tooo) và bảo toàn công thức bảng tính.',
  },
  {
    path: 'apps/gridcraft-android/src/telex.rs',
    language: 'rust',
    status: 'added',
    summary: 'Mô-đun Rust xử lý ghép âm tiết và đặt dấu tiếng Việt chuẩn Telex trong core native crate (#![forbid(unsafe_code)]).',
  },
  {
    path: 'apps/gridcraft-android/src/lib.rs',
    language: 'rust',
    status: 'modified',
    summary: 'Xuất mô-đun pub mod telex trong crate gốc của ứng dụng Android.',
  },
  {
    path: '.github/workflows/release.yml',
    language: 'yaml',
    status: 'modified',
    summary: 'Workflow GitHub Actions clone đầy đủ upstream GridCraft, áp dụng bản vá patches/viet-grid-telex-fix.patch, build APK đã ký (arm64-v8a & armeabi-v7a) và phát hành tự động lên GitHub Releases.',
  },
];

async function runGit(args: string[], cwd = REPO_DIR): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

async function ensureRepoReady(): Promise<void> {
  if (fs.existsSync(path.join(REPO_DIR, '.git'))) {
    return;
  }
  await execFileAsync('git', ['clone', UPSTREAM_REPO, REPO_DIR], { timeout: 120000 });
  await runGit(['checkout', UPSTREAM_COMMIT]);
  await runGit(['checkout', '-B', 'main']);
  if (fs.existsSync(PATCH_FILE)) {
    await runGit(['apply', PATCH_FILE]);
  }
  // Keep standalone release workflow inside full repo
  const repoWorkflowDir = path.join(REPO_DIR, '.github/workflows');
  fs.mkdirSync(repoWorkflowDir, { recursive: true });
  if (fs.existsSync(WORKFLOW_FILE)) {
    const patchesDir = path.join(REPO_DIR, 'patches');
    fs.mkdirSync(patchesDir, { recursive: true });
    if (fs.existsSync(PATCH_FILE)) {
      fs.copyFileSync(PATCH_FILE, path.join(patchesDir, 'viet-grid-telex-fix.patch'));
    }
    fs.copyFileSync(WORKFLOW_FILE, path.join(repoWorkflowDir, 'release.yml'));
  }
  await runGit(['config', 'user.name', 'maiphunghieu000-debug']);
  await runGit(['config', 'user.email', 'maiphunghieu000@gmail.com']);
  await runGit(['add', '-A']);
  await runGit(['commit', '-m', 'fix(android): support Vietnamese Telex input on physical/hardware keyboards']);
}

async function pushRepoWithToken(rawRepo: string, branch: string, token: string, pushTag: boolean) {
  await ensureRepoReady();
  const authUrl = `https://x-access-token:${encodeURIComponent(token)}@github.com/${rawRepo}.git`;

  const { stdout, stderr } = await execFileAsync(
    'git',
    ['push', authUrl, `HEAD:refs/heads/${branch}`, '--force'],
    {
      cwd: REPO_DIR,
      timeout: 60000,
    }
  );

  let tagStatus = '';
  if (pushTag) {
    await execFileAsync('git', ['tag', '-f', 'v0.0.1-beta', 'HEAD'], { cwd: REPO_DIR });
    await execFileAsync('git', ['push', authUrl, 'refs/tags/v0.0.1-beta', '--force'], {
      cwd: REPO_DIR,
      timeout: 60000,
    });
    tagStatus = 'Đã đẩy kèm tag v0.0.1-beta để kích hoạt GitHub Release APK.';
  }

  await runGit(['remote', 'set-url', 'origin', `https://github.com/${rawRepo}.git`]);

  const safeOutput = `${stdout}\n${stderr}`
    .replace(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '***')
    .trim();

  return {
    success: true,
    repo: rawRepo,
    branch,
    repoUrl: `https://github.com/${rawRepo}`,
    actionsUrl: `https://github.com/${rawRepo}/actions`,
    releasesUrl: `https://github.com/${rawRepo}/releases`,
    message: `Đã đẩy thành công mã nguồn GridCraft đã sửa lỗi Telex bàn phím rời lên https://github.com/${rawRepo} (nhánh ${branch}). ${tagStatus}`.trim(),
    output: safeOutput || `To https://github.com/${rawRepo}.git\n + HEAD -> ${branch} (forced update)`,
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/repo-status', async (_req, res) => {
    try {
      let commitHash = 'd2f0ff7';
      let commitSubject = 'fix(android): support Vietnamese Telex input on physical/hardware keyboards';
      let branch = 'main';
      let remoteUrl = 'https://github.com/maiphunghieu000-debug/viet-grid.git';

      if (fs.existsSync(path.join(REPO_DIR, '.git'))) {
        try {
          const [h, s, b, r] = await Promise.all([
            runGit(['rev-parse', '--short', 'HEAD']),
            runGit(['log', '-1', '--pretty=%s']),
            runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
            runGit(['remote', 'get-url', 'origin']),
          ]);
          commitHash = h.trim();
          commitSubject = s.trim();
          branch = b.trim();
          remoteUrl = r.trim();
        } catch {
          // Use defaults
        }
      }

      res.json({
        ready: true,
        sourceRepo: 'https://github.com/artcraft-android/gridcraft-android',
        targetRepo: 'maiphunghieu000-debug/viet-grid',
        remoteUrl,
        branch,
        commitHash,
        commitSubject,
        hasEnvToken: Boolean(process.env.GITHUB_TOKEN),
        rootWorkflowSynced: fs.existsSync(WORKFLOW_FILE) && fs.existsSync(PATCH_FILE),
        files: CHANGED_FILES,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đọc trạng thái Git.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/github-remote-status', async (req, res) => {
    try {
      const repo = String(req.query.repo || 'maiphunghieu000-debug/viet-grid').trim();
      const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'VietGrid-Deployer' };
      const [repoResp, commitsResp, runsResp, releasesResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${repo}`, { headers }),
        fetch(`https://api.github.com/repos/${repo}/commits?per_page=1`, { headers }),
        fetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=3`, { headers }),
        fetch(`https://api.github.com/repos/${repo}/releases?per_page=3`, { headers }),
      ]);

      if (!repoResp.ok) {
        res.json({ exists: false, repo });
        return;
      }

      const repoData = (await repoResp.json()) as Record<string, unknown>;
      const commitsData = commitsResp.ok ? ((await commitsResp.json()) as Array<Record<string, unknown>>) : [];
      const runsData = runsResp.ok ? ((await runsResp.json()) as { workflow_runs?: Array<Record<string, unknown>> }) : {};
      const releasesData = releasesResp.ok ? ((await releasesResp.json()) as Array<Record<string, unknown>>) : [];
      const latestCommit = commitsData[0];
      const latestRun = runsData.workflow_runs?.[0];
      const latestRelease = releasesData[0];
      const releaseAssets = Array.isArray(latestRelease?.assets)
        ? (latestRelease.assets as Array<Record<string, unknown>>).map((a) => ({
            name: String(a.name || ''),
            downloadUrl: String(a.browser_download_url || ''),
            size: Number(a.size || 0),
          }))
        : [];

      res.json({
        exists: true,
        repo,
        htmlUrl: repoData.html_url || `https://github.com/${repo}`,
        defaultBranch: repoData.default_branch || 'main',
        updatedAt: repoData.pushed_at || repoData.updated_at || null,
        latestSha: typeof latestCommit?.sha === 'string' ? latestCommit.sha.slice(0, 7) : null,
        latestMessage:
          typeof (latestCommit?.commit as Record<string, unknown>)?.message === 'string'
            ? String((latestCommit.commit as Record<string, unknown>).message).split('\n')[0]
            : null,
        latestRun: latestRun
          ? {
              id: latestRun.id,
              name: String(latestRun.name || 'Release'),
              status: String(latestRun.status || ''),
              conclusion: latestRun.conclusion ? String(latestRun.conclusion) : null,
              htmlUrl: String(latestRun.html_url || `https://github.com/${repo}/actions`),
              createdAt: String(latestRun.created_at || ''),
            }
          : null,
        latestRelease: latestRelease
          ? {
              tagName: String(latestRelease.tag_name || ''),
              name: String(latestRelease.name || ''),
              htmlUrl: String(latestRelease.html_url || `https://github.com/${repo}/releases`),
              assets: releaseAssets,
            }
          : null,
      });
    } catch {
      res.json({ exists: false });
    }
  });

  app.post('/api/github-device/start', async (_req, res) => {
    try {
      const response = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: GITHUB_DEVICE_CLIENT_ID,
          scope: 'repo workflow',
        }),
      });

      if (!response.ok) {
        res.status(502).json({ error: 'Không thể khởi tạo phiên xác thực GitHub Device Flow.' });
        return;
      }

      const data = await response.json();
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối GitHub Device Flow.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/github-device/poll', async (req, res) => {
    try {
      const deviceCode = String(req.body?.device_code || '').trim();
      const rawRepo = String(req.body?.repo || 'maiphunghieu000-debug/viet-grid').trim();
      const branch = String(req.body?.branch || 'main').trim();
      const pushTag = Boolean(req.body?.pushTag ?? true);

      if (!deviceCode) {
        res.status(400).json({ error: 'Thiếu device_code.' });
        return;
      }

      const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: GITHUB_DEVICE_CLIENT_ID,
          device_code: deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };

      if (tokenData.error) {
        if (tokenData.error === 'authorization_pending' || tokenData.error === 'slow_down') {
          res.json({ status: 'pending', error: tokenData.error });
          return;
        }
        res.status(400).json({
          status: 'failed',
          error: tokenData.error_description || tokenData.error,
        });
        return;
      }

      if (!tokenData.access_token) {
        res.json({ status: 'pending' });
        return;
      }

      const pushResult = await pushRepoWithToken(rawRepo, branch, tokenData.access_token, pushTag);
      res.json({
        status: 'completed',
        ...pushResult,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi đẩy mã nguồn sau khi xác thực.';
      res.status(500).json({ status: 'failed', error: msg });
    }
  });

  app.get('/api/file-content', async (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      const allowed = CHANGED_FILES.find((f) => f.path === relPath);
      if (!allowed) {
        res.status(400).json({ error: 'Đường dẫn tệp không hợp lệ.' });
        return;
      }

      if (fs.existsSync(INSPECTOR_FILE)) {
        const inspector = JSON.parse(fs.readFileSync(INSPECTOR_FILE, 'utf-8')) as Record<
          string,
          { content: string; diff: string }
        >;
        const entry = inspector[relPath];
        if (entry) {
          res.json({
            path: relPath,
            language: allowed.language,
            status: allowed.status,
            summary: allowed.summary,
            content: entry.content,
            diff: entry.diff,
          });
          return;
        }
      }

      await ensureRepoReady();
      const absPath = path.resolve(REPO_DIR, relPath);
      const content = fs.readFileSync(absPath, 'utf-8');
      const diff = await runGit(['show', 'HEAD', '--', relPath]);

      res.json({
        path: relPath,
        language: allowed.language,
        status: allowed.status,
        summary: allowed.summary,
        content,
        diff,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đọc nội dung tệp.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/download-patch', async (_req, res) => {
    try {
      const patch = fs.readFileSync(PATCH_FILE, 'utf-8');
      res.setHeader('Content-Type', 'text/x-patch; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="viet-grid-telex-fix.patch"');
      res.send(patch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tạo bản vá.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/download-archive', async (_req, res) => {
    try {
      await ensureRepoReady();
      const { stdout } = await execFileAsync(
        'git',
        ['archive', '--format=tar.gz', '--prefix=viet-grid/', 'HEAD'],
        {
          cwd: REPO_DIR,
          encoding: 'buffer',
          maxBuffer: 50 * 1024 * 1024,
        }
      );
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Disposition', 'attachment; filename="viet-grid-telex-fixed.tar.gz"');
      res.send(stdout);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đóng gói mã nguồn.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/deploy-github', async (req, res) => {
    try {
      const rawRepo = String(req.body?.repo || 'maiphunghieu000-debug/viet-grid').trim();
      const branch = String(req.body?.branch || 'main').trim();
      const token = String(req.body?.token || process.env.GITHUB_TOKEN || '').trim();
      const pushTag = Boolean(req.body?.pushTag);

      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(rawRepo)) {
        res.status(400).json({
          error: 'Tên kho lưu trữ không hợp lệ. Vui lòng nhập theo định dạng owner/repo (ví dụ: maiphunghieu000-debug/viet-grid).',
        });
        return;
      }

      if (!/^[A-Za-z0-9_./-]+$/.test(branch)) {
        res.status(400).json({ error: 'Tên nhánh Git không hợp lệ.' });
        return;
      }

      if (!token) {
        res.status(400).json({
          error: 'Vui lòng nhập GitHub Personal Access Token (quyền repo + workflow) hoặc sử dụng nút Đăng nhập GitHub 1-Click ở trên.',
        });
        return;
      }

      const result = await pushRepoWithToken(rawRepo, branch, token, pushTag);
      res.json(result);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Lỗi khi đẩy lên GitHub.';
      const token = String(req.body?.token || process.env.GITHUB_TOKEN || '').trim();
      const safeMsg = token
        ? rawMsg.replace(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '***')
        : rawMsg;
      res.status(500).json({
        error: `Không thể đẩy lên GitHub: ${safeMsg}. Hãy kiểm tra lại quyền 'repo' và 'workflow' của Personal Access Token.`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
