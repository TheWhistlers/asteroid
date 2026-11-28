<script setup>
import { computed, useTemplateRef } from 'vue';
import { useTheme } from '../hooks/useTheme';
import { useCollapsibleHeadings } from '../hooks/useCollapsibleHeadings';
import { useMarkdownOutline } from '../hooks/useMarkdownOutline';
import DocInfoPanel from './DocInfoPanel.vue';

const props = defineProps({
  /** 构建期预渲染的文档对象：{ meta, stats, html: { light, dark } } */
  doc: {
    type: Object,
    default: null,
  },
});

// 是否为黑夜模式：决定使用哪一份构建期高亮的 HTML
const { isDark } = useTheme();

const html = computed(() => (isDark.value ? props.doc?.html?.dark : props.doc?.html?.light) || '');
const docMeta = computed(() => ({
  meta: props.doc?.meta || {},
  stats: props.doc?.stats || { count: 0, minutes: 1 },
}));

const body = useTemplateRef('bodyRef');
const sources = [() => props.doc?.html?.light, () => props.doc?.html?.dark];
const { collapseAll, expandAll } = useCollapsibleHeadings(() => body.value, sources);
const { outline, activeKey, jumpTo } = useMarkdownOutline(() => body.value, sources);
</script>

<template>
  <div class="md-layout">
    <aside v-if="outline.length" class="md-outline" aria-label="文档大纲">
      <div class="md-outline-title">Contents</div>
      <nav>
        <a
          v-for="item in outline"
          :key="item.key"
          :href="`#${encodeURIComponent(item.text)}`"
          :class="['md-outline-item', `lv-${item.level}`, { active: activeKey === item.key }]"
          :title="item.text"
          @click.prevent="jumpTo(item)"
        >{{ item.text }}</a>
      </nav>
    </aside>

    <main class="md-main">
      <div class="markdown-wrap">
        <div class="md-toolbar">
          <span class="md-toolbar-tip">Click titles to fold / unfold chapters</span>
          <button class="gh-btn" type="button" @click="collapseAll">Fold all</button>
          <button class="gh-btn" type="button" @click="expandAll">Unfold all</button>
        </div>
        <div ref="bodyRef" class="markdown-body" v-html="html" />
      </div>
    </main>

    <DocInfoPanel :meta="docMeta.meta" :stats="docMeta.stats" />
  </div>
</template>
