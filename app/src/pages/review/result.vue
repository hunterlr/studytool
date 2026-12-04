<template>
  <view class="page result-page">
    <AppBar title="默写结果" :back="false" />
    <view class="body">
      <view class="wrongcount"><text class="n">{{ wrong.length }}</text><text class="u">处错误</text></view>
      <text class="sub">{{ poem ? poem.title : '' }} · 共 {{ results.length }} 句</text>

      <view v-if="!wrong.length" class="allright">
        <text>全部写对了</text>
      </view>

      <view v-for="(item, i) in wrong" :key="i" class="wrongline">
        <text class="k">第 {{ i + 1 }} 处</text>
        <text class="line">你写：{{ item.input || '（空）' }}</text>
        <view class="line">
          <text>正确：</text>
          <text
            v-for="(ch, pos) in chars(item.expected)"
            :key="pos"
            :class="{ bad: item.wrongPositions.includes(pos) }"
          >{{ ch }}</text>
        </view>
      </view>

      <view class="btns">
        <view v-if="wrong.length" class="btn btn-teal" @tap="redoWrong">只重做错句（{{ wrong.length }} 句）</view>
        <view class="btn btn-ghost" @tap="again">再来一遍</view>
        <view class="btn btn-plain" @tap="done">完成</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { useReviewStore } from '../../store/review'
import { goNextReview } from '../../utils/reviewFlow'

const store = useReviewStore()
const from = ref('list')

const results = computed(() => store.reciteTasks)
const wrong = computed(() => store.reciteTasks.filter((r) => !r.correct))
const poem = computed(() => store.currentPoem)

onLoad((query) => {
  from.value = query.from || 'list'
})

function chars(text) {
  return [...String(text || '')]
}

function redoWrong() {
  store.reciteTasks = wrong.value.map((w) => ({ prompt: w.prompt, expected: w.expected }))
  uni.redirectTo({ url: '/pages/review/recite?from=redo' })
}

function again() {
  store.reciteTasks = []
  uni.redirectTo({ url: '/pages/review/recite?from=again' })
}

async function done() {
  if (poem.value?.id) {
    try {
      await api.gradeReview({
        childId: store.childId,
        type: 'poem',
        refId: poem.value.id,
        grade: wrong.value.length ? 'again' : 'good',
      })
    } catch (err) {
      uni.showToast({ title: err.message || '没记上，请再试一次', icon: 'none' })
      return
    }
  }

  if (from.value === 'queue') {
    store.currentPoem = null
    store.reciteTasks = []
    goNextReview()
    return
  }

  await store.finishRound()
  uni.redirectTo({ url: '/pages/review/index' })
}
</script>

<style lang="scss" scoped>
.result-page {
  padding-top: 0;
}
.body {
  padding-top: 24rpx;
}
.wrongcount {
  display: flex;
  align-items: baseline;
  gap: 10rpx;
}
.wrongcount .n {
  font-size: 80rpx;
  font-weight: 700;
  color: var(--c-red);
  line-height: 1;
}
.wrongcount .u {
  font-size: 24rpx;
  color: var(--c-sub);
}
.sub {
  display: block;
  font-size: 22rpx;
  color: var(--c-sub);
  margin: 10rpx 0 20rpx;
}
.allright {
  padding: 70rpx 0;
  text-align: center;
  color: var(--c-green);
  font-size: 28rpx;
  font-weight: 600;
}
.wrongline {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 18rpx 22rpx;
  margin-bottom: 14rpx;
  font-size: 26rpx;
  line-height: 1.9;
}
.wrongline .k {
  display: block;
  font-size: 20rpx;
  color: var(--c-muted);
}
.wrongline .line {
  display: block;
  color: var(--c-sub);
}
.wrongline .bad {
  color: var(--c-red);
  text-decoration: underline;
  font-weight: 700;
}
.btns {
  margin-top: 26rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.btn-teal {
  background: var(--c-teal, #2b8fa8);
  color: #fff;
}
</style>
