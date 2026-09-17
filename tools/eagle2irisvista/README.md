# eagle2irisvista

从 Eagle 资源库批量带出文件名与标签，生成 IrisVista 可导入清单。

## 用法

```bash
node export.mjs --library "D:\\path\\to\\My.library" --out ./out
```

会读取 Eagle 的 `images/*/metadata.json`，写出：

- `manifest.csv`：文件名、tags、annotation、扩展名、本地路径
- `tags.json`：去重后的标签列表，可直接给 irisvista2eagle 用
