import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { marked } from 'marked';
import { createHighlighter } from 'shiki';
import { useDocMeta } from './src/hooks/useDocMeta.js';

const LANG_ALIASES = Object.freeze({
  js: 'javascript', jsx: 'jsx', mjs: 'javascript', cjs: 'javascript', node: 'javascript',
  ts: 'typescript', tsx: 'tsx', py: 'python', yml: 'yaml', sh: 'bash', shell: 'bash',
  zsh: 'bash', htm: 'html', md: 'markdown', rs: 'rust', golang: 'go',
  docker: 'dockerfile', patch: 'diff', postgresql: 'sql', pgsql: 'sql', mysql: 'sql',
});
const PLAIN_LANGS = new Set(['text', 'plaintext', 'txt', 'plain', 'none', '']);

// 同一组亮/暗代码主题共用一个 highlighter，构建期按需加载语言
const highlighters = new Map();
function getHighlighter(themes) {
  const key = themes.join('|');
  if (!highlighters.has(key)) {
    highlighters.set(key, createHighlighter({ themes, langs: [] }));
  }
  return highlighters.get(key);
}

function normalizeLang(value) {
  const raw = String(value || '').trim().toLowerCase().split(/\s+/)[0];
  if (PLAIN_LANGS.has(raw)) return null;
  return LANG_ALIASES[raw] || raw;
}

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');
const escapeAttr = (value) => escapeHtml(value).replace(/"/g, '&quot;');

/** 根据 asteroid.config.json 复现 useAppConfig 的代码主题解析（构建期没有 import.meta.env） */
function resolveShikiThemes(rawConfig) {
  const display = rawConfig?.display && typeof rawConfig.display === 'object' ? rawConfig.display : {};
  if (Array.isArray(display.shikiTheme) && display.shikiTheme.length === 2) {
    return display.shikiTheme.map(String);
  }
  const raw = String(display.theme || '').toLowerCase();
  if (raw.includes('github')) return ['github-light', 'github-dark'];
  if (raw.includes('atom')) return ['one-light', 'one-dark-pro'];
  return ['vitesse-light', 'vitesse-dark'];
}

/** 收集渲染器产出的代码块 HTML，运行时按同样顺序回填，避免把 Shiki 搬进浏览器 */
function createHighlightRenderer(highlighter, theme, bucket) {
  const renderer = new marked.Renderer();
  renderer.code = ({ text, lang }) => {
    const name = normalizeLang(lang);
    let html;
    if (!name) {
      html = `<pre><code>${escapeHtml(text)}</code></pre>\n`;
    } else {
      try {
        html = `${highlighter.codeToHtml(text, { lang: name, theme })}\n`;
      } catch {
        // 没收录的语言退化为纯文本，构建不会失败
        html = `<pre><code class="language-${escapeAttr(name)}">${escapeHtml(text)}</code></pre>\n`;
      }
    }
    bucket.push(html);
    return html;
  };
  return renderer;
}

async function listMarkdownFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listMarkdownFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(full);
  }
  return files;
}

function extractTitle(body, routePath) {
  const match = body.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : routePath.split('/').pop() || '';
}

/**
 * 生成全部静态文档资源：
 *   docs/index.json            文档索引（元信息 + 文件路径）
 *   docs/**\/*.md              原始 Markdown，运行时 fetch
 *   docs/highlight/*.json      构建期 Shiki 高亮结果，按代码块顺序排列
 */
async function buildDocs(root) {
  const configPath = path.join(root, 'asteroid.config.json');
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  const themePair = resolveShikiThemes(config);

  const docsDir = path.join(root, 'docs');
  const profileFile = path.join(root, 'src', 'profile.md');
  const docFiles = await listMarkdownFiles(docsDir);
  const sources = await Promise.all([...docFiles, profileFile].map(async (file) => ({
    file,
    isProfile: file === profileFile,
    routePath: file === profileFile
      ? 'profile'
      : path.relative(docsDir, file).replace(/\\/g, '/').replace(/\.md$/, ''),
    raw: await readFile(file, 'utf8'),
  })));

  // 先把所有文档用到的语法一次性加载，渲染阶段保持同步
  const langs = new Set();
  for (const { raw } of sources) {
    for (const match of raw.matchAll(/```([\w+#.-]+)/g)) {
      const name = normalizeLang(match[1]);
      if (name) langs.add(name);
    }
  }
  const highlighter = await getHighlighter(themePair);
  if (langs.size) await highlighter.loadLanguage(...langs);

  const assets = new Map();
  const docs = {};
  let profile = null;

  for (const { routePath, raw, isProfile } of sources) {
    const { meta, body, stats } = useDocMeta(raw);
    const light = [];
    const dark = [];
    marked.parse(body, { renderer: createHighlightRenderer(highlighter, themePair[0], light) });
    marked.parse(body, { renderer: createHighlightRenderer(highlighter, themePair[1], dark) });

    const key = isProfile ? 'profile' : routePath;
    const entry = {
      title: extractTitle(body, routePath),
      meta,
      stats,
      file: `docs/${key}.md`,
      highlight: `docs/highlight/${key}.json`,
    };

    assets.set(entry.file, raw);
    assets.set(entry.highlight, JSON.stringify({ light, dark }));
    if (isProfile) profile = entry;
    else docs[routePath] = entry;
  }

  assets.set('docs/index.json', JSON.stringify({ docs, profile }));
  return { assets, manifest: { docs, profile } };
}

/** dev 下直接从源文档提供 /docs/*，修改 md 后自动整页刷新 */
function serveDevDocs(server, root) {
  const docsDir = path.join(root, 'docs');
  const profileFile = path.join(root, 'src', 'profile.md');
  const configPath = path.join(root, 'asteroid.config.json');

  server.watcher.add([docsDir, profileFile, configPath]);
  server.watcher.on('change', (file) => {
    if (file.startsWith(docsDir) || file === profileFile || file === configPath) {
      server.ws.send({ type: 'full-reload', path: '*' });
    }
  });

  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/docs/')) return next();

    try {
      const { assets } = await buildDocs(root);
      const name = `docs/${decodeURIComponent(url.pathname.slice('/docs/'.length))}`;
      const source = assets.get(name);
      if (source == null) {
        res.statusCode = 404;
        res.end(`Not found: ${name}`);
        return;
      }
      res.setHeader('Content-Type', name.endsWith('.json')
        ? 'application/json; charset=utf-8'
        : 'text/markdown; charset=utf-8');
      res.end(source);
    } catch (error) {
      server.config.logger.error(`[asteroid-docs] ${error.message}`);
      res.statusCode = 500;
      res.end(`[asteroid-docs] ${error.message}`);
    }
  });
}

export function prerenderDocs() {
  let root = process.cwd();

  return {
    name: 'asteroid-prerender-docs',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      serveDevDocs(server, root);
    },
    async generateBundle() {
      const { assets } = await buildDocs(root);
      for (const [fileName, source] of assets) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
