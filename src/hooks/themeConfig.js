// 主题解析的单一来源：构建期插件与运行时代码共用。
// 构建产物只包含 display.theme 指定的这一个 SCSS 主题文件。

export const DEFAULT_THEME = 'github';

export const BUILTIN_THEMES = {
  github: 'src/styles/themes/github.scss',
  vue: 'src/styles/themes/vue.scss',
  atom: 'src/styles/themes/atom.scss',
};

const str = (value) => typeof value === 'string' ? value.trim() : '';

/**
 * 把配置值解析成 { name, path }：
 *   - 'github' / 'Vue Themes' / 'atom' 等别名 → 内置主题
 *   - 任意 scss 路径（可省略 src/ 前缀与 .scss 后缀）→ 自定义主题
 *   - 空值 → 默认 Github Themes
 */
export function resolveTheme(value) {
  const raw = str(value);
  const alias = raw.toLowerCase().replace(/[\s_-]+/g, ' ').replace(/\bthemes?\b/g, '').trim();

  if (BUILTIN_THEMES[alias]) {
    return { name: alias, path: `/${BUILTIN_THEMES[alias]}` };
  }

  if (!raw) {
    return { name: DEFAULT_THEME, path: `/${BUILTIN_THEMES[DEFAULT_THEME]}` };
  }

  let path = raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\//, '');
  if (!path.startsWith('src/')) path = `src/${path}`;
  if (!path.endsWith('.scss')) path += '.scss';
  const name = path.split('/').pop().replace(/\.scss$/, '').toLowerCase() || DEFAULT_THEME;
  return { name, path: `/${path}` };
}
