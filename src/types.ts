/**
 * APS 模型下载服务类型定义
 */

/** Manifest 根节点 */
export interface Manifest {
  guid: string
  owner: string
  urn: string
  type: string
  region: string
  status: string
  progress: string
  success: string
  hasThumbnail: string
  children?: ManifestChild[]
}

/** Manifest 子节点 */
export interface ManifestChild {
  guid: string
  type: string
  name?: string
  role?: string
  status?: string
  progress?: string
  success?: string
  hasThumbnail?: string
  urn?: string
  mime?: string
  size?: number
  version?: string
  inputFileSize?: number
  inputFileType?: string
  camera?: number[]
  properties?: Record<string, unknown>
  children?: ManifestChild[]
}

/** 资源信息 */
export interface ResourceInfo {
  urn: string
  mime: string
  type: string
  role: string
  basePath: string
  localPath: string
}

/** 下载选项 */
export interface DownloadOptions {
  urn: string
  token: string
  outputDir: string
  region?: 'US' | 'EMEA'
}

/** 下载进度回调 */
export type ProgressCallback = (
  current: number,
  total: number,
  file: string
) => void
