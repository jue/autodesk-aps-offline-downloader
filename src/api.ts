/**
 * APS Derivative API 封装
 */

import axios, { type AxiosInstance } from 'axios'
import type { Manifest } from './types'

const APS_BASE_URL = 'https://developer.api.autodesk.com'

export class ApsApi {
  private client: AxiosInstance
  private region: string

  constructor(accessToken: string, region: string = 'US') {
    this.region = region
    this.client = axios.create({
      baseURL: APS_BASE_URL,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'x-ads-region': region
      }
    })
  }

  /**
   * 获取模型 Manifest
   */
  async getManifest(urn: string): Promise<Manifest> {
    const response = await this.client.get(
      `/modelderivative/v2/designdata/${urn}/manifest`
    )
    return response.data
  }

  /**
   * 下载衍生文件
   */
  async downloadDerivative(
    urn: string,
    derivativeUrn: string
  ): Promise<Buffer> {
    // 对 derivativeUrn 进行 URL 编码
    const encodedDerivativeUrn = encodeURIComponent(derivativeUrn)

    const response = await this.client.get(
      `/modelderivative/v2/designdata/${urn}/manifest/${encodedDerivativeUrn}`,
      { responseType: 'arraybuffer' }
    )
    return Buffer.from(response.data)
  }

  /**
   * 下载缩略图
   */
  async getThumbnail(
    urn: string,
    width: number = 400,
    height: number = 400
  ): Promise<Buffer> {
    const response = await this.client.get(
      `/modelderivative/v2/designdata/${urn}/thumbnail`,
      {
        params: { width, height },
        responseType: 'arraybuffer'
      }
    )
    return Buffer.from(response.data)
  }

  /**
   * 获取认证 Token（使用 Client Credentials）
   */
  static async getAccessToken(
    clientId: string,
    clientSecret: string
  ): Promise<string> {
    const response = await axios.post(
      `${APS_BASE_URL}/authentication/v2/token`,
      new URLSearchParams({
        grant_type: 'client_credentials',
        scope: 'data:read viewables:read'
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        auth: {
          username: clientId,
          password: clientSecret
        }
      }
    )
    return response.data.access_token
  }
}
