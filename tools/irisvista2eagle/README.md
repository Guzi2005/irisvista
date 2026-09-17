# irisvista2eagle

把 IrisVista 档案采回 Eagle 时的命名与初始标签。

## 命名

```
{民族}_{服饰}_{地区}_{imageId}_{主图|局部}.{ext}
```

例：`藏族_邦典_拉萨_128_主图.jpg`

下载时请保留原扩展名。局部图用同一 `imageId`，后缀改成 `局部`。

## 生成清单

```bash
node export.mjs --in images.json --out ./out
```

`images.json` 示例：

```json
[
  {
    "ethnic": "藏族",
    "garment": "邦典",
    "region": "拉萨",
    "imageId": 128,
    "kind": "主图",
    "ext": "jpg",
    "url": "https://..."
  }
]
```

会写出 `download-manifest.csv`，并复制一份 `tags.json`。

## 初始标签

导入 `tags.json` 到 Eagle，作为与站点一致的起始标签树。可按自己的库再细分。
