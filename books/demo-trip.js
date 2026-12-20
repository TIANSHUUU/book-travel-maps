window.BOOK_DATA = window.BOOK_DATA || {};
window.BOOK_DATA["demo-trip"] = {
  "id": "demo-trip",
  "title": "示例：安第斯山之旅",
  "original_title": "Demo trip",
  "author": "示例作者",
  "author_original": "",
  "travel_year": 1978,
  "chapters": [
    {"n": 1, "title": "利马到万卡约", "summary": "示例数据：从利马坐火车翻过安第斯山，到达万卡约。", "stops": [
      {"place": "lima"}, {"place": "ticlio", "mode": "train"}, {"place": "huancayo", "mode": "train"}]},
    {"n": 2, "title": "回到利马，飞往库斯科", "summary": "示例数据：坐火车回利马，飞到库斯科，再坐火车去马丘比丘。", "stops": [
      {"place": "lima", "mode": "train"}, {"place": "cusco", "mode": "plane"}, {"place": "machu-picchu", "mode": "train"}]},
    {"n": 3, "title": "去拉巴斯", "summary": "示例数据：从库斯科坐火车到普诺，坐船过的的喀喀湖到拉巴斯。", "stops": [
      {"place": "cusco", "mode": "train"}, {"place": "puno", "mode": "train"}, {"place": "la-paz", "mode": "boat"}]}
  ],
  "places": {
    "lima": {"name": "利马", "name_original": "Lima", "country": "PE", "lat": -12.0464, "lng": -77.0428, "precision": "exact",
      "visits": [{"chapter": 1, "text": "示例数据：从这里出发。"}, {"chapter": 2, "text": "示例数据：第二章回到这里。"}],
      "about": "示例数据：秘鲁首都。", "then_now": "示例数据：今昔对比。"},
    "ticlio": {"name": "蒂克里奥", "name_original": "Ticlio", "country": "PE", "lat": -11.5945, "lng": -76.1922, "precision": "approx",
      "visits": [{"chapter": 1, "text": "示例数据：翻越垭口。"}],
      "about": "示例数据：安第斯山的高山垭口。", "then_now": "示例数据：今昔对比。"},
    "huancayo": {"name": "万卡约", "name_original": "Huancayo", "country": "PE", "lat": -12.0651, "lng": -75.2049, "precision": "exact",
      "visits": [{"chapter": 1, "text": "示例数据：山中铁路的终点。"}],
      "about": "示例数据：曼塔罗河谷的中心城市。", "then_now": "示例数据：今昔对比。"},
    "cusco": {"name": "库斯科", "name_original": "Cusco", "country": "PE", "lat": -13.532, "lng": -71.9675, "precision": "exact",
      "visits": [{"chapter": 2, "text": "示例数据：飞到这里。"}, {"chapter": 3, "text": "示例数据：从这里继续南下。"}],
      "about": "示例数据：印加帝国的旧都。", "then_now": "示例数据：今昔对比。"},
    "machu-picchu": {"name": "马丘比丘", "name_original": "Machu Picchu", "country": "PE", "lat": -13.1631, "lng": -72.545, "precision": "exact",
      "visits": [{"chapter": 2, "text": "示例数据：参观遗址。"}],
      "about": "示例数据：山脊上的印加遗址。", "then_now": "示例数据：今昔对比。"},
    "puno": {"name": "普诺", "name_original": "Puno", "country": "PE", "lat": -15.8402, "lng": -70.0219, "precision": "exact",
      "visits": [{"chapter": 3, "text": "示例数据：湖边小城。"}],
      "about": "示例数据：的的喀喀湖西岸的城市。", "then_now": "示例数据：今昔对比。"},
    "la-paz": {"name": "拉巴斯", "name_original": "La Paz", "country": "BO", "lat": -16.4897, "lng": -68.1193, "precision": "exact",
      "visits": [{"chapter": 3, "text": "示例数据：到达玻利维亚。"}],
      "about": "示例数据：玻利维亚的政府所在地。", "then_now": "示例数据：今昔对比。"}
  },
  "countries": {
    "PE": {"name": "秘鲁", "overview": "示例数据：概况。", "food": "示例数据：饮食。", "peoples": "示例数据：民族与语言。",
      "music": "示例数据：音乐与节庆。", "at_the_time": "示例数据：当年的时局。"},
    "BO": {"name": "玻利维亚", "overview": "示例数据：概况。", "food": "示例数据：饮食。", "peoples": "示例数据：民族与语言。",
      "music": "示例数据：音乐与节庆。", "at_the_time": "示例数据：当年的时局。"}
  }
};
