# 函数实验室

使用Deepseek,gemini,chatgbt,workbuddy单人制作面向高中数学函数学习的纯静态互动应用，覆盖高一必修一、高二导数与数列、高三函数与导数专题，内置统一题库、分步解析、知识地图、速查表、离线缓存和可安装 PWA 能力。

## 在线访问

<https://114514homocc.github.io/function-training/>

## 本地运行

本项目无需后端和构建步骤。可在项目根目录启动任意静态文件服务器：

```bash
python -m http.server 8000
```

然后访问 <http://localhost:8000/>。

> 直接双击 `index.html` 时，部分浏览器可能限制 Service Worker 和 `bank/` 下 JSON 数据加载，建议通过静态服务器访问。

## 题库数据

- `bank/base.json`：基础题库数据。
- `bank/manifest.json`：题库版本与周包清单。
- `bank/weeks/`：按周发布的新增、替换题目包。
- `bank/tools/publish-week.mjs`：周包发布辅助脚本。

页面会优先读取 `bank/manifest.json` 和对应周包；离线或远程数据不可用时，使用 `index.html` 内置题库快照。
累累累累累，肝不动了
