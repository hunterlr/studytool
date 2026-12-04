import fs from 'node:fs'
import path from 'node:path'

// 生成 project.config.json：开发者工具指向 dev 或 build 产物
const mode = process.argv[2] === 'build' ? 'build' : 'dev'
const miniprogramRoot = `dist/${mode}/mp-weixin`

const config = {
  description: '家庭学习 M0',
  miniprogramRoot,
  compileType: 'miniprogram',
  setting: {
    urlCheck: false,
    es6: true,
    minified: true,
  },
  appid: '',
  projectname: 'studytool',
}

fs.writeFileSync(
  path.resolve('project.config.json'),
  `${JSON.stringify(config, null, 2)}\n`,
  'utf8',
)

console.log(`project.config.json 已指向 ${miniprogramRoot}`)
