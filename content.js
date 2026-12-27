// Extracts page metadata and sends it to the background worker.
(() => {
  const meta = (...names) => {
    for (const n of names) {
      const el = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
      const v = el && el.content && el.content.trim();
      if (v) return v;
    }
    return "";
  };
  const abs = (u) => {
    try {
      return u ? new URL(u, location.href).href : "";
    } catch {
      return "";
    }
  };

  const send = () => {
    let video = abs(
      meta("og:video:url", "og:video:secure_url", "og:video", "twitter:player:stream")
    );
    if (!/\.(mp4|webm|ogg|mov)(\?|$)/i.test(video)) video = "";
    if (!video) {
      const v = document.querySelector("video");
      const src = v && (v.currentSrc || v.src);
      if (src && /^https?:/.test(src)) video = src;
    }
    let image = abs(meta("og:image", "og:image:url", "twitter:image", "twitter:image:src"));
    if (!image) {
      const big = [...document.images].find((i) => i.naturalWidth >= 300 && i.naturalHeight >= 150);
      if (big) image = big.src;
    }
    const icon = document.querySelector('link[rel~="icon"], link[rel="shortcut icon"]');
    chrome.runtime
      .sendMessage({
        type: "meta",
        title: document.title,
        description: meta("og:description", "description", "twitter:description"),
        image,
        video,
        favicon: abs(icon && icon.getAttribute("href")),
      })
      .catch(() => {});
  };

  send();
  // Re-send once after SPAs have had time to update their head.
  setTimeout(send, 3000);
})();
