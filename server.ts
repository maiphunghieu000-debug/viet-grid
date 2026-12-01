import express from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const REPO_DIR = path.resolve(process.cwd(), 'gridcraft-android');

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
    summary: 'Cập nhật GitHub Actions tự động build APK (arm64-v8a & armeabi-v7a) ngay khi push lên nhánh main và tự tạo keystore ký APK nếu repo mới chưa cấu hình secret.',
  },
];

async function runGit(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: REPO_DIR,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/repo-status', async (_req, res) => {
    try {
      const exists = fs.existsSync(REPO_DIR);
      if (!exists) {
        res.status(404).json({ error: 'Thư mục gridcraft-android chưa tồn tại.' });
        return;
      }

      const [commitHash, commitSubject, branch, remoteUrl, diffStat] = await Promise.all([
        runGit(['rev-parse', '--short', 'HEAD']),
        runGit(['log', '-1', '--pretty=%s']),
        runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
        runGit(['remote', 'get-url', 'origin']),
        runGit(['show', '--stat', '--format=', 'HEAD']),
      ]);

      res.json({
        ready: true,
        sourceRepo: 'https://github.com/artcraft-android/gridcraft-android',
        targetRepo: 'maiphunghieu000-debug/viet-grid',
        remoteUrl: remoteUrl.trim(),
        branch: branch.trim(),
        commitHash: commitHash.trim(),
        commitSubject: commitSubject.trim(),
        diffStat: diffStat.trim(),
        hasEnvToken: Boolean(process.env.GITHUB_TOKEN),
        files: CHANGED_FILES,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đọc trạng thái Git.';
      res.status(500).json({ error: msg });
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
      const patch = await runGit(['format-patch', '-1', 'HEAD', '--stdout']);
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
          error: 'Vui lòng nhập GitHub Personal Access Token (quyền repo + workflow) để đẩy mã nguồn trực tiếp lên GitHub.',
        });
        return;
      }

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
        tagStatus = 'Đã đẩy tag v0.0.1-beta để kích hoạt GitHub Release.';
      }

      // Update clean public remote URL without token
      await runGit(['remote', 'set-url', 'origin', `https://github.com/${rawRepo}.git`]);

      const safeOutput = `${stdout}\n${stderr}`
        .replace(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '***')
        .trim();

      res.json({
        success: true,
        repo: rawRepo,
        branch,
        repoUrl: `https://github.com/${rawRepo}`,
        actionsUrl: `https://github.com/${rawRepo}/actions`,
        releasesUrl: `https://github.com/${rawRepo}/releases`,
        message: `Đã đẩy thành công mã nguồn GridCraft đã sửa lỗi Telex bàn phím rời lên https://github.com/${rawRepo} (nhánh ${branch}). ${tagStatus}`.trim(),
        output: safeOutput || `To https://github.com/${rawRepo}.git\n + HEAD -> ${branch} (forced update)`,
      });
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
