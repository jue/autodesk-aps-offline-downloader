# Autodesk APS 模型离线下载技术文档

本文档详细说明如何将 Autodesk APS (Autodesk Platform Services) 云端模型下载到本地实现离线访问。

> ⚠️ **重要限制：本方案仅支持 SVF 格式，不支持 SVF2 格式**

## 技术原理

### SVF vs SVF2 格式对比

| 特性     | SVF                    | SVF2                       |
| -------- | ---------------------- | -------------------------- |
| 全称     | Simple Viewable Format | SVF2 / OTG                 |
| 离线下载 | ✅ **支持**            | ❌ **不支持**              |
| 文件结构 | 独立文件，可直接下载   | 云端优化格式，资源分片存储 |
| 本地查看 | `env: 'Local'`         | 需要在线认证               |
| 适用场景 | 离线访问、本地部署     | 云端大模型、流式加载       |

### 如何确认模型格式

查看 Manifest 中的 `outputType` 字段：

```json
{
  "derivatives": [{
    "outputType": "svf"   // ✅ SVF 格式，可离线下载
    // 或
    "outputType": "svf2"  // ❌ SVF2 格式，无法离线下载
  }]
}
```

### 如何获取 SVF 格式

在转换模型时，指定输出格式为 SVF：

```json
{
  "input": { "urn": "..." },
  "output": {
    "formats": [
      {
        "type": "svf",
        "views": ["2d", "3d"]
      }
    ]
  }
}
```

> 注意：部分新模型默认使用 SVF2 格式，需要手动指定 SVF 才能离线下载。

---

### APS 模型结构（SVF 格式）

APS 将上传的 CAD/BIM 模型转换为 **SVF (Simple Viewable Format)** 格式，包含以下组件：

| 组件       | 说明         | 文件类型                    |
| ---------- | ------------ | --------------------------- |
| SVF 主文件 | 模型入口文件 | `*.svf`                     |
| 几何数据   | 3D 网格信息  | `*.pf`, `FragmentList.pack` |
| 属性数据库 | 构件属性     | `properties.db`             |
| 材质定义   | 材质参数     | `Materials.json.gz`         |
| 纹理贴图   | 材质贴图     | `*.jpg`, `*.png`            |
| 元数据     | 相机、灯光等 | `*.bin`                     |

### API 调用流程

```
1. 获取 Access Token
   POST /authentication/v2/token

2. 获取模型 Manifest
   GET /modelderivative/v2/designdata/{urn}/manifest

3. 下载衍生文件
   GET /modelderivative/v2/designdata/{urn}/manifest/{derivativeUrn}
```

## 实现步骤

### 步骤 1：获取 Access Token

```typescript
const response = await axios.post(
  'https://developer.api.autodesk.com/authentication/v2/token',
  new URLSearchParams({
    grant_type: 'client_credentials',
    scope: 'data:read viewables:read'
  }),
  {
    auth: { username: CLIENT_ID, password: CLIENT_SECRET }
  }
)
const token = response.data.access_token
```

### 步骤 2：获取 Manifest

```typescript
const manifest = await axios.get(
  `https://developer.api.autodesk.com/modelderivative/v2/designdata/${urn}/manifest`,
  { headers: { Authorization: `Bearer ${token}` } }
)
```

Manifest 结构示例：

```json
{
  "type": "manifest",
  "urn": "dXJuOmFkc2sub2JqZWN0cy...",
  "derivatives": [
    {
      "outputType": "svf",
      "children": [
        {
          "type": "geometry",
          "children": [
            {
              "type": "resource",
              "urn": "urn:adsk.viewing:fs.file:.../output/1/model.svf",
              "mime": "application/autodesk-svf"
            }
          ]
        }
      ]
    }
  ]
}
```

### 步骤 3：解析并下载资源

从 Manifest 中提取所有 `type: "resource"` 的节点，下载对应文件：

```typescript
function extractResources(node: any, resources: Resource[] = []) {
  if (node.type === 'resource' && node.urn) {
    resources.push({
      urn: node.urn,
      mime: node.mime,
      localPath: extractPath(node.urn) // output/1/model.svf
    })
  }
  if (node.children) {
    node.children.forEach((child) => extractResources(child, resources))
  }
  if (node.derivatives) {
    node.derivatives.forEach((d) => extractResources(d, resources))
  }
  return resources
}
```

### 步骤 4：下载衍生文件

```typescript
async function downloadDerivative(urn: string, derivativeUrn: string) {
  const encoded = encodeURIComponent(derivativeUrn)
  const response = await axios.get(
    `https://developer.api.autodesk.com/modelderivative/v2/designdata/${urn}/manifest/${encoded}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      responseType: 'arraybuffer'
    }
  )
  return Buffer.from(response.data)
}
```

### 步骤 5：下载 SVF 内部资源

SVF 文件引用的几何数据和元数据需要额外下载：

```typescript
const knownAssets = [
  'FragmentList.pack',
  'GeometryMetadata.pf',
  'InstanceTree.bin',
  'Materials.json.gz',
  'objects_attrs.json.gz',
  'objects_ids.json.gz',
  '0.pf',
  '1.pf',
  '2.pf',
  '3.pf' // 几何文件
]
```

### 步骤 6：下载纹理文件

从 `Materials.json.gz` 中提取纹理引用：

```typescript
const gzData = await readFile('Materials.json.gz')
const json = gunzipSync(gzData).toString()
const textures = json.match(/"values"\s*:\s*\["[^"]+\.(jpg|png)"/g)
```

## 离线查看器

### 最小 HTML 示例

```html
<!DOCTYPE html>
<html>
  <head>
    <link
      rel="stylesheet"
      href="https://developer.api.autodesk.com/modelderivative/v2/viewers/7.*/style.min.css"
    />
  </head>
  <body>
    <div id="viewer"></div>
    <script src="https://developer.api.autodesk.com/modelderivative/v2/viewers/7.*/viewer3D.min.js"></script>
    <script>
      Autodesk.Viewing.Initializer({ env: 'Local' }, () => {
        const viewer = new Autodesk.Viewing.GuiViewer3D(
          document.getElementById('viewer')
        )
        viewer.start()
        viewer.loadModel('./output/1/model.svf')
      })
    </script>
  </body>
</html>
```

### 关键配置

- `env: 'Local'` - 告诉 Viewer 从本地加载资源
- 必须通过 HTTP 服务器访问，不能使用 `file://` 协议

## 文件结构

下载完成后的目录结构：

```
downloads/
├── index.html              # 离线查看器
└── output/1/               # 模型资源目录
    ├── House modern.svf    # SVF 主文件
    ├── properties.db       # 属性数据库
    ├── FragmentList.pack   # 片段列表
    ├── InstanceTree.bin    # 实例树
    ├── GeometryMetadata.pf # 几何元数据
    ├── 0.pf ~ N.pf         # 几何数据
    ├── Materials.json.gz   # 材质定义
    ├── *.bin               # 相机/灯光定义
    └── *.jpg               # 纹理贴图
```

## 使用方法

```bash
# 1. 安装依赖
cd /home/wwwroot/aps-demo
bun install

# 2. 下载模型
bun run start download -u "URN" -t "TOKEN" -o ./downloads

# 3. 下载纹理
bun run src/download-textures.ts "TOKEN"

# 4. 启动本地服务器
cd downloads && python3 -m http.server 8080

# 5. 访问 http://localhost:8080
```

## 注意事项

1. **Access Token 有效期**：Token 通常 1 小时过期，需要及时使用
2. **权限范围**：需要 `data:read viewables:read` 权限
3. **文件名编码**：部分文件名包含空格或特殊字符，需正确处理 URL 编码
4. **网络依赖**：离线查看器仍需加载 Autodesk Viewer JS 库（除非本地化）
