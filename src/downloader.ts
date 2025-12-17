/**
 * 模型下载器 - 核心下载逻辑
 */

import { mkdir, writeFile, readFile } from 'fs/promises'
import { dirname, join, basename, extname } from 'path'
import { ApsApi } from './api'
import { extractResources } from './manifest-parser'
import type { DownloadOptions, ProgressCallback, ResourceInfo } from './types'

/** SVF Manifest 中的 Asset */
interface SvfAsset {
  URI: string
  type?: string
  id?: string
}

export class ModelDownloader {
  private api: ApsApi
  private outputDir: string
  private urn: string

  constructor(options: DownloadOptions) {
    this.api = new ApsApi(options.token, options.region)
    this.outputDir = options.outputDir
    this.urn = options.urn
  }

  /**
   * 下载模型所有资源
   */
  async download(onProgress?: ProgressCallback): Promise<void> {
    console.log('📦 获取模型 Manifest...')

    // 获取 manifest
    const manifest = await this.api.getManifest(this.urn)

    // 保存 manifest
    await this.saveFile('manifest.json', JSON.stringify(manifest, null, 2))
    console.log('✅ Manifest 已保存')

    // 提取资源列表
    const resources = extractResources(manifest)
    console.log(`📋 发现 ${resources.length} 个主资源`)

    // 下载缩略图
    if (manifest.hasThumbnail === 'true') {
      await this.downloadThumbnail()
    }

    // 先下载主资源
    console.log('\n📥 下载主资源...')
    let current = 0
    for (const resource of resources) {
      current++
      onProgress?.(current, resources.length, resource.localPath)

      try {
        await this.downloadResource(resource)
        console.log(`✅ [${current}/${resources.length}] ${resource.localPath}`)
      } catch (error) {
        console.error(
          `❌ [${current}/${resources.length}] ${resource.localPath}: ${error}`
        )
      }
    }

    // 下载 SVF 内部资源
    for (const resource of resources) {
      if (resource.mime === 'application/autodesk-svf') {
        await this.downloadSvfAssets(resource)
      }
    }

    console.log('\n🎉 下载完成！')
    console.log(`📁 输出目录: ${this.outputDir}`)
  }

  /**
   * 下载 SVF 内部资源
   */
  private async downloadSvfAssets(svfResource: ResourceInfo): Promise<void> {
    console.log(`\n📥 解析 SVF 内部资源: ${svfResource.localPath}`)

    try {
      // 读取已下载的 SVF 文件
      const svfPath = join(this.outputDir, svfResource.localPath)
      const svfData = await readFile(svfPath)

      // SVF 是一个 ZIP 文件，需要解析获取 manifest.json
      const assets = await this.parseSvfFile(svfData, svfResource)

      if (assets.length === 0) {
        console.log('ℹ️ SVF 中没有外部资源引用')
        return
      }

      console.log(`📋 发现 ${assets.length} 个 SVF 内部资源`)

      // 下载每个资源
      let current = 0
      for (const asset of assets) {
        current++
        try {
          await this.downloadResource(asset)
          console.log(`✅ [${current}/${assets.length}] ${asset.localPath}`)
        } catch (error) {
          console.error(
            `❌ [${current}/${assets.length}] ${asset.localPath}: ${error}`
          )
        }
      }
    } catch (error) {
      console.warn(`⚠️ 无法解析 SVF 内部资源: ${error}`)
    }
  }

  /**
   * 解析 SVF 文件获取资源列表
   * SVF 实际上是一个包含 manifest.json 的压缩包
   */
  private async parseSvfFile(
    svfData: Buffer,
    svfResource: ResourceInfo
  ): Promise<ResourceInfo[]> {
    const assets: ResourceInfo[] = []

    try {
      // 尝试在 SVF 数据中查找 manifest.json
      // SVF 文件结构：ZIP 格式，包含 manifest.json
      const manifestMatch = this.findEmbeddedManifest(svfData)

      if (manifestMatch) {
        const manifestJson = JSON.parse(manifestMatch)

        if (manifestJson.assets && Array.isArray(manifestJson.assets)) {
          for (const asset of manifestJson.assets as SvfAsset[]) {
            if (asset.URI && !asset.URI.startsWith('embed:')) {
              // 构建资源 URN 和本地路径
              const assetLocalPath = `${svfResource.basePath}/${asset.URI}`
              const assetUrn = svfResource.urn.replace(/[^/]+$/, asset.URI)

              assets.push({
                urn: assetUrn,
                mime: this.getMimeType(asset.URI),
                type: 'resource',
                role: asset.type || 'asset',
                basePath: svfResource.basePath,
                localPath: assetLocalPath
              })
            }
          }
        }
      }
    } catch (error) {
      // 如果解析失败，尝试列出目录中的已知资源模式
      console.warn(`⚠️ SVF manifest 解析失败，尝试使用已知模式: ${error}`)
    }

    // 添加已知的常见资源文件
    const knownAssets = await this.getKnownSvfAssets(svfResource)
    assets.push(...knownAssets)

    return assets
  }

  /**
   * 从 SVF 数据中查找嵌入的 manifest
   */
  private findEmbeddedManifest(data: Buffer): string | null {
    // 查找 JSON 结构的开始
    const manifestStart = data.indexOf('{"name"')
    const assetsStart = data.indexOf('{"assets"')

    const start = manifestStart >= 0 ? manifestStart : assetsStart
    if (start < 0) return null

    // 尝试提取 JSON
    let depth = 0
    let end = start

    for (let i = start; i < data.length; i++) {
      const char = data[i]
      if (char === 0x7b) depth++ // {
      if (char === 0x7d) depth-- // }
      if (depth === 0) {
        end = i + 1
        break
      }
    }

    if (end > start) {
      try {
        const jsonStr = data.slice(start, end).toString('utf-8')
        JSON.parse(jsonStr) // 验证是否为有效 JSON
        return jsonStr
      } catch {
        return null
      }
    }

    return null
  }

  /**
   * 获取已知的 SVF 资源文件
   */
  private async getKnownSvfAssets(
    svfResource: ResourceInfo
  ): Promise<ResourceInfo[]> {
    const assets: ResourceInfo[] = []
    const basePath = svfResource.basePath
    const baseUrn = svfResource.urn.replace(/[^/]+$/, '')

    // 常见的 SVF 资源文件模式
    const knownPatterns = [
      'CameraDefinitions.bin',
      'CameraList.bin',
      'FragmentList.pack',
      'GeometryMetadata.pf',
      'InstanceTree.bin',
      'LightDefinitions.bin',
      'LightList.bin',
      'Materials.json.gz',
      'MaterialDefinitions.bin',
      'objects_attrs.json.gz',
      'objects_avs.json.gz',
      'objects_ids.json.gz',
      'objects_offs.json.gz',
      'objects_vals.json.gz'
    ]

    // 尝试下载这些已知文件
    for (const pattern of knownPatterns) {
      assets.push({
        urn: `${baseUrn}${pattern}`,
        mime: this.getMimeType(pattern),
        type: 'resource',
        role: 'asset',
        basePath,
        localPath: `${basePath}/${pattern}`
      })
    }

    // 尝试下载 geometry 文件 (0.pf 到 N.pf)
    for (let i = 0; i <= 20; i++) {
      assets.push({
        urn: `${baseUrn}${i}.pf`,
        mime: 'application/octet-stream',
        type: 'resource',
        role: 'geometry',
        basePath,
        localPath: `${basePath}/${i}.pf`
      })
    }

    return assets
  }

  /**
   * 根据文件扩展名获取 MIME 类型
   */
  private getMimeType(filename: string): string {
    const ext = extname(filename).toLowerCase()
    const mimeTypes: Record<string, string> = {
      '.json': 'application/json',
      '.gz': 'application/gzip',
      '.bin': 'application/octet-stream',
      '.pf': 'application/octet-stream',
      '.pack': 'application/octet-stream',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg'
    }
    return mimeTypes[ext] || 'application/octet-stream'
  }

  /**
   * 下载单个资源
   */
  private async downloadResource(resource: ResourceInfo): Promise<void> {
    const data = await this.api.downloadDerivative(this.urn, resource.urn)
    await this.saveFile(resource.localPath, data)
  }

  /**
   * 下载缩略图
   */
  private async downloadThumbnail(): Promise<void> {
    try {
      const thumbnail = await this.api.getThumbnail(this.urn)
      await this.saveFile('thumbnail.png', thumbnail)
      console.log('✅ 缩略图已保存')
    } catch (error) {
      console.warn(`⚠️ 无法下载缩略图: ${error}`)
    }
  }

  /**
   * 保存文件到本地
   */
  private async saveFile(
    relativePath: string,
    data: string | Buffer
  ): Promise<void> {
    const fullPath = join(this.outputDir, relativePath)
    const dir = dirname(fullPath)

    // 确保目录存在
    await mkdir(dir, { recursive: true })

    // 写入文件
    await writeFile(fullPath, data)
  }
}

/**
 * 便捷下载函数
 */
export async function downloadModel(options: DownloadOptions): Promise<void> {
  const downloader = new ModelDownloader(options)
  await downloader.download()
}
