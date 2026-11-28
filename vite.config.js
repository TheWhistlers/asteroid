import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { prerenderDocs } from './vite.prerender-docs.js';
import { singleTheme } from './vite.single-theme.js';

// Markdown -> 带高亮 HTML 全部在构建期完成，运行时不再打包 Shiki / 流式高亮。
// base 用相对路径，产物放到服务器任意目录/子路径都不会因 /assets 绝对路径而白屏。
export const sharedConfig = {
  base: './',
  plugins: [vue(), singleTheme(), prerenderDocs()],
};

// https://vite.dev/config/
export default defineConfig(sharedConfig);
