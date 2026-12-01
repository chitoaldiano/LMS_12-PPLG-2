// lib/downloadFile.ts
// Helper client untuk mengunduh file biner (.xlsx / .docx) melalui fetch -> blob -> <a download>.

export async function unduhFileDariApi(url: string, fallbackFilename: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    let message = `Gagal mengunduh file (status ${res.status}).`;
    try {
      const data = await res.json();
      if (data && typeof data.message === "string" && data.message) {
        message = data.message;
      }
    } catch {
      // Abaikan jika respons bukan JSON
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  const filename = match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
