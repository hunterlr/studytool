<template>
  <view class="page medit">
    <AppBar :title="isEdit ? '编辑错题' : '录入错题'" />
    <view v-if="loadError" class="guardbox">
      <text>这道错题没加载出来，先别保存</text>
      <view class="btn btn-plain retry" @tap="reload">重新加载</view>
    </view>
    <view v-else class="body">
      <view class="imgs">
        <view v-for="(id, index) in images" :key="id" class="img">
          <AuthImage :file-id="id" @preview="preview" />
          <view class="del" @tap.stop="removeImage(index)">×</view>
        </view>
        <view v-if="images.length < 3" class="add" @tap="chooseImages">
          <text class="plus">+</text>
          <text class="addtxt">拍照 / 相册</text>
        </view>
      </view>
      <text class="imghint">最多 3 张，尽量拍清楚题目和当时的作答</text>

      <text class="glabel">学科</text>
      <scroll-view scroll-x class="subjectbar">
        <view class="chips">
          <view
            v-for="s in subjects"
            :key="s.code"
            :class="{ on: subject === s.code }"
            @tap="subject = s.code"
          >{{ s.name }}</view>
        </view>
      </scroll-view>

      <view class="field area" :class="{ ph: !stem }">
        <textarea v-model="stem" placeholder="题目文字，可留空" :maxlength="2000" auto-height />
      </view>

      <view class="row2">
        <view class="field" :class="{ ph: !myAnswer }">
          <input v-model="myAnswer" placeholder="我的写法" :maxlength="500" />
        </view>
        <view class="field" :class="{ ph: !correctAnswer }">
          <input v-model="correctAnswer" placeholder="正确写法" :maxlength="500" />
        </view>
      </view>

      <text class="glabel">错因（必选）</text>
      <view class="chips wrap">
        <view
          v-for="tag in tags"
          :key="tag.id"
          :class="{ on: reasonTag === tag.name }"
          @tap="reasonTag = tag.name"
        >{{ tag.name }}</view>
      </view>

      <view class="field" :class="{ ph: !hint }">
        <input v-model="hint" placeholder="给孩子的提示，可留空" :maxlength="200" />
      </view>
    </view>

    <view v-if="!loadError" class="footbar">
      <view class="btn btn-primary" @tap="save">{{ saving ? '正在保存…' : '保存' }}</view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import AuthImage from '../../components/AuthImage.vue'
import { api, uploadImage } from '../../api/client'
import { SUBJECTS } from '../../config/subjects'
import { loadImage } from '../../utils/imageCache'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const subjects = SUBJECTS

const mistakeId = ref('')
const childId = ref('')
const subject = ref('zh')
const images = ref([])
const stem = ref('')
const myAnswer = ref('')
const correctAnswer = ref('')
const reasonTag = ref('')
const hint = ref('')
const tags = ref([])
const saving = ref(false)
const loadError = ref(false)

const isEdit = computed(() => Boolean(mistakeId.value))

onLoad(async (query) => {
  mistakeId.value = query.id || ''
  await reload()
  childId.value = query.childId || family.currentChild?.id || ''
})

async function reload() {
  loadError.value = false
  try {
    await family.load()
  } catch (err) {
    if (mistakeId.value) loadError.value = true
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
    return
  }

  if (!childId.value) childId.value = family.currentChild?.id || ''
  await loadTags()

  if (!mistakeId.value) return

  try {
    const { mistake } = await api.getMistake(mistakeId.value)
    subject.value = mistake.subject
    images.value = mistake.images
    stem.value = mistake.stem
    myAnswer.value = mistake.myAnswer
    correctAnswer.value = mistake.correctAnswer
    reasonTag.value = mistake.reasonTag
    hint.value = mistake.hint
    childId.value = mistake.childId
  } catch (err) {
    // 加载失败必须挡住保存，否则空表单会把原题覆盖掉
    loadError.value = true
    uni.showToast({ title: err.message || '错题没打开', icon: 'none' })
  }
}

async function loadTags() {
  try {
    const data = await api.getReasonTags()
    tags.value = data.items
    if (!reasonTag.value && tags.value.length) reasonTag.value = tags.value[0].name
  } catch (err) {
    uni.showToast({ title: err.message || '错因标签没拉到', icon: 'none' })
  }
}

function compress(path) {
  return new Promise((resolve) => {
    uni.compressImage({
      src: path,
      quality: 70,
      success: (res) => resolve(res.tempFilePath || path),
      fail: () => resolve(path),
    })
  })
}

async function chooseImages() {
  const remain = 3 - images.value.length
  if (remain <= 0) {
    uni.showToast({ title: '最多 3 张图', icon: 'none' })
    return
  }

  let picked
  try {
    picked = await new Promise((resolve, reject) => {
      uni.chooseImage({
        count: remain,
        sizeType: ['compressed'],
        sourceType: ['camera', 'album'],
        success: resolve,
        fail: reject,
      })
    })
  } catch (err) {
    return
  }

  uni.showLoading({ title: '正在上传' })
  try {
    for (const path of picked.tempFilePaths) {
      const compressed = await compress(path)
      const data = await uploadImage(compressed)
      images.value = [...images.value, data.id]
    }
  } catch (err) {
    uni.showToast({ title: err.message || '图片没传上', icon: 'none' })
  } finally {
    uni.hideLoading()
  }
}

function removeImage(index) {
  images.value = images.value.filter((_, i) => i !== index)
}

async function preview() {
  const paths = []
  for (const id of images.value) {
    const path = await loadImage(id)
    if (path) paths.push(path)
  }
  if (paths.length) uni.previewImage({ urls: paths })
}

async function save() {
  if (saving.value) return
  if (loadError.value || (isEdit.value && !mistakeId.value)) {
    uni.showToast({ title: '错题没加载出来，先重新加载', icon: 'none' })
    return
  }
  if (!subject.value) {
    uni.showToast({ title: '选一个学科', icon: 'none' })
    return
  }
  if (!reasonTag.value) {
    uni.showToast({ title: '选一个错因', icon: 'none' })
    return
  }

  saving.value = true
  try {
    await api.saveMistake({
      id: mistakeId.value || null,
      childId: childId.value,
      subject: subject.value,
      images: images.value,
      stem: stem.value.trim() || null,
      myAnswer: myAnswer.value.trim() || null,
      correctAnswer: correctAnswer.value.trim() || null,
      reasonTag: reasonTag.value,
      hint: hint.value.trim() || null,
    })
    uni.showToast({ title: '已保存', icon: 'none' })
    setTimeout(() => uni.navigateBack(), 400)
  } catch (err) {
    uni.showToast({ title: err.message || '保存失败，请再试一次', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.medit {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 24rpx;
  padding-bottom: 40rpx;
}
.imgs {
  display: flex;
  gap: 18rpx;
  margin-bottom: 12rpx;
}
.imghint {
  display: block;
  font-size: 22rpx;
  color: var(--c-muted);
  margin: 0 0 22rpx 4rpx;
}
.img {
  width: 164rpx;
  height: 164rpx;
  border-radius: 22rpx;
  overflow: hidden;
  position: relative;
  border: 1rpx solid var(--c-line);
}
.del {
  position: absolute;
  right: 6rpx;
  top: 6rpx;
  width: 34rpx;
  height: 34rpx;
  border-radius: 50%;
  background: rgba(31, 42, 68, 0.72);
  color: #fff;
  font-size: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.add {
  width: 164rpx;
  height: 164rpx;
  border: 1rpx dashed #c6d0e3;
  border-radius: 22rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--c-muted);
  background: #fbfcff;
}
.plus {
  font-size: 40rpx;
  line-height: 1;
  margin-bottom: 6rpx;
}
.addtxt {
  font-size: 20rpx;
}
.subjectbar {
  white-space: nowrap;
  margin-bottom: 12rpx;
}
.chips {
  display: flex;
  gap: 14rpx;
}
.chips.wrap {
  flex-wrap: wrap;
  margin-bottom: 18rpx;
}
.chips view {
  flex: none;
  padding: 8rpx 24rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  background: #fff;
  font-size: 24rpx;
  color: var(--c-sub);
}
.chips view.on {
  border-color: var(--c-purple);
  background: var(--c-purple);
  color: #fff;
  font-weight: 600;
}
.field {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 20rpx 24rpx;
  margin-bottom: 18rpx;
  font-size: 28rpx;
}
.field.ph {
  color: var(--c-muted);
}
.field.area {
  min-height: 140rpx;
}
.field textarea {
  width: 100%;
  min-height: 100rpx;
  font-size: 28rpx;
  line-height: 1.6;
}
.field input {
  font-size: 28rpx;
}
.row2 {
  display: flex;
  gap: 18rpx;
}
.row2 .field {
  flex: 1;
}
.glabel {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 0 0 12rpx 6rpx;
}
.footbar {
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.guardbox {
  margin: 28rpx 0;
  padding: 48rpx 28rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
  font-size: 26rpx;
  color: var(--c-sub);
}
.guardbox .retry {
  width: 240rpx;
  height: 72rpx;
}
</style>
