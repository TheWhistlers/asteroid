import rawConfig from '../../asteroid.config.json';
import { theme as activeTheme } from 'virtual:asteroid-theme';

export { resolveTheme } from './themeConfig.js';

// 默认标题
const DEFAULT_TITLE = 'Asteroid | 个人博客';

const display =
  rawConfig?.display && typeof rawConfig.display === 'object' && !Array.isArray(rawConfig.display)
    ? rawConfig.display
    : {};

// 提取字符值
const str = (value) => typeof value === 'string' ? value.trim() : '';

// 静态托管的站点可能部署在 /asteroid/ 这类子路径下，站内绝对路径要补上 Vite base
const BASE_URL = import.meta.env.BASE_URL || './';
const withBase = (value) => {
  const path = str(value);
  if (!path) return '';
  // 外链、协议相对、data URI、锚点都保持原样
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(path)) return path;
  if (!path.startsWith('/')) return path;
  const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
  return `${base}${path.slice(1)}`;
};

export const pageTitle = str(display.title) || DEFAULT_TITLE;

/**
 * Hero 配置归一化：关闭或格式非法时返回 null；其余交给组件做空值兜底。
 * 文字来源按 mode 区分：
 *   avatar → display.hero.name（此时 target 是图片地址，不适合当文字）
 *   name   → display.hero.target（此时 target 本身就是名字）
 * 取到的文字为空时回退站点标题，避免顶栏出现空白。
 */
export const hero = (() => {
  const h = display.hero;
  if (h === false || h == null) 
    return null;

  if (typeof h === 'string') {
    const target = h.trim();
    return { mode: 'name', target, name: '', label: target || pageTitle };
  }

  if (typeof h !== 'object' || Array.isArray(h) || h.enabled === false) 
    return null;

  const mode = str(h.mode).toLowerCase();
  // avatar 模式的 target 是图片地址，需要跟站点 base 拼接；name 模式的 target 是文字，保持原样
  const target = mode === 'avatar' ? withBase(h.target) : str(h.target);
  const name = str(h.name);
  const text = mode === 'avatar' ? name : target;
  return { mode, target, name, label: text || pageTitle };
})();

/** 当前主题由构建期插件静态注入，整个产物只包含这一个主题文件 */
export const theme = activeTheme;

/** 主题 CSS 已随模块图加载，这里只负责同步 data-theme 作用域标记 */
export async function applyDisplayTheme() {
  document.documentElement.dataset.theme = theme.name;
  return theme.name;
}

export function useAppConfig() {
  return { config: rawConfig, display, pageTitle, hero, theme };
}
