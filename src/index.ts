#!/usr/bin/env bun
/**
 * APS 模型离线下载服务 - CLI 入口
 */

import { program } from 'commander'
import { ApsApi } from './api'
import { ModelDownloader } from './downloader'

program
  .name('aps-downloader')
  .description('Autodesk APS 模型离线下载工具')
  .version('1.0.0')

program
  .command('download')
  .description('下载 APS 模型资源到本地')
  .requiredOption('-u, --urn <urn>', '模型 URN (Base64 编码)')
  .option('-t, --token <token>', 'APS Access Token')
  .option('-i, --client-id <id>', 'APS Client ID')
  .option('-s, --client-secret <secret>', 'APS Client Secret')
  .option('-o, --output <dir>', '输出目录', './downloads')
  .option('-r, --region <region>', '区域 (US/EMEA)', 'US')
  .action(async (options) => {
    try {
      // 获取 Access Token
      let token = options.token || process.env.APS_ACCESS_TOKEN

      if (!token) {
        const clientId = options.clientId || process.env.APS_CLIENT_ID
        const clientSecret =
          options.clientSecret || process.env.APS_CLIENT_SECRET

        if (!clientId || !clientSecret) {
          console.error('❌ 错误: 请提供 Access Token 或 Client ID/Secret')
          console.error('   使用 --token 提供 Access Token')
          console.error('   或使用 --client-id 和 --client-secret 提供凭据')
          process.exit(1)
        }

        console.log('🔐 正在获取 Access Token...')
        token = await ApsApi.getAccessToken(clientId, clientSecret)
        console.log('✅ Access Token 获取成功')
      }

      // 创建下载器并执行下载
      const downloader = new ModelDownloader({
        urn: options.urn,
        token,
        outputDir: options.output,
        region: options.region
      })

      await downloader.download()
    } catch (error) {
      console.error('❌ 下载失败:', error)
      process.exit(1)
    }
  })

program
  .command('manifest')
  .description('获取并显示模型 Manifest')
  .requiredOption('-u, --urn <urn>', '模型 URN (Base64 编码)')
  .option('-t, --token <token>', 'APS Access Token')
  .option('-i, --client-id <id>', 'APS Client ID')
  .option('-s, --client-secret <secret>', 'APS Client Secret')
  .option('-r, --region <region>', '区域 (US/EMEA)', 'US')
  .action(async (options) => {
    try {
      let token = options.token || process.env.APS_ACCESS_TOKEN

      if (!token) {
        const clientId = options.clientId || process.env.APS_CLIENT_SECRET
        const clientSecret =
          options.clientSecret || process.env.APS_CLIENT_SECRET

        if (!clientId || !clientSecret) {
          console.error('❌ 错误: 请提供 Access Token 或 Client ID/Secret')
          process.exit(1)
        }

        token = await ApsApi.getAccessToken(clientId, clientSecret)
      }

      const api = new ApsApi(token, options.region)
      const manifest = await api.getManifest(options.urn)

      console.log(JSON.stringify(manifest, null, 2))
    } catch (error) {
      console.error('❌ 获取 Manifest 失败:', error)
      process.exit(1)
    }
  })

program.parse()
