<template>
  <view class="page poems-page">
    <AppBar title="古诗文默写" />
    <view class="body">
      <text class="label">{{ termLabel }}</text>

      <view v-if="!poems.length" class="empty">
        <text>这部分古诗文还没录入</text>
      </view>

      <view v-for="poem in poems" :key="poem.id" class="poem" @tap="start(poem)">
        <view>
          <text class="tt">{{ poem.title }}</text>
          <text class="dd">{{ poem.author || '' }} · {{ (poem.lines || []).length }} 句</text>
        </view>
        <text class="v">开始 ›</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'
import { useReviewStore } from '../../store/review'

const family = useFamilyStore()
const store = useReviewStore()
const poems = ref([])

const child = computed(() => family.currentChild)
const termLabel = computed(() =>
  child.value ? `${gradeLabel(child.value.grade)} · ${child.value.term}` : '',
)

onShow(async () => {
  await family.load()
  if (!child.value) return
  try {
    const data = await api.getPoems(child.value.grade, child.value.term)
    poems.value = data.items
  } catch (err) {
    uni.showToast({ title: err.message || '篇目没拉到', icon: 'none' })
  }
})

function start(poem) {
  const current = child.value
  if (!current) return
  store.reset()
  store.mode = 'poem'
  store.childId = current.id
  store.currentPoem = poem
  uni.navigateTo({ url: '/pages/review/recite?from=list' })
}
</script>

<style lang="scss" scoped>
.poems-page {
  padding-top: 0;
}
.body {
  padding-top: 20rpx;
}
.label {
  display: block;
  font-size: 22rpx;
  color: var(--c-sub);
  margin: 0 0 14rpx 6rpx;
}
.poem {
  display: flex;
  align-items: center;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 22rpx;
  margin-bottom: 16rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.poem .tt {
  display: block;
  font-size: 28rpx;
  font-weight: 700;
}
.poem .dd {
  font-size: 21rpx;
  color: var(--c-sub);
}
.poem .v {
  margin-left: auto;
  font-size: 23rpx;
  color: var(--c-teal, #2b8fa8);
  font-weight: 600;
}
.empty {
  padding: 120rpx 0;
  text-align: center;
  color: var(--c-sub);
  font-size: 27rpx;
}
</style>
