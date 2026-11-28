import { marked } from 'marked';

// 与构建期 useDocMeta 一致：先遮蔽代码块，再剥离顶部 front matter 或文末 YAML 脚注
const FRONT_MATTER_RE = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const FOOT_META_RE = /\r?\n---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*\s*$/;

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

function stripMeta(raw) {
  const masked = raw.replace(/```[\s\S]*?```/g, (block) => ' '.repeat(block.length));
  const front = masked.match(FRONT_MATTER_RE);
  if (front) return raw.slice(front[0].length);
  const foot = masked.match(FOOT_META_RE);
  if (foot) return raw.slice(0, foot.index);
  return raw;
}

/** 用构建期生成的高亮 HTML 替换代码块；顺序与生成端由 marked 保证一致 */
function createRenderer(highlights = []) {
  const renderer = new marked.Renderer();
  let index = 0;
  renderer.code = ({ text, lang }) => {
    const cached = highlights[index++];
    if (cached) return cached;
    const language = lang ? ` class="language-${escapeHtml(String(lang).split(/\s+/)[0])}"` : '';
    return `<pre><code${language}>${escapeHtml(text)}</code></pre>\n`;
  };
  return renderer;
}

/**
 * 在浏览器里把 fetch 到的原始 Markdown 渲染成亮/暗两份 HTML。
 * Shiki 只在构建期运行，这里只负责按代码块顺序回填预生成的高亮片段。
 */
export function renderDoc(raw, highlights = {}) {
  const body = stripMeta(raw);
  return {
    body,
    html: {
      light: marked.parse(body, { renderer: createRenderer(highlights.light) }),
      dark: marked.parse(body, { renderer: createRenderer(highlights.dark) }),
    },
  };
}
