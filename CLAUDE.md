# 读书地图 · Travel with Books

把游记和地理书里作者走过的路线做成交互地图：跟着阅读进度一章一章显示路线（不剧透），点地点看书中经历、地方背景和旅行当年与今天的对比，还有国家风土人情页。

- 在线：https://tianshuuu.github.io/book-travel-maps/ （GitHub Pages，从 `main` 根目录发布；仓库是公开的）
- 仓库：https://github.com/TIANSHUUU/book-travel-maps
- 和用户交流用中文。

## 现状

| 书 | 编号 | 内容 |
|---|---|---|
| 《老巴塔哥尼亚快车》保罗·索鲁，1978 | `old-patagonian-express` | 22 章、133 个地点、11 个国家，epub |
| 《水摆夷风土记》姚荷生，1938 | `shuibaiyi-fengtuji` | 64 章、35 个地点，扫描版 PDF 经文字识别 |
| 《美国深南之旅》保罗·索鲁，2012 | `deep-south` | 127 章（按书中小节）、173 个地点，epub |
| 《重走》杨潇，2018 | `chongzou` | 40 章（尾声算第 40 章）、159 个地点，epub；今昔对比看 1938 年 |
| 《茶马古道》李旭，1986–2019 年考察 | `chama-gudao` | 32 章（前言算第 1 章，尾声算第 32 章）、292 个地点，epub；路线画古道本身（见“写作规则”的例外），今昔对比看 20 世纪 40 年代 |
| 《仙那度》威廉·达尔林普尔，1986 | `in-xanadu` | 35 节（原书八章加尾声，按路段切开）、96 个地点，中英对照 PDF，依据英文原文写 |
| 《神秘的滇藏河流》金敦·沃德，1913 | `mystery-rivers` | 21 章、77 个地点，扫描版 PDF 经文字识别，对照 1923 年英文原版核实 |
| 《在雪山和雪山之间》乔阳，2018—2019 | `between-snow-mountains` | 29 节、33 个地点，PDF；带海拔剖面和植物，今昔对比看 1913 年 |
| 《中亚行纪》埃丽卡·法特兰，2013 | `sovietistan` | 44 章、90 个地点、6 个国家（中亚五国加土耳其转机），epub；按国家分成五部 |
| 《漫步神保町》鹿岛茂，1857—2015 年的一片街区 | `jimbocho` | 69 节、129 个地点、7 个年代，epub；不是游记，地图停在一条街上换年代，见“街区书怎么做” |
| 示例书（不在书架上，开发和测试用，不要删） | `demo-trip` | 3 章 |

- **书架主页 `index.html`**：Riso 双色印刷风格，是咖啡追踪器 https://tianshuuu.github.io/coffee-tracker/ 的姊妹站。
  - 每本书一张旅行车票，带路线轮廓。
  - 菠萝旅行者做成明信片放在首屏，也用作顶栏头像和浏览器标签图标。
  - 中英双语切换，也可以用链接 `?lang=en`。
- **地图页 `book.html?book=<id>`**：只有中文。英文版见“待办”。

## 文件

```
index.html, assets/home.css, assets/home.js   书架主页（文字字典 TEXT、头像路径 AVATAR 都在 home.js 开头）
book.html, assets/app.js                       地图页：启动、状态、进度
assets/map-view.js                             Leaflet 图层；底图地址在开头的 BASEMAPS
assets/street-view.js                          街区书的地图：年代轴、街道示意、招牌、沿街一排；有 eras 的书才加载
assets/streets/<名字>.js                       街区书的街道线，由 tools/street_lines.py 生成，不手改
assets/panels.js                               侧栏、章节目录、地点卡片、国家页
assets/logic.js                                纯函数（路线、可见性、统计、路线轮廓），Node 测试覆盖
assets/plant-art.js                             手绘植物图，每种一个函数，输出 SVG
assets/style.css                               地图页样式
assets/pineapple-traveler.png                  菠萝旅行者原图（底稿，不直接用于网页）
assets/pineapple-hero.jpg, pineapple-head.png, favicon-*.png, apple-touch-icon.png   由原图派生（见“网站”）
assets/vendor/leaflet/                         Leaflet 1.9.4
books/catalog.js                               书架清单
books/<id>.js                                  每本书一个数据文件（JSON 外包一层 JS）
tools/                                         抽取、文字识别、合并、检查（见下）
tests/tools/*.py, tests/js/logic.test.js       测试
docs/agents/                                   做书时派给子代理的说明（写作、审查）
docs/superpowers/specs/                        设计文档；plans/ 是第一版的实施计划（历史文档）
work/                                          原文和中间文件，只在本地，已写进 .gitignore
work/plant-kit/                                海拔和植物的书用的脚本，见“海拔和植物的书怎么做”
work/jimbocho/                                 街区书用的脚本和写作说明，见“街区书怎么做”
```

工具一览：

| 工具 | 作用 |
|---|---|
| `tools/extract_text.py <文件> <id>` | epub、带文字层的 PDF、txt 按章节切成 `work/<id>/secNN.txt` 和 `toc.txt`；目录里的小节共用一个文件时加 `--by-anchor` |
| `tools/ocr_pdf.py ocr <pdf> <id>` / `split <id> <sections.tsv>` | 扫描版 PDF：用 macOS 自带的 Vision 在本机识别文字（`tools/ocr_pages.js`），再按目录分章 |
| `tools/book_data.py new` / `merge` | 新建数据文件；把一章的片段合并进去 |
| `tools/check_book.py <book.js> [--geocode]` | 结构、坐标是否在对应国家、路段距离；`--geocode` 和 OpenStreetMap 比对坐标 |
| `tools/copycheck.py <book.js>` | 查有没有和原文连续 12 个字以上相同（章名、分部标题、地名默认不算） |
| `tools/wikicheck.py <book.js>` | 查维基链接是否存在、是不是消歧义页（要联网） |
| `tools/street_lines.py <名字> <南> <西> <北> <东>` | 街区书：从 OpenStreetMap 取一小片街道、铁路、河流，写成 `assets/streets/<名字>.js` |
| `tools/book_outline.py <book.js> [起] [止]` | 每章一行列出站点和交通方式，顺便查第一人称 |

## 常用命令

```bash
python3 -m unittest discover -s tests/tools -v
node --test tests/js/logic.test.js
```

本地预览：在终端或后台运行下面的命令，再让内置浏览器打开 http://localhost:8765/ 。

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

- `.claude/launch.json` 里的 `maps` 配置用不了：macOS 不允许由 App 启动的 Python 读取“文稿”文件夹，所以要从 Bash 后台启动。
- 内置浏览器直接打开 file:// 页面时不会执行脚本，所以调试要走 http。用户自己双击 `index.html` 是可以用的。
- 浏览器会缓存旧文件。改完以后，在页面里先执行 `await fetch('assets/home.css', {cache: 'reload'})`（每个改过的文件都执行一次），再刷新页面。

## 加一本书（总流程）

1. **抽原文**：`python3 tools/extract_text.py <书的路径> <id>`，先看 `work/<id>/toc.txt`，弄清每一节对应哪一章。书的路径由用户给出。文章可以把正文存成 `.txt` 再抽取。
   epub 切出来的节数比目录少很多，说明多个小节共用一个文件，加 `--by-anchor` 按目录锚点再切（《美国深南之旅》默认只切出 6 节，加上以后是 133 节）。
   扫描版 PDF（`extract_text.py` 会报 “no text layer”）改走文字识别：
   - `python3 tools/ocr_pdf.py ocr <书.pdf> <id>`：分 4 路渲染和识别，写出 `work/<id>/ocr/p-NNN.txt`，中断后再运行会接着做。276 页大约几分钟，放到后台跑。
   - 从识别结果里找到目录页，算出“PDF 页码 = 印刷页码 + 偏移”，写 `work/<id>/sections.tsv`（每行“PDF 起始页<TAB>章名”），并核对每章起始页的第一行确实是章名。附录也可以单独成节，但不当作章节做数据。
   - `python3 tools/ocr_pdf.py split <id> work/<id>/sections.tsv`
   - 识别结果有错字（“一”和“十”、破折号认成“一一”、生僻地名），读的时候要结合上下文判断。
   带文字层的 PDF 会被切成一页一节，要再写几行 Python 按章或路段合并成 `secNN.txt` 和 `toc.txt`，顺便去掉页眉、页码和重复的页。
   译本（尤其是老书）先找原著：互联网档案馆（archive.org）常有公版原书的在线文字版。译名怪的小地名、方向、日期、海拔、谁说的话，都以原文为准；中译本误译不少（《神秘的滇藏河流》查出二十来处）。在 `work/<id>/` 里写一个小脚本在线检索原文，再写一份 `BRIEF.md`（各章在原文里的起始行、地名线索、这本书的写法），每个子代理都先读。书末有译名对照表的，也切成单独一节。
   中英对照本：两种文字分开存，依据原文写；译文（多半是机器翻译）只放在 `work/<id>/zh/` 里查重用：`copycheck.py <book.js> --source work/<id>/zh`。
2. **核实旅行年份**（看序言、注释、书中日期），然后建数据文件：`python3 tools/book_data.py new books/<id>.js --id <id> --title <中文书名> --author <作者> --year <旅行年份> --original-title <原书名> --author-original <作者原名>`。书的编号用小写字母、数字和连字符。
3. **分组写章节**：见下面的“子代理分工”和“加一章”。用到的国家如果不在 `tools/country_bbox.json` 里，先补上。
   书本身分成几部（按季节、按地区），就在数据文件里加可选的 `parts`，目录会按部折叠；没有就不写：
   ```json
   "parts": [
     {"title": "秋天", "subtitle": "“不去都不知道有这么些地方”", "from": 1},
     {"title": "冬天", "subtitle": "“而今之人不知过往”", "from": 44}
   ]
   ```
   `from` 是这一部的第一章，第一部必须从 1 开始；`subtitle` 可以不写。用 `load_book` / `save_book` 加，`check_book` 会检查。
   旅行年份和“今昔”要回看的年份不同（比如《重走》2018 年重走 1938 年的路线），加可选的 `"then_year": 1938`：地点卡片和国家页会显示“1938 年与今天”“1938 年前后的时局”。没有就用 `travel_year`。
   年份不是单独一年的书，用文字标签代替：`"travel_label": "1986—2019 年考察"` 替换书名下的“X 年旅行”，`"then_label": "20 世纪 40 年代"` 替换“今昔”标题里的年份。`travel_year` 仍然要写（检查要求，也作兜底）。书架条目里的 `travel_label` 中英文共用，只写数字（`"1986–2019"`）。
   原书章很长、自己按路段切成小节的书，加可选的 `"chapter_unit": "节"`：进度、目录、卡片和中文车票都改说“第 X 节”，原书的章放进 `parts`（《仙那度》就是这样）。不写就是“章”。
   大城市加可选的 `"major": true`（写作时先不管，全书写完后统一标，每本十来处到二十几处）：地图上放不下所有地名时，优先显示它们。书里没有城市本身这个点时，标城里最有代表性的一处（《重走》的昆明标在西南联大旧址）。
   走路、认植物的书可以加海拔和植物（《在雪山和雪山之间》），全部可以不写，设计见 `docs/superpowers/specs/2026-12-25-altitude-and-plants-design.md`：
   ```json
   "fit_zoom": 13,
   "basemap": "地形",
   "altitude_zones": [{"name": "干热河谷", "from": 0}, {"name": "针阔叶林", "from": 2600}],
   "plants": {"美丽绿绒蒿": {"latin": "Meconopsis speciosa", "color": "blue", "photo": {"id": 704028273, "credit": "Wang.QG，CC BY 4.0"}}}
   ```
   - `fit_zoom` 是打开章节时最多放大到几级（默认 9），`basemap` 是默认底图，`altitude_zones` 从低到高，第一带从 0 开始。
   - 地点加 `"elevation": 4300`（整数，米）：卡片显示海拔，同一章里两站以上有海拔、而且高低不同时，目录里画剖面图。先用书里写的数字；书里没有，用地形数据。
   - 经历加 `"plants": [{"name": "美丽绿绒蒿", "note": "天青色，长在石壁的缝里"}]`，`name` 必须在全书的 `plants` 里。
   - `color` 是花色：`white`、`yellow`、`pink`、`red`、`purple`、`blue`、`green`，看不出花色就不写。照片只用 iNaturalist 上 CC0 和 CC BY 的，写照片编号和“作者，授权”，图片直接从它的公开图库读取，不存进仓库。
   做法和经验单独写在“海拔和植物的书怎么做”。
4. **上书架**：前两章做完后，在 `books/catalog.js` 里加一条：
   - 必填：`id`、`title`、`original_title`（没有就写空字符串）、`author`、`travel_year`、`region`（地区，用顿号隔开）。
   - 主页的中英双语车票还要：`title_en`、`author_en`、`region_en`；中文书可以加拼音 `subtitle_en`；车票上的起止地名 `from`、`to`、`from_en`、`to_en`，用有代表性的地名，不一定是第一站和最后一站。
   - 章数、地点数、公里数、主要交通方式和路线轮廓由主页从数据文件自动算出，不用手写。
   - 写了 `altitude_zones` 的书，票根画的是每节到过的最高处连成的海拔线，不是路线轮廓（`assets/logic.js` 的 `altitudeSketch`）。
5. **全书检查**：
   - 三项检查：`check_book`、`copycheck`、`wikicheck`。
   - 再跑 `python3 tools/check_book.py books/<id>.js --geocode`（每个地点大约一秒，放到后台跑），逐条看警告。大部分警告是查询服务找到了别处的同名地方，或者返回了省、州的中心点，只要坐标在逐章审查时核对过就不用改。中国的小地名几乎全会报警告，参考价值不大：改在每个坐标周围约 50 公里内只用中文地名查 Nominatim（`bounded=1` 加 `viewbox`），专看标 `exact` 的点。地点多时更快的办法：用 Overpass 一次查三十个点，每个点写 `nwr(around:6000,纬度,经度)["name"~"地名|今名"]`，只把没对上的再单独查（《茶马古道》192 个点只剩 15 个要细看）。
6. **浏览器验收**，然后合并上线，见“验收与上线”。

## 子代理分工（做两本书时验证过的做法）

- **分组**：按地理段落和篇幅分，每组大约 4–15 章，原文 6–8 万字以内。各组按顺序做，不要并行，因为大家写的是同一个数据文件。
- **每组的流程**：
  1. 派写作子代理，说明见 `docs/agents/book-writer.md`。主会话负责填好“本组信息”：章节范围、上一章最后一站、地理范围、上一轮审查发现的问题。
  2. 派审查子代理，说明见 `docs/agents/book-reviewer.md`。给它写作子代理的汇报要点，并列出拿不准、需要特别核对的问题。
  3. 把审查意见交回**同一个**写作子代理修改（用 SendMessage 继续它），然后主会话用 `tools/book_outline.py` 和三项检查快速复核。
- 每组都要审查。两本书里每一组都查出过“必须修”的问题：顺序颠倒、漏了过夜的站、坐标放到了河对岸、日期识别错、把同车乘客的话算成作者的、维基链接是消歧义页。
- 写作和审查用能力足够的模型（之前用的是 sonnet）。
- 第一组还要负责建数据文件，并核实旅行年份。

## 加一章（细则）

1. 读完 `work/<id>/secNN.txt` 全文。
2. 写片段 `work/<id>/fragments/chNN.json`，格式见下面。
3. “旅行当年与今天”和国家页里会随时间变化的事实（铁路是否还在运营、行政区划、人口等），先用 WebSearch 查证再写。
4. 合并：`python3 tools/book_data.py merge books/<id>.js work/<id>/fragments/chNN.json`。
   - 合并的规则：同章号的章节整章替换；已有地点只覆盖非空字段；经历按章号合并。
   - 要删除字段或移动经历，用 `load_book` / `save_book` 写几行 Python 改，不要手改 JSON。
5. 检查，三项都要过：
   - `python3 tools/check_book.py books/<id>.js`：0 个错误，警告逐条看过；
   - `python3 tools/copycheck.py books/<id>.js`：0 个字段；
   - `python3 tools/wikicheck.py books/<id>.js`：0 个问题。
6. 每做完一组章节就提交一次（`work/` 不提交）。

## 海拔和植物的书怎么做（《在雪山和雪山之间》的经验）

用户很喜欢这本的做法（“海拔与植物相呼应”），以后遇到同类的书照这个来。

**适合的书**：地点少、移动少，但海拔起伏大，或者一路在认植物。只画路线会显得单薄，把海拔剖面和植物当主角。先告诉用户适不适合、靠什么撑起来，再动手。

**顺序**
1. 拿一节做样张（电脑、手机各一张），用户点头后再改网站、写全书。图画还是照片这类选择，做出对比图让用户挑。
2. 主会话先写 `work/<id>/BRIEF.md`：每个地点的坐标、海拔和依据、年份怎么推出来的、哪些事不能写。海拔先用书里的数字；书里没有的用 `work/plant-kit/elev.py` 查地形。几百米内的两处海拔差很多，一定有一个错了。
3. 照“子代理分工”分组写、审查、改。植物只收作者当时真看到的，回忆、比喻、药用讨论里的不收；`note` 写当时的样子，同一地点再见到就写变化（“47 朵变成 53 朵”），这正是这类书好看的地方。
4. 全书写完再定画哪些：按出现次数和着墨多少排，剩下的配照片，再没有就留花色圆点。
5. 核对学名 → 画图 → 找照片 → 全书检查 → 三种宽度验收 → 请用户看 → 上线 → 删样张。

**工具**（在 `work/plant-kit/`，只在本地，每个文件开头写着用法）：`latin_check.py` 核对学名，`photos_find.py`、`photos_sheet.py`、`photos_apply.py` 找照片、挑照片、写进数据，`art.html` 手绘图总览，`page_check.js` 逐章检查地图页，`regress.js` 检查其他书没被影响。

**学名**：中文名在 GBIF 和 Wikidata 上都查一遍；只认得到属就写“属名 spp.”，不硬认种。

**手绘图**：
- 同一类共用一个底子，只改花色、叶形、花瓣数（`assets/plant-art.js` 里的 `rhodo`、`poppywort`、`cinquefoil`、`ash`）。已经有七十多种，新书先看有没有现成的。
- 每画一批就用 `art.html` 排在一起看。常见毛病：画出框；像别的东西（雪莲像小房子、球果像积木）；小图糊成一团。

**照片**：
- 只用 CC0 和 CC BY，只引用链接，不下载。花色和书里写的对不上就不用；写完检查每个链接都打得开。
- 写进数据文件要等没有子代理在写的时候：有一次 52 张照片被同时在合并的子代理盖掉了。

**别再踩的坑**：
- 审查改完以后，旧片段比数据文件旧，不能再 `merge`，否则会盖掉修改。
- 作者说明不能透露的植物生长地点，数据里不写，植物清单也不收。同行的朋友、作者的住处和家人，写得认不出来。
- 用内置浏览器跑检查前，先把面板显示出来；隐藏时页面动画极慢，会误报。

## 街区书怎么做（《漫步神保町》的经验）

**适合的书**：没有路线，写同一片街区在不同年代开过什么店、怎么搬、为什么聚在一起。主角是年代，不是路线。先出样张，用户点头后再改网站、写全书。

设计和全部字段见 `docs/superpowers/specs/2026-12-26-street-and-eras-design.md`；书里写了 `eras` 才启用，别的书不受影响。

**顺序**
1. 定年代：以书里有旧图的年份为主，没有图而正文讲得多的时期各补一个，最后加“今天”。
2. `tools/street_lines.py` 取街道线，用今天还在原地的店和路口做锚点，把旧图上的店按顺序排成招牌（`signs`）。书里的旧图只用店名和位置，不放原图。
3. 主会话写 `work/<id>/BRIEF.md`：年代编号管哪些年、旧町名今天在哪里、常用坐标、译本的错。每个子代理先读，每组审查出的问题也补进去。
4. 照“子代理分工”分组写、审查、改；每节写 `era`，`stops` 都不写 `mode`，地点用 `life`（一行一个年份）代替 `about`。
5. 全书检查，再跑 `work/jimbocho/reveal_check.js`（用法在文件开头）：逐节打开、逐张点卡片，看店在不在画面里、有没有被卡片挡住。

**别再踩的坑**
- 地点要在它第一次出现的那一节已经打开的年代里有招牌，否则点了没反应。
- 相邻两节讲的店容易串（第 68、69 节就混过），审查时逐店回原文核对属于哪一节。
- 译本的店名、人名、年份常有错，原书偶尔也和店史、校史对不上：查日文资料，以可靠来源为准。
- 搬家的虚线只凭 `moved`，确实搬过才写；位置是估算的，不能靠距离判断。
- `check_book.py --geocode` 对老店几乎没用（找到的都是几百公里外的同名店），只当参考。
- 手机上要专门看：沿街一排的标题会不会撑宽页面、小巷里的店会不会叠在一起、点开的店会不会被卡片挡住。

## 片段格式

```json
{
  "chapter": {
    "n": 16,
    "title": "山脉列车",
    "summary": "两三句本章概要。",
    "stops": [
      {"place": "lima"},
      {"place": "ticlio", "mode": "train"},
      {"place": "huancayo", "mode": "train"}
    ]
  },
  "places": {
    "huancayo": {
      "name": "万卡约", "name_original": "Huancayo", "country": "PE",
      "lat": -12.0651, "lng": -75.2049, "precision": "exact",
      "visits": [{"chapter": 16, "text": "书中经历，一到三句。"}],
      "about": "这是个什么地方，两到四句。",
      "then_now": "旅行当年与今天，一到三句。",
      "wiki": "https://zh.wikipedia.org/wiki/万卡约"
    },
    "lima": {"visits": [{"chapter": 16, "text": "已有地点只需给出本章的经历。"}]}
  },
  "plants": {"（只有写植物的书才有）": {"latin": "学名", "color": "blue"}},
  "countries": {
    "PE": {"name": "秘鲁", "overview": "…", "food": "…", "peoples": "…", "music": "…", "at_the_time": "…"}
  }
}
```

- `title` 不带“第几章”字样。
- `stops` 只列作者在本章实际到过的地方，按他沿路线实际经过的地理顺序排列，不按书里提到的先后（核对铁路或公路的真实走向）。书里写明他停靠、下车、换车、渡河或过夜的站都要收；夜里睡过去的、只是回忆或顺口提到的不收。
- `mode` 是从上一站（可以是上一章的最后一站）到这一站的交通方式，取值 `train`、`bus`、`car`、`boat`、`plane`、`walk`、`horse`（骑马或随马帮）。本章第一站和上一章最后一站是同一个地方，或者书里没说是怎么过去的，就不写 `mode`，也就不画线。
- 一个地点第一次出现的那一章必须写经历；之后再经过时，有值得记的事才写。
- 随笔性质的章节（风俗、节庆）也要至少一站：用这一章场景发生的地方，内容写在章节概要里。
- `countries` 只在某个国家第一次出现时给出；如果 `tools/country_bbox.json` 里还没有这个国家，要先补上（`[最小经度, 最小纬度, 最大经度, 最大纬度]`）。中文书的国家页写这本书涉及的那片地区（比如云南南部、傣族），不要写成泛泛的全国概况。
- 地点编号：用原文名或拼音转成小写字母、数字和连字符，比如 `la-paz`、`jianghong`；同一个地方在全书里只用一个编号。重名时加上国家或地区，比如 `san-jose-cr`。两个名字相近、但其实是两个地方的（比如江洪城和宣慰街），要用两个编号。
- 坐标保留四位小数：城市取市中心，车站、港口、遗址取它本身的位置，并用书里的距离和方向核对。位置明确的写 `exact`；书里说得模糊、或者查不到几公里以内的位置，才写 `approx`。拿不准时用 OpenStreetMap（Nominatim）核对。
- 译名怪的地名要多下功夫认：先推原文拼写，再查 OpenStreetMap 和网上资料（“维恰潘”是 Huichapan，“拉德莫克拉西亚”是 La Democracia，“普藤”是普文）。实在认不出的不要硬猜，在提交说明里列出来。
- `name` 用书里的写法，一字不改；省名、人名也和书一致。`name_original`：外文书写当地拼写；外文老书的译本写“原书拼写，今名”，比如 `Pitu，今碧土乡`；中文书写今名加拼音，比如 `景洪 Jinghong`。
- `wiki` 可以不写。写的话只写确认存在的条目，绝不凭记忆猜标题：很多城市名本身是消歧义页，要用带限定的标题，比如 `卡塔赫纳_(哥伦比亚)`。优先中文维基百科，没有中文条目就用英文的。写完跑 `tools/wikicheck.py`。

## 写作规则

- 全部用中文；地名写中文名，原文名或今名放在 `name_original` 里。
- 概要和经历都用自己的话写，不摘抄原文；只在必要时引用很短的词组，并加引号。
- 篇幅：章节概要两三句；经历一到三句；“这是个什么地方”两到四句；“旅行当年与今天”一到三句；国家页每个字段两到四句。
- 只收作者实际到过的地方；只是回忆或顺口提到的地方不收。
  - 例外（用户 2026 年 12 月定的，只限《茶马古道》）：这本书没有一条作者的旅行路线，地图画书里讲的古道本身（川藏、滇藏、青藏和出境各线），作者亲历的事写进相应地点并注明年份。同一段路只在第一次完整讲到的那一章画线，后面的章节只列站不画线；另起一条线时，起点那一站不写 `mode`。以后再遇到讲路线史而不是游记的书，先问用户怎么画。
- 书里有两条时间线时（作者的旅行和他追寻的历史）：路线只画作者自己走的；历史上的事写进他到过的地点，每一句都带年份，不能让“当天”“第二天”读成作者的事。整章没有作者现场时，用相关旧址做唯一一站。
- `then_now` 是必填的。村名认不出、没法对上今名时，写这一带今天属于哪个县乡、有什么公路，再说村名未能对上；不要每处都写“地图上没查到”。
- 普通受访者不写全名、出生年份和家事；以公职身份出现的人和历史人物可以写名字。
- 会随时间变化的事实要查证；查不到或者不确定的就写得含糊些，不要编造。
- 数据是中性的第三人称描述：不写“我”“据我所知”；不添书里没有的细节（时间、方向、动机、做了什么）。
- 观点和说法记在说话人名下：同车的乘客、当地人说的，就写“一位采咖啡工人说……”，不要算成作者的看法；作者的推测写成“据作者推测”。
- 区分“传闻”和“已经发生”，区分“又一次坐同一条线”和“同一班车”，区分农历、傣历和公历。这类细节在审查中最常出错。

## 网站

- **书架主页**：
  - 设计文档：`docs/superpowers/specs/2026-12-22-homepage-redesign-design.md`。
  - 界面文字在 `assets/home.js` 的 `TEXT` 字典里，`zh` 和 `en` 两份。中文副标题按意群写成数组，每段不跨行。
  - 改文案时，桌面、平板、手机都要看一遍断行：不能有孤字孤行，统计行的“/”不能落在行首或行尾。
- **菠萝旅行者**：
  - 原图是 `assets/pineapple-traveler.png`（1122×1402，不透明的米色背景）。网页只用派生图，派生图用 macOS 自带的 `sips` 生成：
    ```bash
    sips -s format jpeg -s formatOptions 82 -Z 750 assets/pineapple-traveler.png --out assets/pineapple-hero.jpg
    sips -c 760 760 --cropOffset 20 230 assets/pineapple-traveler.png --out /tmp/head.png && sips -Z 256 /tmp/head.png --out assets/pineapple-head.png
    sips -c 600 600 --cropOffset 140 300 assets/pineapple-traveler.png --out /tmp/face.png && sips -Z 64 /tmp/face.png --out assets/favicon-64.png
    ```
    32px 图标和 180px 的 `apple-touch-icon.png` 用同一张脸部裁图生成。
  - 首屏的明信片直接用图片自带的米色背景当卡片底色，所以不需要抠图。换图时保持同样的裁切思路即可。
  - 以后要用 AI 生成配图，最好在原图基础上做“编辑”。纯文字生成很难稳定画出同一个角色。
- **地图页的目录**：
  - 书有 `parts` 时按部折叠：默认只展开正在读的那一部，读进下一部时自动换；没读到的部只显示标题和章号，副标题读到了才出现（防剧透）。没有 `parts` 的书照旧一章一行。
  - 书名下的原书名和作者：作者名不拆行（`.orig-author`）。
  - 长章名在“：”“，”“——”和句中的“！”“？”后面断行（`assets/logic.js` 的 `titleChunks`），改章名或侧栏宽度后要看一遍断行。
- **地图上的地名**：
  - 放大到 6 级以上才显示，而且只显示互不遮挡的；其余的放大后出现，圆点始终都在、都能点。
  - 先后顺序在 `assets/logic.js` 的 `labelOrder`：大城市（`major`），正在看的章节的地点，去过的章数多的，书中先出现的。
  - 名字默认放在圆点右边；正在看的章节的地点，右边放不下时可以放左边（`assets/map-view.js` 的 `updateLabels`）。没有左边这一条，会有章节一个本章地名都不剩。
- **海拔剖面和植物**：
  - 剖面图在 `assets/panels.js` 的 `profile`：植被带名放左边，分界海拔放右边，都不和折线重叠；改尺寸后要量一遍文字重叠。
  - 手绘图在 `assets/plant-art.js`，只有写了 `plants` 的书才加载。画法和主页一样是 Riso 双色：深蓝线条，色块略微错开，米色底。加一种就在 `ART` 里加一个函数，键用书里的植物名；画之前先看实物照片（花瓣数、叶形、花朝哪边开），画完缩到 58 像素再看一眼。
  - 列表里的小图依次用：手绘图、照片、花色圆点。
- **去过很多次的地点**：经历超过 4 章、又正在看其中一章时，卡片只先显示这一章的经历，其余折叠成“另外 N 章的经历”，植物也把这一章的排在前面（`assets/logic.js` 的 `leadVisit`、`visiblePlants`）；没有打开章节时照旧全部列出。
- **底图**：简洁为 Esri 街道图（CARTO 现在需要 API key），地形为 OpenTopoMap，卫星为 Esri 影像，地址都在 `assets/map-view.js` 的 `BASEMAPS` 里。版权声明是底图服务的使用条件，任何布局都不能挡住它：地点卡片在各种宽度下都会自动停在它上方（`assets/app.js` 的 `keepAttributionVisible`）。
- **设计文档**：`docs/superpowers/specs/2026-12-20-book-travel-maps-design.md`，是整体设计和数据格式的来源。

## 验收与上线

1. **在分支上做**：`git checkout -b <分支>`，提交说明末尾按系统说明加 Co-Authored-By 一行。
2. **测试**：Python 和 JS 两套测试都要过；改了数据，就跑三项检查。
3. **浏览器验收**：用本地服务和内置浏览器，看这几项：
   - 宽度：1280、900、375（手机预设）；
   - 语言：中文和英文；
   - 防剧透：拖动阅读进度时，后面章节的内容不提前出现；
   - 第一次打开：先执行 `localStorage.removeItem('progress:<id>')` 再刷新，看选进度的提示，“我已读完”和“从头开始读”都点一遍（《漫步神保町》上线时，只有带着保存进度的人打得开）；
   - 卡片和国家页能正常打开；
   - 页面不能出现横向滚动条；
   - 控制台没有错误。
   用 `read_page` 和 `javascript_tool` 读取数据来确认，需要看视觉效果时再截图。
4. **上线**：
   - 先合并并推送：`git checkout main && git merge --ff-only <分支> && git push`，然后删除本地分支。
   - Pages 会自动构建，用下面的命令确认构建的是刚推送的提交：
     ```bash
     gh api repos/TIANSHUUU/book-travel-maps/pages/builds/latest --jq '.status + " " + .commit[0:7]'
     ```
   - 线上有大约 10 分钟缓存，构建完成后再访问线上地址确认一次。
5. **上线后清理样张**：做书过程中发给用户看的样张图（卡片对比、手绘图总览、手机和电脑样张等），用户拍板并且上线以后就删掉，不用再问。只删自己生成的样张；书的数据、脚本、网站用图不在其内。
6. **公开仓库要注意**：不要提交本机绝对路径、个人信息、密钥，也不要提交原文。

## 待办与已知问题

- 地图页英文版：界面文字约 40 条，中等偏小；内容翻译约十万字，工作量大，要另外评估。数据格式需要加英文字段。
- `extract_text.py` 还不支持只有新式目录文件（nav）、没有 NCX 目录的 EPUB 3：目前会明确报错。
- 《漫步神保町》：手机上有 8 节、电脑上有 3 节，个别地点离街区太远，刚打开时不在画面里（点名字会移过去）；手机上第 47 节刚打开时，本节两个地点的名字显示不出来。
- `tools/country_bbox.json` 没包括一些海岛（哥伦比亚的圣安德烈斯、巴西的费尔南多·迪诺罗尼亚等），用到时再补。
- 统计行的“/”是在页面加载、字体就绪和窗口变化时由脚本处理的，以后改统计行时要保留这几处调用。车票上的数字行不走这个脚本，它的“·”由 `assets/home.css` 的 `.ticket-nums` 处理。
