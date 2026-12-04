<template>
  <view class="page mdetail">
    <AppBar title="错题">
      <template #right>
        <text v-if="canEdit" class="edit" @tap="goEdit">编辑</text>
        <text v-if="canEdit" class="edit del" @tap="confirmDelete = true">删除</text>
      </template>
    </AppBar>

    <view v-if="mistake" class="body">
      <view v-if="mistake.images.length" class="photos">
        <swiper class="pswiper" :current="photoIndex" circular @change="onPhotoChange">
          <swiper-item v-for="(id, index) in mistake.images" :key="id">
            <view class="photo">
              <AuthImage :file-id="id" @preview="preview" />
              <text class="idx">{{ index + 1 }} / {{ mistake.images.length }}</text>
            </view>
          </swiper-item>
        </swiper>
      </view>
      <view v-if="!mistake.images.length" class="noimg">这道题没有图片</view>

      <view v-if="mistake.stem" class="stem">{{ mistake.stem }}</view>

      <view class="tags">
        <text class="tag" :style="{ background: subjectColor + '1a', color: subjectColor }">
          {{ subjectLabel }}
        </text>
        <text class="tag plain">{{ mistake.reasonTag }}</text>
        <text v-if="mistake.status === 'mastered'" class="tag ok">已掌握</text>
        <text v-else-if="isDue" class="tag warn">可重做</text>
        <text v-else class="tag plain">{{ daysLater }} 天后</text>
      </view>

      <view class="metaline">
        <text>{{ createdLabel }} 录入</text>
        <text v-if="mistake.status === 'mastered'" class="ok">已掌握</text>
        <text v-else-if="isDue" class="warn">现在可以重做</text>
        <text v-else>{{ daysLater }} 天后可重做</text>
        <text>重做 {{ mistake.redoLog.length }} 次</text>
      </view>

      <view v-if="mistake.myAnswer" class="fold">
        <view class="fh" @tap="showMy = !showMy">
          <text>当时写的</text>
          <text class="ar">{{ showMy ? '▾' : '›' }}</text>
        </view>
        <view v-if="showMy" class="fb">{{ mistake.myAnswer }}</view>
      </view>

      <view class="acts">
        <view v-if="mistake.hint" class="btn btn-ghost small" @tap="showHint = !showHint">看提示</view>
        <view v-if="mistake.correctAnswer" class="btn btn-ghost small" @tap="showAnswer = !showAnswer">
          看正确写法
        </view>
      </view>

      <view v-if="showHint && mistake.hint" class="panel">{{ mistake.hint }}</view>
      <view v-if="showAnswer && mistake.correctAnswer" class="panel strong">{{ mistake.correctAnswer }}</view>

      <view v-if="mistake.redoLog.length" class="history">
        <text class="hlabel">重做记录</text>
        <view v-for="(log, index) in history" :key="index" class="hrow">
          <text>{{ log.day }}</text>
          <text :class="log.correct ? 'ok' : 'bad'">{{ log.correct ? '做对了' : '没做对' }}</text>
        </view>
      </view>
    </view>

    <view v-if="mistake" class="footbar">
      <template v-if="mistake.status === 'todo'">
        <view class="btn btn-outline-red" @tap="judge(false)">没做对</view>
        <view class="btn btn-green" @tap="judge(true)">我做对了</view>
      </template>
      <template v-else>
        <view class="btn btn-primary" @tap="retry">再练</view>
      </template>
    </view>

    <Dialog
      :visible="confirmDelete"
      title="删除这道错题？"
      text="删除后题目图片也会一起删掉，不能恢复"
      confirm-text="删除"
      danger
      @cancel="confirmDelete = false"
      @confirm="remove"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import AuthImage from '../../components/AuthImage.vue'
import Dialog from '../../components/Dialog.vue'
import { api } from '../../api/client'
import { SUBJECTS } from '../../config/subjects'
import { loadImage } from '../../utils/imageCache'
import { useSessionStore } from '../../store/session'

const session = useSessionStore()

const id = ref('')
const mistake = ref(null)
const showMy = ref(false)
const showHint = ref(false)
const showAnswer = ref(false)
const confirmDelete = ref(false)
const busy = ref(false)
const photoIndex = ref(0)

const canEdit = computed(() => session.isParent)
const isDue = computed(() => mistake.value?.dueAt && mistake.value.dueAt <= Date.now())
const daysLater = computed(() => {
  if (!mistake.value?.dueAt) return 0
  return Math.max(1, Math.ceil((mistake.value.dueAt - Date.now()) / 86400000))
})
const subjectLabel = computed(
  () => SUBJECTS.find((s) => s.code === mistake.value?.subject)?.name || '',
)
const subjectColor = computed(
  () => SUBJECTS.find((s) => s.code === mistake.value?.subject)?.color || '#5d6b85',
)
const createdLabel = computed(() => {
  if (!mistake.value?.createdAt) return ''
  const d = new Date(mistake.value.createdAt)
  return `${d.getMonth() + 1}-${d.getDate()}`
})
const history = computed(() =>
  [...(mistake.value?.redoLog || [])].reverse().map((log) => {
    const d = new Date(log.at)
    return { day: `${d.getMonth() + 1}-${d.getDate()}`, correct: log.correct }
  }),
)

onLoad((query) => {
  id.value = query.id || ''
})

// 编辑页返回时刷新，不然还显示改之前的内容
onShow(() => {
  if (id.value) load()
})

async function load() {
  try {
    const data = await api.getMistake(id.value)
    mistake.value = data.mistake
  } catch (err) {
    uni.showToast({ title: err.message || '错题没打开', icon: 'none' })
  }
}

async function preview() {
  const paths = []
  for (const fileId of mistake.value?.images || []) {
    const path = await loadImage(fileId)
    if (path) paths.push(path)
  }
  if (paths.length) uni.previewImage({ urls: paths, current: paths[photoIndex.value] })
}

function onPhotoChange(e) {
  photoIndex.value = e.detail.current
}

async function judge(correct) {
  if (busy.value) return
  busy.value = true
  try {
    const data = await api.redoMistake(id.value, correct)
    mistake.value = data.mistake
    showAnswer.value = false
    showHint.value = false
    if (data.mistake.status === 'mastered') uni.showToast({ title: '已掌握', icon: 'none' })
    else if (correct) uni.showToast({ title: '7 天后再练', icon: 'none' })
    else uni.showToast({ title: '3 天后再练', icon: 'none' })
  } catch (err) {
    uni.showToast({ title: err.message || '没记上，请再试一次', icon: 'none' })
  } finally {
    busy.value = false
  }
}

async function retry() {
  if (busy.value) return
  busy.value = true
  try {
    const data = await api.retryMistake(id.value)
    mistake.value = data.mistake
    uni.showToast({ title: '可以重做了', icon: 'none' })
  } catch (err) {
    uni.showToast({ title: err.message || '没改上，请再试一次', icon: 'none' })
  } finally {
    busy.value = false
  }
}

function goEdit() {
  uni.navigateTo({ url: `/pages/mistakes/edit?id=${id.value}` })
}

async function remove() {
  confirmDelete.value = false
  try {
    await api.deleteMistake(id.value)
    uni.showToast({ title: '已删除', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 400)
  } catch (err) {
    uni.showToast({ title: err.message || '删不掉，请再试一次', icon: 'none' })
  }
}
</script>

<style lang="scss" scoped>
.mdetail {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 20rpx;
  padding-bottom: 40rpx;
}
.edit {
  font-size: 27rpx;
  color: var(--c-blue);
  font-weight: 600;
}
.edit.del {
  color: var(--c-red);
  margin-left: 18rpx;
}
.photos {
  margin-bottom: 20rpx;
}
.pswiper {
  height: 420rpx;
  border-radius: 24rpx;
  overflow: hidden;
}
.photo {
  height: 100%;
  border-radius: 24rpx;
  overflow: hidden;
  position: relative;
  border: 1rpx solid var(--c-line);
  background: #eef1f7;
}
.idx {
  position: absolute;
  right: 16rpx;
  bottom: 16rpx;
  background: rgba(31, 42, 68, 0.55);
  color: #fff;
  font-size: 20rpx;
  border-radius: 999rpx;
  padding: 2rpx 14rpx;
}
.noimg {
  height: 140rpx;
  border-radius: 24rpx;
  border: 1rpx dashed var(--c-line);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--c-muted);
  font-size: 24rpx;
  margin-bottom: 20rpx;
}
.stem {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 22rpx;
  font-size: 29rpx;
  line-height: 1.7;
  margin-bottom: 16rpx;
}
.tags {
  display: flex;
  gap: 12rpx;
  flex-wrap: wrap;
  margin-bottom: 18rpx;
}
.tag {
  font-size: 21rpx;
  padding: 2rpx 14rpx;
  border-radius: 999rpx;
  font-weight: 600;
}
.tag.plain {
  background: #f0f3f9;
  color: var(--c-sub);
}
.tag.ok {
  background: #e6f7f1;
  color: var(--c-green);
}
.tag.warn {
  background: #fff2e6;
  color: #a75f10;
}
.metaline {
  display: flex;
  gap: 18rpx;
  flex-wrap: wrap;
  font-size: 21rpx;
  color: var(--c-muted);
  margin: -4rpx 0 18rpx 2rpx;
}
.metaline .ok {
  color: var(--c-green);
}
.metaline .warn {
  color: var(--c-orange);
}
.fold {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  margin-bottom: 18rpx;
  overflow: hidden;
}
.fh {
  display: flex;
  align-items: center;
  padding: 22rpx;
  font-size: 26rpx;
  color: var(--c-sub);
}
.fh .ar {
  margin-left: auto;
  color: #c2cadb;
}
.fb {
  padding: 0 22rpx 22rpx;
  font-size: 29rpx;
}
.acts {
  display: flex;
  gap: 18rpx;
}
.small {
  flex: 1;
  height: 80rpx;
  font-size: 27rpx;
  border-radius: 18rpx;
}
.panel {
  margin-top: 16rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 18rpx;
  padding: 20rpx;
  font-size: 27rpx;
  color: var(--c-sub);
  line-height: 1.7;
}
.panel.strong {
  color: var(--c-ink);
  font-weight: 700;
  font-size: 32rpx;
}
.history {
  margin-top: 30rpx;
}
.hlabel {
  display: block;
  font-size: 22rpx;
  color: var(--c-muted);
  margin-bottom: 8rpx;
}
.hrow {
  display: flex;
  justify-content: space-between;
  font-size: 23rpx;
  color: var(--c-sub);
  padding: 10rpx 0;
  border-bottom: 1rpx dashed var(--c-line);
}
.hrow .ok {
  color: var(--c-green);
}
.hrow .bad {
  color: var(--c-red);
}
.footbar {
  display: flex;
  gap: 18rpx;
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.footbar .btn {
  flex: 1;
  height: 92rpx;
}
.footbar .btn-green {
  flex: 1.35;
}
.btn-green {
  background: var(--c-green);
  color: #fff;
}
.btn-outline-red {
  background: #fff;
  color: var(--c-red);
  border: 1rpx solid #f3c4c6;
}
</style>
