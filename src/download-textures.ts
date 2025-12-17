#!/usr/bin/env bun
/**
 * 完整纹理下载脚本 - 下载所有缺失的纹理文件
 */

import axios from 'axios'
import { readFile, writeFile, access } from 'fs/promises'
import { gunzipSync } from 'zlib'
import { join } from 'path'

const TOKEN = process.env.APS_ACCESS_TOKEN || process.argv[2]
const URN =
  'dXJuOmFkc2sub2JqZWN0czpvcy5vYmplY3Q6YXBzLWJpbS12aWV3ZXItYnVja2V0LWdxdm5mZ21jYnJqd3V6YXoybDRldnd4ZTZ5eW5pemZtOXJodmRydWVpbnVhMzNwYi9Ib3VzZSttb2Rlcm4uc2tw'
const OUTPUT_DIR = './downloads/output/1'

if (!TOKEN) {
  console.error('❌ 请提供 Access Token')
  process.exit(1)
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function main() {
  console.log('📦 读取 Materials.json.gz...')

  // 读取并解压 Materials.json.gz
  const gzData = await readFile(join(OUTPUT_DIR, 'Materials.json.gz'))
  const jsonData = gunzipSync(gzData).toString('utf-8')

  // 更全面的纹理提取 - 获取所有 "values" 中的图片文件
  const allMatches =
    jsonData.match(/"values"\s*:\s*\["[^"]+\.(jpg|png|jpeg|gif|bmp)"/gi) || []
  const textureFiles: string[] = []

  for (const match of allMatches) {
    const fileMatch = match.match(/\["([^"]+\.(jpg|png|jpeg|gif|bmp))"/i)
    if (fileMatch) {
      textureFiles.push(fileMatch[1])
    }
  }

  const uniqueTextures = [...new Set(textureFiles)]
  console.log(`📋 发现 ${uniqueTextures.length} 个纹理文件`)

  // 检查哪些已存在
  const missingTextures: string[] = []
  for (const texture of uniqueTextures) {
    const exists = await fileExists(join(OUTPUT_DIR, texture))
    if (!exists) {
      missingTextures.push(texture)
    }
  }

  console.log(`⏬ 需要下载 ${missingTextures.length} 个缺失的纹理`)

  // 下载每个缺失的纹理
  let current = 0
  let success = 0

  for (const texture of missingTextures) {
    current++

    // 构建 URN - 需要正确编码文件名
    const textureUrn = `urn:adsk.viewing:fs.file:${URN}/output/1/${texture}`
    const encodedUrn = encodeURIComponent(textureUrn)

    try {
      const response = await axios.get(
        `https://developer.api.autodesk.com/modelderivative/v2/designdata/${URN}/manifest/${encodedUrn}`,
        {
          headers: {
            Authorization: `Bearer ${TOKEN}`
          },
          responseType: 'arraybuffer'
        }
      )

      const outputPath = join(OUTPUT_DIR, texture)
      await writeFile(outputPath, Buffer.from(response.data))
      console.log(`✅ [${current}/${missingTextures.length}] ${texture}`)
      success++
    } catch (error: any) {
      console.error(
        `❌ [${current}/${missingTextures.length}] ${texture}: ${
          error.response?.status || error.message
        }`
      )
    }
  }

  console.log(`\n🎉 完成！成功下载 ${success}/${missingTextures.length} 个纹理`)

  // 列出仍然缺失的文件
  if (success < missingTextures.length) {
    console.log('\n⚠️ 以下文件下载失败:')
    for (const texture of missingTextures) {
      const exists = await fileExists(join(OUTPUT_DIR, texture))
      if (!exists) {
        console.log(`   - ${texture}`)
      }
    }
  }
}

main().catch(console.error)
