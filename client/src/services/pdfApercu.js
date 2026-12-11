import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function creerApercuPdf(url, largeurMax = 360) {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
  const chargement = pdfjsLib.getDocument({ url });

  try {
    const documentPdf = await chargement.promise;
    const page = await documentPdf.getPage(1);
    const viewportInitiale = page.getViewport({ scale: 1 });
    const echelle = Math.min(1.5, largeurMax / viewportInitiale.width);
    const viewport = page.getViewport({ scale: echelle });
    const canvas = document.createElement("canvas");
    const contexte = canvas.getContext("2d", { alpha: false });
    if (!contexte) throw new Error("Le navigateur ne peut pas afficher l’aperçu PDF.");

    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvasContext: contexte, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    await chargement.destroy();
  }
}

