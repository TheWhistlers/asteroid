<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { loadDoc } from '../hooks/useDocs';
import MarkdownDoc from '../components/MarkdownDoc.vue';

const props = defineProps({
  /** 为 true 时渲染 ./docs/error.md（/error 路由） */
  isError: {
    type: Boolean,
    default: false,
  },
});

const route = useRoute();
const router = useRouter();
// 目录式路由解析：/foo/bar -> 'foo/bar'
const docPath = computed(() => {
  const { pathMatch } = route.params;
  return Array.isArray(pathMatch) ? pathMatch.join('/') : pathMatch ?? '';
});

const FALLBACK_DOC = {
  routePath: 'error',
  title: '404',
  meta: {},
  stats: { count: 0, minutes: 1 },
  html: {
    light: '<h1>404</h1><p>Not found, and <code>./docs/error.md</code> is missing as well.</p>',
    dark: '<h1>404</h1><p>Not found, and <code>./docs/error.md</code> is missing as well.</p>',
  },
};

const doc = ref(null);
const loading = ref(true);
let requestId = 0;

watch(
  [docPath, () => props.isError],
  async ([path]) => {
    const id = ++requestId;
    loading.value = true;
    doc.value = null;

    const loaded = props.isError
      ? (await loadDoc('error')) ?? FALLBACK_DOC
      : await loadDoc(path);

    // 路由已切换，丢弃过期结果
    if (id !== requestId) return;

    if (!props.isError && !loaded) {
      router.replace({ name: 'error' });
      return;
    }

    doc.value = loaded;
    loading.value = false;
  },
  { immediate: true },
);
</script>

<template>
  <div class="page">
    <div v-if="loading" class="gh-card">
      <div class="gh-card-body">Loading document…</div>
    </div>

    <template v-else>
      <template v-if="isError">
        <div class="error-hero">
          <span class="error-code">404</span>
        </div>
        <MarkdownDoc :doc="doc" />
      </template>

      <MarkdownDoc v-else :doc="doc" />
    </template>
  </div>
</template>
