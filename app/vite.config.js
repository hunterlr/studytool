import { defineConfig } from 'vite'
import uniModule from '@dcloudio/vite-plugin-uni'

// 这个包是 CJS，ESM 下要再取一层 default
const uni = typeof uniModule === 'function' ? uniModule : uniModule.default

export default defineConfig({
  plugins: [uni()],
})
