(function (root) {
  var MAX_FILE_BYTES = 40 * 1024 * 1024;
  var PHOTO_EDGE = 3200;
  var PHOTO_QUALITY = 0.92;

  function looksLikeVideo(file) {
    var type = String(file.type || "").toLowerCase();
    var name = String(file.name || "").toLowerCase();
    return type.indexOf("video/") === 0 || /\.(mp4|mov|webm|m4v)$/.test(name);
  }

  function isAppleTouch() {
    var ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function shrinkPhoto(file) {
    var type = String(file.type || "");
    if (type !== "image/jpeg" && type !== "image/webp") return Promise.resolve(file);
    if (typeof createImageBitmap !== "function") return Promise.resolve(file);
    // Decoding a full iPhone photo on the page freezes the photo checkmarks
    // when another download is already in memory. The server still keeps the
    // same 3200-pixel JPEG quality.
    if (isAppleTouch()) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bitmap) {
      var edge = Math.max(bitmap.width, bitmap.height);
      var alreadyClear = edge <= PHOTO_EDGE && type === "image/jpeg" && file.size <= 8 * 1024 * 1024;
      if (alreadyClear) {
        if (bitmap.close) bitmap.close();
        return file;
      }
      var scale = Math.min(1, PHOTO_EDGE / Math.max(edge, 1));
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (bitmap.close) bitmap.close();
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          var name = String(file.name || "photo").replace(/\.[^.]+$/, "") + ".jpg";
          resolve(new File([blob], name, { type: "image/jpeg", lastModified: Date.now() }));
        }, "image/jpeg", PHOTO_QUALITY);
      });
    }).catch(function () { return file; });
  }

  function prepareShareFile(file) {
    if (!file) return Promise.resolve(file);
    if (looksLikeVideo(file)) {
      return Promise.reject(new Error("Guests can share photos only. Please choose a photo."));
    }
    if (file.size > MAX_FILE_BYTES) {
      return Promise.reject(new Error("That photo is too large for this site. Please use a photo under 40 MB."));
    }
    if (String(file.type || "").indexOf("image/") === 0) return shrinkPhoto(file);
    return Promise.resolve(file);
  }

  root.prepareShareFile = prepareShareFile;
})(window);
