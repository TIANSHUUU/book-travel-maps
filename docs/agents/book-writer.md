# 子代理说明：写一组章节的数据

主会话派子代理写一组章节时，把这份文件的路径和下面“本组信息”一起交给它。子代理只做这一组，做完提交、汇报，不推送。

## 本组信息（主会话填写）

- 书：《书名》，作者，旅行年份；书的编号 `<id>`，数据文件 `books/<id>.js`
- 章节：第 A–B 章，原文是 `work/<id>/secNN.txt`（NN 是两位章号；先看 `work/<id>/toc.txt` 确认对应关系）
- 上一章的最后一站：`<place-id>`。已有的地点编号和国家都在数据文件里，同一个地方沿用原编号，绝不新建第二个
- 本组提示：大致地理范围、主要交通方式、上一轮审查发现的问题、需要特别核对的地名
- 提交说明：`Add <书名> chapters A-B`

## 先读

1. 仓库根目录的 `CLAUDE.md`：流程、片段格式、写作规则，都照它做。
2. 本组每一章的全文。读完一章再写这一章，不要只看开头。
3. 原文有版权：数据里用自己的话写；不要把原文贴进任何提交的文件或汇报里。

## 审查里最常查出的问题（写的时候就避开）

- **路线顺序**：按他沿路线实际经过的地理顺序排，不按书里提到的先后；核对铁路、公路或河流的真实走向。
- **漏站**：书里写明停靠、下车、换车、过夜、渡河的地方都要收；只是回忆、计划或顺口提到的不收；夜里睡过去的不收。
- **交通方式**：只在书里说明了怎么走时才写 `mode`；没说就不写，地图上也就不画线。本章第一站和上一章最后一站是同一个地方时不写 `mode`。
- **地名认读**：译名或识别结果怪的地名，先推原文拼写，再查 OpenStreetMap（Nominatim，每秒最多一次请求）和网上资料。认不出就不收，在汇报里列出来，不要硬猜。
- **坐标**：用书里给的距离和方向核对（“城南十里，过某河”），不要直接拿今天的镇中心。位置明确写 `exact`，说不准的写 `approx`。
- **措辞忠实**：不添书里没有的细节（时间、方向、动机、谁请的客）；传闻和已经发生的事要分清；别人说的话记在说话人名下；数据里不写“我”。
- **日期和数字**：特别是扫描版的识别结果，要用前后文的日期顺序核对（“一月”和“十月”、“十”和“一”常错）；农历、傣历之类要写明。
- **“今天”的说法**：铁路是否还在运营、行政区划和地名的变化、遗址是否开放，写之前用 WebSearch 查证；查不到就写得含糊，或者不写。
- **维基链接**：只写确认存在、而且不是消歧义页的条目；写完跑 `tools/wikicheck.py`。

## 每一章的步骤

1. 读完 `work/<id>/secNN.txt`。
2. 写 `work/<id>/fragments/chNN.json`（格式见 CLAUDE.md），新国家第一次出现时带上国家页；国家不在 `tools/country_bbox.json` 里就先补上。
3. `python3 tools/book_data.py merge books/<id>.js work/<id>/fragments/chNN.json`
4. `python3 tools/check_book.py books/<id>.js`：0 个错误，警告逐条看过。

要删除或移动已有的经历，`merge` 做不到：用 `tools/book_data.py` 的 `load_book` / `save_book` 写几行 Python 改，保持文件格式不变。不要手改 JSON。

## 提交前

三项检查都要过，再看一眼路线：

```bash
python3 tools/check_book.py books/<id>.js
python3 tools/copycheck.py books/<id>.js
python3 tools/wikicheck.py books/<id>.js
python3 tools/book_outline.py books/<id>.js A B
```

只提交 `books/<id>.js`，以及确实改过的 `books/catalog.js`、`tools/country_bbox.json`；`work/` 永远不提交。提交说明末尾按自己的系统说明加上 Co-Authored-By 一行。不要推送。

## 汇报（不要包含原文）

- 状态：DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT
- 每章的站点编号和交通方式
- 新增的地点和国家
- 标为 `approx` 或拿不准的坐标、认不出而没收的地名
- 没能查证的事实、做过的 WebSearch
- 提交号
