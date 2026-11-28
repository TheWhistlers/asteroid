import { createRouter, createWebHashHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import ProfileView from '../views/ProfileView.vue';
import BlogView from '../views/BlogView.vue';
import { loadDocsIndex } from '../hooks/useDocs';

const routes = [
  {
    path: '/',
    name: 'home',
    component: HomeView,
  },
  {
    path: '/profile',
    name: 'profile',
    component: ProfileView,
  },
  {
    // 文档缺失时的专属错误页，渲染 ./docs/error.md
    path: '/error',
    name: 'error',
    component: BlogView,
    props: { isError: true },
  },
  {
    // 目录式路由：/foo/bar -> ./docs/foo/bar.md
    path: '/:pathMatch(.*)*',
    name: 'blog',
    component: BlogView,
  },
];

// 统一使用 hash 路由：GitHub Pages / Netlify 等纯静态托管不需要 404 回退配置，
// 部署在 /asteroid/ 这类子路径下也能直接访问 #/foo/bar 形式的文档路由。
export const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

// 先拉一次文档索引，页面里的目录树与文档加载才能同步读取 manifest
router.beforeEach(async () => {
  await loadDocsIndex();
});
