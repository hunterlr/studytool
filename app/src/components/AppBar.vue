<template>
  <view class="appbar" :style="{ paddingTop: statusBar }">
    <view class="bar">
      <view v-if="back" class="bk" @tap="onBack">‹</view>
      <text class="tt">{{ title }}</text>
      <view class="rt"><slot name="right"></slot></view>
    </view>
  </view>
</template>

<script setup>
const props = defineProps({
  title: { type: String, default: '' },
  back: { type: Boolean, default: true },
  // 页面自己处理返回（比如选范围第 2 步退回第 1 步）
  customBack: { type: Boolean, default: false },
})
const emit = defineEmits(['back'])

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`

function onBack() {
  if (props.customBack) {
    emit('back')
    return
  }
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.switchTab({ url: '/pages/index/index' })
}
</script>

<style lang="scss" scoped>
.appbar {
  background: #fff;
  border-bottom: 1rpx solid var(--c-line);
}
.bar {
  height: 88rpx;
  display: flex;
  align-items: center;
  padding: 0 28rpx;
  position: relative;
}
.bk {
  width: 60rpx;
  font-size: 40rpx;
  color: #7b879c;
  line-height: 1;
}
.tt {
  flex: 1;
  text-align: center;
  font-size: 34rpx;
  font-weight: 700;
}
.rt {
  position: absolute;
  right: 28rpx;
}
</style>
