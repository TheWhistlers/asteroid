import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import './styles/index.scss';
import { pageTitle, applyDisplayTheme, theme } from './hooks/useAppConfig';

// 主题 CSS 已随模块图加载，直接标记配置指定的作用域
document.documentElement.dataset.theme = theme.name;
document.title = pageTitle;

// 先加载配置指定的主题，再挂载应用，避免首屏样式闪烁
(async () => {
  await applyDisplayTheme();
  const app = createApp(App);
  app.use(router);
  app.mount('#app');
})();
