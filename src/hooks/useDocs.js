// 文档不再内嵌进 JS：构建期把原始 md 与高亮片段输出到 dist/docs，
// 运行时按需 fetch，再用 marked + 预生成高亮片段渲染。
import { renderDoc } from './useDocRenderer';

const BASE_URL = import.meta.env.BASE_URL || './';
const base = BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`;
const assetUrl = (name) => `${base}${String(name).replace(/^\.?\//, '')}`;

let manifest = { docs: {}, profile: null };
let indexPromise = null;
const docCache = new Map();

/** 加载一次文档索引；失败时退化为空索引，页面仍可显示错误页 */
export function loadDocsIndex() {
  if (!indexPromise) {
    indexPromise = fetch(assetUrl('docs/index.json'))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        manifest = { docs: data.docs || {}, profile: data.profile || null };
        return manifest;
      })
      .catch((error) => {
        console.error('[asteroid] 文档索引加载失败：', error.message);
        indexPromise = null;
        return manifest;
      });
  }
  return indexPromise;
}

export function getManifest() {
  return manifest;
}

/** 提取标题：优先用构建期算好的，其次用元信息，最后用路径末段 */
function readTitle(entry) {
  return entry?.title || entry?.meta?.title || entry?.file?.split('/').pop().replace(/\.md$/, '') || '';
}

function readDocInfo(entry) {
  const meta = entry?.meta || {};
  return {
    title: readTitle(entry),
    date: meta.date,
    author: meta.author,
    summary: meta.summary,
    keywords: meta.keywords,
  };
}

/** 目录优先、同级按名称排序 */
function sortNodes(nodes) {
  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const node of nodes) {
    if (node.type === 'dir') {
      sortNodes(node.children);
      node.count = node.children.reduce((sum, child) => sum + (child.count ?? 1), 0);
    }
  }
  return nodes;
}

/** 按路由路径加载文档；不存在返回 null */
export async function loadDoc(routePath) {
  await loadDocsIndex();
  const entry = routePath === 'profile' ? manifest.profile : manifest.docs[routePath];
  if (!entry) return null;

  // dev 下不缓存，配合构建插件的 full-reload 保证改 md 立即生效
  if (!import.meta.env.DEV && docCache.has(routePath)) return docCache.get(routePath);

  const bust = import.meta.env.DEV ? `?t=${Date.now()}` : '';
  const task = Promise.all([
    fetch(assetUrl(entry.file) + bust).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${entry.file}`);
      return response.text();
    }),
    fetch(assetUrl(entry.highlight) + bust)
      .then((response) => (response.ok ? response.json() : { light: [], dark: [] }))
      .catch(() => ({ light: [], dark: [] })),
  ]).then(([raw, highlights]) => {
    const { body, html } = renderDoc(raw, highlights);
    return {
      routePath,
      body,
      title: readTitle(entry),
      meta: entry.meta || {},
      stats: entry.stats || { count: 0, minutes: 1 },
      html,
    };
  });

  if (!import.meta.env.DEV) docCache.set(routePath, task);
  return task;
}

export function useDocs() {
  /** 同步读取索引中的元信息（需先 await loadDocsIndex，路由守卫已处理） */
  const getDoc = (routePath) => manifest.docs[routePath] ?? null;

  /** 作者主页文档（src/profile.md） */
  const getProfile = () => manifest.profile;

  /** 总览页用的文章列表（不含 error 页） */
  const listDocs = () =>
    Object.keys(manifest.docs)
      .filter((p) => p !== 'error')
      .sort((a, b) => a.localeCompare(b))
      .map((p) => ({ path: `/${p}`, ...readDocInfo(manifest.docs[p]) }));

  /**
   * 总览页用的目录树：按文件夹层级嵌套，支持任意深度
   * 返回 { root, dirs, total }，dirs 为全部目录的 key（用于全部折叠 / 展开）
   */
  const listDocTree = () => {
    const root = { type: 'dir', name: 'docs', key: '', path: '', children: [], count: 0 };
    const dirs = [];
    let total = 0;

    for (const routePath of Object.keys(manifest.docs)) {
      if (routePath === 'error') continue;
      total += 1;
      const segments = routePath.split('/');
      let parent = root;

      for (let i = 0; i < segments.length - 1; i++) {
        const dirPath = segments.slice(0, i + 1).join('/');
        let dir = parent.children.find((n) => n.type === 'dir' && n.key === dirPath);
        if (!dir) {
          dir = { type: 'dir', name: segments[i], key: dirPath, path: dirPath, children: [] };
          dirs.push(dirPath);
          parent.children.push(dir);
        }
        parent = dir;
      }

      parent.children.push({
        type: 'doc',
        key: routePath,
        name: segments[segments.length - 1],
        path: routePath,
        route: `/${routePath}`,
        ...readDocInfo(manifest.docs[routePath]),
      });
    }

    sortNodes(root.children);
    root.count = total;
    return { root, dirs, total };
  };

  return { getDoc, getProfile, listDocs, listDocTree };
}
