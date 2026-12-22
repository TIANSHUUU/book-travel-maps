# 读书地图 · Travel with Books 📚

把游记里作者走过的路线画在地图上，边读边看，读完回顾。

在线浏览：**https://tianshuuu.github.io/book-travel-maps/** （英文界面：`?lang=en`）

- **跟着阅读进度走**：拖动“读到第 N 章”，没读到的路线、地点和经历先藏起来，不剧透。
- **点地点看卡片**：书中经历（按章列出）、这是个什么地方、旅行当年与今天的对比，附维基百科和 Google 地图链接；选中章节后还会列出这一章的地点。
- **国家风土人情页**：饮食、民族与语言、音乐与节庆、旅行当年的时局。
- **三种底图**：街道、地形、卫星；按交通方式画不同的线（火车、汽车、船、飞机、步行、骑马）。
- **书架**：每本书一张旅行车票，章数、地点、公里数和路线轮廓都由数据自动算出；中英双语。
- 纯静态网页，不需要服务器，也不需要编译，双击 `index.html` 就能打开。

## 书架

| 书 | 旅程 | 内容 |
|---|---|---|
| 《老巴塔哥尼亚快车》保罗·索鲁 | 1978 年从波士顿坐火车一路南下到阿根廷巴塔哥尼亚 | 22 章、133 个地点、11 个国家 |
| 《水摆夷风土记》姚荷生 | 1938 年冬从昆明坐滇越铁路、再骑马到车里（今西双版纳），在傣族村寨间生活 | 64 章、35 个地点 |

地图页的内容目前只有中文。

## 打开

双击 `index.html`，在书架上点一本书。也可以启动一个本地服务：

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

然后打开 http://localhost:8765/ 。底图需要联网。

## 加一本书

整套流程、数据格式和写作规则在 [CLAUDE.md](CLAUDE.md)；做书时派给子代理的说明在 [docs/agents/](docs/agents/)。交给 Claude Code，说“按 CLAUDE.md 给这本书做地图”即可。

| 工具 | 作用 |
|---|---|
| `tools/extract_text.py` | 把 epub、带文字层的 PDF 或文本按章节切开 |
| `tools/ocr_pdf.py` | 扫描版 PDF：用 macOS 自带的 Vision 在本机识别文字，再按目录分章 |
| `tools/book_data.py` | 新建数据文件；把每章的数据片段合并进去 |
| `tools/check_book.py` | 数据结构、坐标是否落在对应国家、路段距离；可选和 OpenStreetMap 比对坐标 |
| `tools/copycheck.py` | 确认没有照抄原文 |
| `tools/wikicheck.py` | 确认维基链接存在，而且不是消歧义页 |
| `tools/book_outline.py` | 每章一行列出路线，用来快速核对 |

原文只放在本地的 `work/` 里，不进仓库。

## 目录

```
index.html, book.html     书架页和地图页
assets/                   页面脚本、样式和图片；vendor/leaflet 是 Leaflet 1.9.4
books/                    每本书一个数据文件；catalog.js 是书架清单；demo-trip.js 是测试用的示例书
tools/                    抽取、文字识别、合并、检查
tests/                    Python 和 JS 测试
docs/agents/              做书时子代理用的写作和审查说明
docs/superpowers/         设计文档和第一版实施计划
```

## 测试

```bash
python3 -m unittest discover -s tests/tools -v
```

```bash
node --test tests/js/logic.test.js
```

## 说明

- 书的内容只有自己写的章节概要、经历和背景介绍，不含原文。
- 坐标都核对过；书里说得模糊的地点标为“大致位置”，在地图上画成空心圆。
- 地图库：[Leaflet](https://leafletjs.com/)（BSD-2-Clause）。底图：Esri World Street Map 和 World Imagery、[OpenTopoMap](https://opentopomap.org)（CC-BY-SA），地图数据 © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors。
- 字体：Bricolage Grotesque、Space Grotesk、Space Mono、Noto Sans SC（Google Fonts）。
- 菠萝旅行者是本站的吉祥物，和 [Coffee Tracker](https://tianshuuu.github.io/coffee-tracker/) 里的菠萝是一家。
