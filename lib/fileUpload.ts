// lib/fileUpload.ts
// Helper klien untuk membaca PDF, mengompresi foto/gambar galeri agar muat batas payload Vercel & MongoDB,
// serta membuka lampiran data URL di tab baru tanpa diblokir browser.

export const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3MB (~4MB base64 JSON, aman di batas 4.5MB Vercel)
export const MAX_TUGAS_GURU_PDF_BYTES = 10 * 1024 * 1024; // 10MB maksimal lampiran tugas guru
export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB sebelum kompresi di browser

export function bacaFileSebagaiDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca file"));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  });
}

export async function unggahFileKeGridFS(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/files", {
    method: "POST",
    body: fd,
  });
  const result = await res.json();
  if (!res.ok || !result?.success || !result?.data?.url) {
    throw new Error(result?.message || "Gagal mengunggah file ke server");
  }
  return result.data.url as string;
}

export async function bacaPdfKeDataUrl(
  file: File,
  maxBytes: number = MAX_PDF_BYTES
): Promise<string> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    throw new Error("File harus berformat PDF");
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`Ukuran PDF maksimal ${maxMb}MB agar bisa diunggah dengan lancar`);
  }
  try {
    return await unggahFileKeGridFS(file);
  } catch {
    return bacaFileSebagaiDataUrl(file);
  }
}

/**
 * Mengompresi gambar (dari kamera atau galeri HP/laptop) menjadi JPEG maksimal 1600px
 * sehingga ukuran unggahan tetap ringan (~200-450KB).
 */
export async function kompresGambarKeDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<string> {
  const isImage =
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
  if (!isImage) {
    throw new Error("File harus berupa foto atau gambar (JPG, PNG, WEBP)");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Ukuran foto terlalu besar (maksimal 15MB sebelum kompresi)");
  }

  const rawDataUrl = await bacaFileSebagaiDataUrl(file);
  // Jika sudah kecil (< 350KB) dan berformat umum, langsung pakai
  if (file.size <= 350 * 1024 && /^data:image\/(jpeg|jpg|png|webp)/i.test(rawDataUrl)) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/jpeg", quality);
        resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Membuka file URL (baik tautan http/https maupun data: URL) di tab baru.
 * Data URL dikonversi ke Blob URL agar tidak diblokir kebijakan navigasi browser modern.
 */
export function bukaLampiranDataUrl(fileUrl: string): void {
  if (!fileUrl) return;
  if (!fileUrl.startsWith("data:")) {
    window.open(fileUrl, "_blank", "noopener,noreferrer");
    return;
  }

  try {
    const [header, base64] = fileUrl.split(",");
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);
    window.open(blobUrl, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch {
    window.open(fileUrl, "_blank", "noopener,noreferrer");
  }
}
