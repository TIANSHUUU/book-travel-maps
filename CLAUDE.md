# 读书地图

把游记和地理书里作者走过的路线做成交互地图。设计文档：`docs/superpowers/specs/2026-12-20-book-travel-maps-design.md`；实施计划：`docs/superpowers/plans/2026-12-21-book-travel-maps.md`。

## 打开和测试

- 直接双击 `index.html` 即可使用。
- 需要本地服务时（比如在内置浏览器里调试），在终端里运行 `python3 -m http.server 8765 --bind 127.0.0.1`，再打开 http://localhost:8765/ 。`.claude/launch.json` 里的 `maps` 配置用不了：macOS 不允许由 App 启动的 Python 读取“文稿”文件夹。内置浏览器直接打开 file:// 页面时也不会执行页面脚本，所以调试要走 http。
- 底图：简洁为 Esri 街道图（CARTO 现在需要 API key），地形为 OpenTopoMap，卫星为 Esri 影像；地址都在 `assets/map-view.js` 开头的 `BASEMAPS` 里。
- Python 测试：`python3 -m unittest discover -s tests/tools -v`
- JS 测试：`node --test tests/js/logic.test.js`
- 示例书 `book.html?book=demo-trip` 不在书架上，开发和测试用，不要删

## 加一本书

1. 抽原文：`python3 tools/extract_text.py <书的路径> <id>`，生成 `work/<id>/secNN.txt` 和 `toc.txt`。先看 `toc.txt`，弄清每一节对应哪一章。文章可以把正文存成 `.txt` 再抽取。
   扫描版 PDF（`extract_text.py` 会报“no text layer”）改走文字识别，用的是 macOS 自带的 Vision，在本机运行，不上传：
   - `python3 tools/ocr_pdf.py ocr <书.pdf> <id>`：分 4 路渲染和识别，写出 `work/<id>/ocr/p-NNN.txt`，中断后再运行会接着做。276 页大约几分钟，放到后台跑。
   - 从识别结果里找到目录页，算出“PDF 页码 = 印刷页码 + 偏移”，写 `work/<id>/sections.tsv`（每行“PDF 起始页<TAB>章名”），再核对每章起始页的第一行确实是章名。
   - `python3 tools/ocr_pdf.py split <id> work/<id>/sections.tsv`：生成和上面一样的 `secNN.txt`、`toc.txt`。
   - 识别结果有错字（“一”和“十”、破折号认成“一一”、生僻地名），读的时候要结合上下文判断，地名尤其要核对。
2. 建数据文件：`python3 tools/book_data.py new books/<id>.js --id <id> --title <中文书名> --author <作者> --year <旅行年份> --original-title <原书名> --author-original <作者原名>`。旅行年份要从书里核实。
3. 一章一章地做，步骤见下面的“加一章”。
4. 前两章做完后，在 `books/catalog.js` 里加一条：`{"id": ..., "title": ..., "original_title": ..., "author": ..., "travel_year": ..., "region": "地区，用顿号隔开"}`。主页是中英双语的车票卡片，再补上英文字段：`title_en`、`author_en`、`region_en`（中文书可加拼音 `subtitle_en`），以及车票上的起止地名 `from`、`to`、`from_en`、`to_en`。章数、地点数、公里数和路线轮廓由主页从数据文件自动算出，不用手写。
5. 全部章节做完后运行 `python3 tools/check_book.py books/<id>.js --geocode`（每个地点大约一秒，放到后台跑），逐条处理警告。
6. 在内置浏览器里检查，提交，然后 `git push`。

## 加一章

1. 读完 `work/<id>/secNN.txt` 全文。
2. 写片段 `work/<id>/fragments/chNN.json`，格式见下面。
3. “旅行当年与今天”和国家页里会随时间变化的事实（铁路是否还在运营、人口、政体等），先用 WebSearch 查证再写。
4. 合并：`python3 tools/book_data.py merge books/<id>.js work/<id>/fragments/chNN.json`
5. 检查，三项都要过：
   - `python3 tools/check_book.py books/<id>.js`：0 个错误，警告逐条看过；
   - `python3 tools/copycheck.py books/<id>.js`：0 个字段（找和原文连续 12 个字以上相同的地方，章名和地名默认不算）；
   - `python3 tools/wikicheck.py books/<id>.js`：0 个问题（要联网；查条目是否存在、是不是消歧义页）。
6. 每做完一组章节，最好另请一个子代理对照原文审查一遍：路线顺序、漏掉的站、坐标、措辞是否忠实、“今天”的说法是否属实。这一步在《老巴塔哥尼亚快车》里每组都查出过问题。
7. 每做完一组章节就提交一次（`work/` 不提交）。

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
  "countries": {
    "PE": {"name": "秘鲁", "overview": "…", "food": "…", "peoples": "…", "music": "…", "at_the_time": "…"}
  }
}
```

- `title` 不带“第几章”字样。
- `stops` 只列作者在本章实际到过的地方，按他沿路线实际经过的地理顺序排列，不按书里提到的先后（核对铁路或公路的真实走向）。书里写明他停靠、下车、换车或过夜的站都要收；夜里睡过去的、只是顺口提到的不收。`mode` 是从上一站（可以是上一章的最后一站）到这一站的交通方式，取值 `train`、`bus`、`car`、`boat`、`plane`、`walk`、`horse`（骑马或随马帮）。本章第一站和上一章最后一站是同一个地方，或者不知道是怎么过去的，就不写 `mode`，也就不画线。
- 一个地点第一次出现的那一章必须写经历；之后再经过时，有值得记的事才写。
- `countries` 只在某个国家第一次出现时给出；如果 `tools/country_bbox.json` 里还没有这个国家，要先补上（`[最小经度, 最小纬度, 最大经度, 最大纬度]`）。
- 地点编号：用原文名转成小写字母、数字和连字符，比如 `la-paz`、`huancayo`；同一个地方在全书里只用一个编号。重名时加上国家或地区，比如 `san-jose-cr`。
- 坐标保留四位小数：城市取市中心，车站或港口取它本身的位置。位置明确的城镇、车站写 `exact`；书里说得模糊、或者查不到几公里以内的位置，才写 `approx`。拿不准时用 OpenStreetMap（Nominatim）核对。
- 译名怪的地名要多下功夫认：先推原文拼写，再查 OpenStreetMap 和网上资料（“维恰潘”是 Huichapan，“拉德莫克拉西亚”是 La Democracia）。实在认不出的不要硬猜，在提交说明里列出来。
- `name` 用译本里的写法，一字不改；省名、人名也和译本一致。
- `wiki` 可以不写。写的话只写确认存在的条目，绝不凭记忆猜标题：很多城市名本身是消歧义页，要用带限定的标题，比如 `卡塔赫纳_(哥伦比亚)`。优先中文维基百科，没有中文条目就用英文的。写完跑 `tools/wikicheck.py`。

## 写作规则

- 全部用中文；地名写中文名，原文名放在 `name_original` 里。
- 概要和经历都用自己的话写，不摘抄原文；只在必要时引用很短的词组，并加引号。
- 篇幅：章节概要两三句；经历一到三句；“这是个什么地方”两到四句；“旅行当年与今天”一到三句；国家页每个字段两到四句。
- 只收作者实际到过的地方；只是回忆或顺口提到的地方不收。
- 会随时间变化的事实要查证；查不到或者不确定的就写得含糊些，不要编造。
- 数据是中性的第三人称描述：不写“我”“据我所知”；不添书里没有的细节（时间、动机、做了什么）。
- 观点和说法记在说话人名下：同车的乘客、当地人说的，就写“一位采咖啡工人说……”，不要算成作者的看法。
- 区分“传闻”和“已经发生”，区分“又一次坐同一条线”和“同一班车”，这类细节在审查中最常出错。

## 注意

- `work/` 里有书的原文，已写进 `.gitignore`，不要提交，也不要部署。
- `books/*.js` 里赋值号右边必须是严格的 JSON。尽量用 `tools/book_data.py merge` 修改，不要手改。
- 地点在页面上可以从两处打开：地图上的圆点，以及选中章节后出现的地点按钮。
