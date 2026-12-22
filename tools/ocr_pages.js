// Recognise Chinese text in page images with macOS's built-in Vision framework.
//
// Usage: osascript -l JavaScript tools/ocr_pages.js <out-dir> <image> [<image> ...]
//
// For each image writes <out-dir>/<image name without extension>.txt, one
// recognised line per line, top to bottom. Runs locally (JavaScript for
// Automation, no compiling); nothing is uploaded. Returns one line per page:
// "ok <name> <characters>" or "failed <name>".
ObjC.import('Foundation');
ObjC.import('Vision');

function run(argv) {
  if (argv.length < 2) return 'usage: osascript -l JavaScript ocr_pages.js <out-dir> <image>...';
  const outDir = argv[0];
  $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(outDir, true, $(), null);
  const log = [];
  argv.slice(1).forEach(function (path) {
    const url = $.NSURL.fileURLWithPath(path);
    const name = ObjC.unwrap(url.lastPathComponent.stringByDeletingPathExtension);
    const request = $.VNRecognizeTextRequest.alloc.init;
    request.recognitionLevel = 0; // VNRequestTextRecognitionLevelAccurate
    request.recognitionLanguages = $(['zh-Hans', 'en-US']);
    request.usesLanguageCorrection = true;
    const handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $({}));
    if (!handler.performRequestsError($([request]), null)) {
      log.push('failed ' + name);
      return;
    }
    const results = request.results;
    const items = [];
    for (let i = 0; i < results.count; i++) {
      const obs = results.objectAtIndex(i);
      const box = obs.boundingBox;
      items.push({
        y: box.origin.y + box.size.height / 2,
        x: box.origin.x,
        text: ObjC.unwrap(obs.topCandidates(1).objectAtIndex(0).string)
      });
    }
    // Vision's origin is the bottom left: sort top to bottom, then left to right.
    items.sort(function (a, b) { return Math.abs(a.y - b.y) > 0.01 ? b.y - a.y : a.x - b.x; });
    const text = items.map(function (it) { return it.text; }).join('\n') + '\n';
    $(text).writeToFileAtomicallyEncodingError(outDir + '/' + name + '.txt', true, $.NSUTF8StringEncoding, null);
    log.push('ok ' + name + ' ' + text.length);
  });
  return log.join('\n');
}
