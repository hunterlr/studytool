<template>
  <view class="page result">
    <AppBar title="结果" :back="false" />

    <view v-if="result" class="body">
      <view class="score">
        <text class="num">{{ result.correct }}</text>
        <text class="unit">对</text>
        <text class="num wrong">{{ result.wrong }}</text>
        <text class="unit">错</text>
      </view>
      <text class="sub">提示通过 {{ result.hinted }} 个 · 共 {{ result.total }} 个词</text>
      <text v-if="result.wrong" class="sub ok">错词已经放进错词本，明天开始复习</text>

      <template v-if="result.wrongItems.length">
        <text class="list-title">这一轮错的</text>
        <view class="cell-group">
          <view v-for="item in result.wrongItems" :key="item.wordId" class="cell wrong-row">
            <text class="w">{{ item.text }}</text>
            <text class="my">{{ item.input || '（跳过）' }}</text>
            <text class="right">{{ item.text }}</text>
          </view>
        </view>
      </template>
      <view v-else class="allright">
        <text>全部写对了</text>
      </view>

      <view class="btns">
        <view v-if="result.wrongItems.length" class="btn btn-primary" @tap="retryWrong">
          错词复听（{{ result.wrongItems.length }} 个）
        </view>
        <view class="btn btn-ghost" @tap="again">再来一轮</view>
        <view class="btn btn-plain" @tap="done">完成</view>
      </view>
    </view>

    <view v-else class="body">
      <text class="empty">这次没有结果，回去重新选范围。</text>
      <view class="btn btn-primary" @tap="done">回听写</view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import AppBar from '../../components/AppBar.vue'
import { useDictationStore } from '../../store/dictation'

const store = useDictationStore()
const result = computed(() => store.result)

function retryWrong() {
  const ids = result.value.wrongItems.map((i) => i.wordId)
  if (!store.onlyWrong(ids)) {
    uni.showToast({ title: '没有可复听的词', icon: 'none' })
    return
  }
  uni.redirectTo({ url: '/pages/dictation/run' })
}

function again() {
  if (!store.reshuffle()) {
    uni.showToast({ title: '没有可再练的词', icon: 'none' })
    return
  }
  uni.redirectTo({ url: '/pages/dictation/run' })
}

function done() {
  store.reset()
  uni.switchTab({ url: '/pages/dictation/index' })
}
</script>

<style lang="scss" scoped>
.result {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 40rpx;
}
.score {
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}
.num {
  font-size: 96rpx;
  font-weight: 700;
  line-height: 1;
  color: var(--c-green);
}
.num.wrong {
  color: var(--c-red);
  margin-left: 28rpx;
}
.unit {
  font-size: 26rpx;
  color: var(--c-sub);
}
.sub {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 14rpx 0 34rpx;
}
.sub.ok {
  color: var(--c-green);
  margin: -22rpx 0 30rpx;
}
.list-title {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 0 0 12rpx 6rpx;
}
.wrong-row {
  gap: 12rpx;
}
.wrong-row .w {
  font-size: 27rpx;
  color: var(--c-sub);
  text-decoration: line-through;
}
.wrong-row .my {
  margin-left: auto;
  font-size: 26rpx;
  color: var(--c-muted);
  text-decoration: line-through;
}
.wrong-row .right {
  width: 200rpx;
  text-align: right;
  font-size: 28rpx;
  font-weight: 700;
}
.allright {
  padding: 60rpx 0;
  text-align: center;
  color: var(--c-green);
  font-size: 28rpx;
  font-weight: 600;
}
.btns {
  margin-top: 40rpx;
  display: flex;
  flex-direction: column;
  gap: 18rpx;
}
.btns .btn {
  height: 92rpx;
}
.empty {
  display: block;
  text-align: center;
  color: var(--c-sub);
  font-size: 27rpx;
  margin: 100rpx 0 40rpx;
}
</style>
