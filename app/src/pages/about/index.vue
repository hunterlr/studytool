<template>
  <view class="page about">
    <AppBar title="关于与隐私说明" />
    <view class="body">
      <view class="hero">
        <view class="logo"></view>
        <text class="name">家庭学习</text>
        <text class="ver">版本 0.1.0</text>
      </view>

      <view class="block">
        <text class="h">我们收集什么</text>
        <text class="p">
          只收集孩子的昵称、年级、学期，用来显示档案和挑内容范围。不收集手机号、真实姓名、学校、班级。
        </text>
      </view>

      <view class="block">
        <text class="h">相册与摄像头</text>
        <text class="p">录错题时可以拍照或从相册选图，只在你点对应按钮时调用；图片存在自己的服务器上，只有本家庭能看。</text>
      </view>

      <view class="block">
        <text class="h">家长口令</text>
        <text class="p">
          口令只存在这台手机上，用来防止孩子误进家长页；它不能当服务器密码用，真想绕开的孩子删掉小程序重进就能回到家长身份。真正的数据隔离按微信账号做。
        </text>
      </view>

      <view class="block">
        <text class="h">保存到相册</text>
        <text class="p">分享学习记录时把图片存到相册，同样只在你点「分享」后发生。</text>
        <view class="kv">
          <text>数据存放</text>
          <text>本机与自己的服务器</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import AppBar from '../../components/AppBar.vue'
</script>

<style lang="scss" scoped>
.about {
  padding-top: 0;
}
.body {
  padding-top: 12rpx;
}
.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40rpx 0 32rpx;
}
.logo {
  width: 116rpx;
  height: 116rpx;
  border-radius: 36rpx;
  background: linear-gradient(150deg, #3b6ef5, #7a5cf0);
  margin-bottom: 20rpx;
}
.name {
  font-size: 30rpx;
  font-weight: 700;
}
.ver {
  font-size: 23rpx;
  color: var(--c-sub);
  margin-top: 6rpx;
}
.block {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  padding: 30rpx;
  margin-bottom: 26rpx;
  box-shadow: 0 10rpx 30rpx rgba(31, 42, 68, 0.05);
}
.h {
  display: block;
  font-size: 28rpx;
  font-weight: 700;
  margin-bottom: 12rpx;
}
.p {
  display: block;
  font-size: 25rpx;
  color: var(--c-sub);
  line-height: 1.85;
}
.kv {
  display: flex;
  justify-content: space-between;
  font-size: 24rpx;
  color: var(--c-sub);
  padding-top: 16rpx;
  margin-top: 16rpx;
  border-top: 1rpx solid var(--c-line);
}
</style>
