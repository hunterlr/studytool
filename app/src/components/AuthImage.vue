<template>
  <view class="auth-img" @tap="onTap">
    <image v-if="src" class="pic" :src="src" mode="aspectFill" @error="failed = true" />
    <text v-else-if="failed" class="err">图片打不开</text>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'
import { loadImage } from '../utils/imageCache'

const props = defineProps({
  fileId: { type: String, default: '' },
})
const emit = defineEmits(['preview'])

const src = ref('')
const failed = ref(false)

watch(
  () => props.fileId,
  async (id) => {
    failed.value = false
    src.value = ''
    if (!id) return
    const path = await loadImage(id)
    src.value = path
    if (!path) failed.value = true
  },
  { immediate: true },
)

function onTap() {
  if (src.value && !failed.value) emit('preview', src.value)
}
</script>

<style lang="scss" scoped>
.auth-img {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #eef1f7;
  overflow: hidden;
}
.pic {
  display: block;
  width: 100%;
  height: 100%;
}
.err {
  font-size: 20rpx;
  color: var(--c-muted);
  text-align: center;
}
</style>