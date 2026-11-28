import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveTheme } from './src/hooks/themeConfig.js';

const VIRTUAL_ID = 'virtual:asteroid-theme';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/**
 * 只把 asteroid.config.json 指定的那一个主题 SCSS 交给 Vite 处理。
 * 其他内置主题与自定义主题文件不会进入模块图，自然也不会出现在 dist 里。
 */
export function singleTheme() {
  let root = process.cwd();

  return {
    name: 'asteroid-single-theme',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
    },
    async configResolved(config) {
      root = config.root;
    },
    async load(id) {
      if (id !== RESOLVED_ID) return;

      const configPath = path.join(root, 'asteroid.config.json');
      const config = JSON.parse(await readFile(configPath, 'utf8'));
      const display = config?.display && typeof config.display === 'object' && !Array.isArray(config.display)
        ? config.display
        : {};
      const target = resolveTheme(display.theme);
      const themeFile = path.join(root, target.path.slice(1));

      try {
        await access(themeFile);
      } catch {
        throw new Error(`[asteroid] 主题文件不存在：${themeFile}`);
      }

      this.addWatchFile(configPath);
      this.addWatchFile(themeFile);

      return `import ${JSON.stringify(target.path)};\nexport const theme = ${JSON.stringify(target)};`;
    },
  };
}
