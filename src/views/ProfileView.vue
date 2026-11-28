<script setup>
import { onMounted, ref } from 'vue';
import { loadDoc } from '../hooks/useDocs';
import MarkdownDoc from '../components/MarkdownDoc.vue';

const profile = ref(null);
const loading = ref(true);

onMounted(async () => {
  profile.value = await loadDoc('profile');
  loading.value = false;
});
</script>

<template>
  <div class="page">
    <div v-if="loading" class="gh-card">
      <div class="gh-card-body">Loading profile…</div>
    </div>
    <MarkdownDoc v-else-if="profile" :doc="profile" />
    <div v-else class="gh-card">
      <div class="gh-card-body"><code>./src/profile.md</code> is missing.</div>
    </div>
  </div>
</template>
