<template>
  <view class="page recite-page">
    <AppBar :title="poem ? poem.title : '默写'" :back="false">
      <template #right>
        <text class="exit" @tap="quit">退出</text>
      </template>
    </AppBar>

    <view v-if="task" class="body">
      <text class="progress">{{ index + 1 }} / {{ tasks.length }}</text>
      <view class="pbar"><view class="pfill" :style="{ width: progress + '%' }"></view></view>
      <view class="given">{{ task.prompt }}</view>
      <input
        v-model="input"
        class="answer"
        placeholder="接下一句"
        :focus="true"
        confirm-type="done"
        @confirm="submit"
      />
      <text class="tip">标点不用写，写完点「确定」</text>
    </view>

    <view v-if="task" class="footbar">
      <view class="btn btn-teal" @tap="submit">确定</view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { useReviewStore } from '../../store/review'
import { compareLine, buildReciteTasks, goNextReview } from '../../utils/reviewFlow'

const store = useReviewStore()
const tasks = ref([])
const index = ref(0)
const input = ref('')
const results = ref([])
const from = ref('list')

const poem = computed(() => store.currentPoem)
const task = computed(() => tasks.value[index.value] || null)
const progress = computed(() =>
  tasks.value.length ? Math.round(((index.value + 1) / tasks.value.length) * 100) : 0,
)

onLoad((query) => {
  from.value = query.from || 'list'

  if (from.value === 'queue') {
    if (!store.currentPoem) store.takePoem()
    if (!store.currentPoem) {
      goNextReview()
      return
    }
  }
  if (!store.currentPoem) {
    uni.navigateBack()
    return
  }

  buildTasks()
})

function buildTasks() {
  tasks.value = buildReciteTasks(poem.value.lines || [], {
    from: from.value,
    redo: store.reciteTasks,
  })
}

function submit() {
  if (!task.value) return
  if (!input.value.trim()) {
    uni.showToast({ title: '先写一句', icon: 'none' })
    return
  }

  const cmp = compareLine(task.value.expected, input.value)
  results.value = [
    ...results.value,
    { ...task.value, input: input.value, correct: cmp.correct, wrongPositions: cmp.wrongPositions },
  ]

  index.value += 1
  input.value = ''

  if (index.value >= tasks.value.length) {
    store.reciteTasks = results.value
    store.reciteWrong = results.value.filter((r) => !r.correct)
    uni.redirectTo({ url: `/pages/review/result?from=${from.value}` })
  }
}

function quit() {
  uni.showModal({
    title: '退出这次默写？',
    content: '已经写过的句子不会保存',
    confirmText: '退出',
    cancelText: '继续',
    success: (res) => {
      if (res.confirm) uni.redirectTo({ url: '/pages/review/index' })
    },
  })
}
</script>

<style lang="scss" scoped>
.recite-page {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 18rpx;
}
.exit {
  font-size: 27rpx;
  color: var(--c-sub);
}
.progress {
  display: block;
  text-align: center;
  font-size: 23rpx;
  color: var(--c-sub);
  margin-bottom: 12rpx;
}
.pbar {
  height: 8rpx;
  border-radius: 6rpx;
  background: #e7ecf6;
  overflow: hidden;
  margin-bottom: 18rpx;
}
.pfill {
  height: 100%;
  border-radius: 6rpx;
  background: linear-gradient(90deg, #2b8fa8, #57bdd1);
}
.given {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 26rpx;
  font-size: 34rpx;
  line-height: 1.8;
  color: var(--c-sub);
}
.answer {
  margin-top: 16rpx;
  background: #fff;
  border: 1rpx solid #b7dbe4;
  border-radius: 20rpx;
  padding: 26rpx;
  min-height: 100rpx;
  font-size: 34rpx;
  line-height: 1.8;
}
.tip {
  display: block;
  text-align: center;
  font-size: 21rpx;
  color: var(--c-muted);
  margin-top: 16rpx;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.btn-teal {
  background: var(--c-teal, #2b8fa8);
  color: #fff;
}
</style>
