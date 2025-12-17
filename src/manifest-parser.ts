/**
 * Manifest 解析器 - 提取所有可下载资源
 */

import type { ResourceInfo } from './types'

/** Manifest 节点接口 */
interface ManifestNode {
  guid?: string
  type?: string
  name?: string
  role?: string
  urn?: string
  mime?: string
  status?: string
  outputType?: string
  children?: ManifestNode[]
  derivatives?: ManifestNode[]
}

/**
 * 从 Manifest 中提取所有资源信息
 */
export function extractResources(manifest: ManifestNode): ResourceInfo[] {
  const resources: ResourceInfo[] = []

  // 处理 derivatives 数组（API 返回的实际结构）
  if (manifest.derivatives) {
    for (const derivative of manifest.derivatives) {
      extractFromNode(derivative, resources)
    }
  }

  // 也处理 children 数组（兼容用户提供的结构）
  if (manifest.children) {
    for (const child of manifest.children) {
      extractFromNode(child, resources)
    }
  }

  return resources
}

/**
 * 递归提取节点中的资源
 */
function extractFromNode(node: ManifestNode, resources: ResourceInfo[]): void {
  // 如果是资源类型，添加到列表
  if (node.type === 'resource' && node.urn && node.mime) {
    const localPath = extractLocalPath(node.urn)

    resources.push({
      urn: node.urn,
      mime: node.mime,
      type: node.type,
      role: node.role || 'unknown',
      basePath: getBasePath(localPath),
      localPath
    })
  }

  // 递归处理子节点
  if (node.children) {
    for (const child of node.children) {
      // 跳过视图节点（不需要下载）
      if (child.type !== 'view') {
        extractFromNode(child, resources)
      }
    }
  }

  // 递归处理 derivatives
  if (node.derivatives) {
    for (const derivative of node.derivatives) {
      extractFromNode(derivative, resources)
    }
  }
}

/**
 * 从 URN 中提取本地路径
 * 例如: urn:adsk.viewing:fs.file:xxx/output/1/House modern.svf
 * 返回: output/1/House modern.svf
 */
function extractLocalPath(urn: string): string {
  // 移除 urn:adsk.viewing:fs.file: 前缀
  const match = urn.match(/urn:adsk\.viewing:fs\.file:[^/]+\/(.+)/)
  if (match) {
    return decodeURIComponent(match[1])
  }
  return urn
}

/**
 * 获取资源的基础路径
 */
function getBasePath(localPath: string): string {
  const lastSlash = localPath.lastIndexOf('/')
  return lastSlash > 0 ? localPath.substring(0, lastSlash) : ''
}

/**
 * 从 SVF manifest 中提取额外资源列表
 * SVF 文件内部包含 manifest.json 指向其他资源文件
 */
export function parseSvfManifest(manifestJson: string): string[] {
  try {
    const manifest = JSON.parse(manifestJson)
    const assets: string[] = []

    // 提取 assets 列表
    if (manifest.assets) {
      for (const asset of manifest.assets) {
        if (asset.URI) {
          assets.push(asset.URI)
        }
      }
    }

    return assets
  } catch {
    return []
  }
}

/**
 * 获取 SVF 的 manifest.json URN
 */
export function getSvfManifestUrn(svfUrn: string): string {
  // 将 .svf 替换为 manifest.json
  return svfUrn.replace(/\.svf$/, '_manifest.json')
}
