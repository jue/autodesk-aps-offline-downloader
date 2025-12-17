# APS 模型离线下载服务

下载 Autodesk APS (Autodesk Platform Services) 模型资源到本地，实现离线访问。

## 安装

```bash
bun install
```

## 使用方法

### 下载模型

```bash
# 使用 Access Token
bun run start download -u <URN> -t <ACCESS_TOKEN> -o ./downloads

# 使用 Client Credentials
bun run start download -u <URN> -i <CLIENT_ID> -s <CLIENT_SECRET> -o ./downloads
```

### 查看 Manifest

```bash
bun run start manifest -u <URN> -t <ACCESS_TOKEN>
```

### 参数说明

| 参数                  | 说明                         |
| --------------------- | ---------------------------- |
| `-u, --urn`           | 模型 URN (Base64 编码)       |
| `-t, --token`         | APS Access Token             |
| `-i, --client-id`     | APS Client ID                |
| `-s, --client-secret` | APS Client Secret            |
| `-o, --output`        | 输出目录 (默认: ./downloads) |
| `-r, --region`        | 区域 US/EMEA (默认: US)      |

## 环境变量

也可以通过环境变量配置：

```bash
export APS_ACCESS_TOKEN=your_token
# 或
export APS_CLIENT_ID=your_client_id
export APS_CLIENT_SECRET=your_client_secret
```

## 下载内容

- `manifest.json` - 模型 Manifest
- `thumbnail.png` - 模型缩略图
- `output/` - SVF 文件和相关资源
  - `*.svf` - 图形文件
  - `properties.db` - 属性数据库
  - 材质、纹理等资源文件

## 示例

```bash
# 下载你提供的模型
bun run start download \
  -u "dXJuOmFkc2sub2JqZWN0czpvcy5vYmplY3Q6YXBzLWJpbS12aWV3ZXItYnVja2V0LWdxdm5mZ21jYnJqd3V6YXoybDRldnd4ZTZ5eW5pemZtOXJodmRydWVpbnVhMzNwYi9Ib3VzZSttb2Rlcm4uc2tw" \
  -t "YOUR_ACCESS_TOKEN" \
  -o ./house-model
```
