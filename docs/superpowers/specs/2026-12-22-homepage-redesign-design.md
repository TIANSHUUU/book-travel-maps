# 主页改版：旅行车票 + 中英双语

- 日期：2026-12-22
- 状态：已上线。实现后按用户反馈做过调整，见下面带“（已调整）”的条目
- 范围：只改书架主页 `index.html`；地图页 `book.html` 不动，仍为中文

## 视觉

和咖啡追踪器（https://tianshuuu.github.io/coffee-tracker/）同一套 Riso 双色印刷风格：

- 颜色：纸 `oklch(96.5% 0.014 95)`，墨 `oklch(22% 0.03 255)`，橙 `oklch(67% 0.205 47)`，蓝 `oklch(47% 0.15 252)`。纸面用 CSS 网点纹理。
- 字体：Bricolage Grotesque（英文标题）、Space Grotesk（正文）、Space Mono（大写小标签）、Noto Sans SC（中文），来自 Google Fonts；离线时退回系统字体。
- 顶栏：菠萝头像、字标 “Travel with Books 📚”、右侧“中 / EN”切换。（已调整）头像是从 `assets/pineapple-traveler.png` 裁出的菠萝头 `assets/pineapple-head.png`；首页和地图页的浏览器标签图标用同一张脸部裁图（`favicon-32/64.png`、`apple-touch-icon.png`）。
- 首屏：蓝色印章（“N BOOKS ON SHELF”）；大标题中文“漫游不止”、英文 “Keep Wandering”，藏青墨色，外圈一层纸色留白，后面错开一层橙色；一句介绍；统计行（章、地点、国家、★ 公里）。
- 书架：每本书一张车票卡片，描边加橙色偏移边框。左侧是编号、旅行年份和主要交通方式、书名、原书名或英文名、作者、“起点 → 终点”、交通方式占比、“章 · 地点 · 公里”、打开地图按钮；右侧虚线撕口后是这本书的路线轮廓（起点藏青、终点蓝）。
- （已调整）不做背景水印：菠萝旅行者只在首屏出现一次，做成微斜的明信片（`assets/pineapple-hero.jpg`，图片自带的米色背景当卡片底色），印章盖在明信片左上角；手机上明信片缩小到标题右侧，印章隐藏。
- （已调整）大标题改为藏青色（`--navy`），字号缩小并靠近顶栏；中文副标题按意群分段、不跨行断开，统计行的“/”不会落在行首或行尾。
- 手机：车票单列，首屏字号缩小。

## 数据

- 统计和路线轮廓由各书数据文件实时计算：主页按书架清单逐本加载 `books/<id>.js`。
- 纯函数放进 `assets/logic.js`（Node 测试覆盖）：
  - `haversineKm(a, b)`；
  - `bookStats(book)` → 章数、地点数、国家代码、总公里、各交通方式公里、主要交通方式及占比；
  - `routeSketch(book, width, height, pad)` → SVG 路径；没有交通方式的站点会断开线段，和地图上的画法一致。
- 书架清单 `books/catalog.js` 新增可选字段：`title_en`、`author_en`、`region_en`、`from`、`to`、`from_en`、`to_en`。起点和终点允许编辑选择（比如“昆明 → 车里”），没写时用第一站和最后一站。
- 菠萝图片的路径集中在 `assets/home.js` 开头，图片提供前为空，不发请求，也就不会出现 404。

## 中英双语

- 语言取值的优先顺序：网址参数 `?lang=en|zh`，其次浏览器里保存的选择（`localStorage` 的 `lang` 键），再次浏览器语言（`zh*` 为中文，否则英文）。
- 切换时更新 `<html lang>`、页面标题和全部文字，并保存选择。
- 英文模式下，车票上标注 “Map in Chinese”，因为地图页暂时只有中文。
- 菜单、标签等界面文字集中在 `assets/home.js` 的一个字典里。

## 验收

- `node --test tests/js/logic.test.js` 全部通过（新增统计和轮廓的测试）。
- 浏览器里检查：中文和英文两种模式（切换、刷新后记住、`?lang=en` 链接）；两张车票的数字和计算一致（14,944 km 等）；手机宽度 375px 单列、没有横向滚动；控制台没有错误；从 file:// 双击打开也能用。

## 实施步骤

1. logic.js：先写测试，再实现三个函数。
2. catalog.js：补英文字段和起止地名。
3. 新的 `index.html`、`assets/home.css`、`assets/home.js`；删去 `style.css` 里旧的书架样式，删去 `assets/shelf.js`。
4. 浏览器验收，然后提交、推送，确认线上更新。
