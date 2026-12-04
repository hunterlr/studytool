<template>
  <view class="empty">
    <view class="illus">
      <view class="b1"></view>
      <view class="b2"></view>
      <view class="dot1"></view>
      <view class="dot2"></view>
    </view>
    <text class="txt">{{ text }}</text>
    <view v-if="action" class="btn btn-primary act" @tap="$emit('action')">{{ action }}</view>
  </view>
</template>

<script setup>
defineProps({
  text: { type: String, default: '先把孩子加进来。' },
  action: { type: String, default: '开始' },
})
defineEmits(['action'])
</script>

<style lang="scss" scoped>
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80rpx 0 120rpx;
}
.illus {
  width: 264rpx;
  height: 208rpx;
  position: relative;
  margin-bottom: 48rpx;
}
.illus view {
  position: absolute;
  border-radius: 14rpx;
}
.b1 {
  left: 20rpx;
  bottom: 0;
  width: 92rpx;
  height: 132rpx;
  background: linear-gradient(160deg, #eaf0ff, #d5e2ff);
  border: 1rpx solid #c2d4fb;
}
.b2 {
  left: 124rpx;
  bottom: 24rpx;
  width: 104rpx;
  height: 156rpx;
  background: linear-gradient(160deg, #fff2e6, #ffe2c6);
  border: 1rpx solid #f8d3ad;
}
.dot1 {
  left: 60rpx;
  top: 4rpx;
  width: 32rpx;
  height: 32rpx;
  border-radius: 50%;
  background: #f08c3c;
  opacity: 0.9;
}
.dot2 {
  left: 140rpx;
  top: 44rpx;
  width: 20rpx;
  height: 20rpx;
  border-radius: 50%;
  background: #3b6ef5;
  opacity: 0.35;
}
.txt {
  font-size: 38rpx;
  font-weight: 700;
  letter-spacing: 1rpx;
}
.act {
  width: 380rpx;
  margin-top: 40rpx;
}
</style>
