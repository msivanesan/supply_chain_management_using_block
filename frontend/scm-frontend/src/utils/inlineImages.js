// src/utils/inlineImages.js
export async function inlineImages(containerEl) {
  // find <img> elements inside container
  const imgs = Array.from(containerEl.querySelectorAll("img"));
  await Promise.all(imgs.map(async (img) => {
    try {
      // skip if already data URL
      if (!img.src || img.src.startsWith("data:")) return;
      // fetch the image as blob
      const resp = await fetch(img.src, { mode: "cors" });
      if (!resp.ok) throw new Error("Failed fetch image");
      const blob = await resp.blob();
      // convert to data URL
      const reader = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      img.setAttribute("data-orig-src", img.src);
      img.src = reader;
    } catch (err) {
      // If we can't inline, leave the src as-is (html2canvas may taint canvas)
      console.warn("Could not inline image for PDF:", img.src, err);
    }
  }));
}
