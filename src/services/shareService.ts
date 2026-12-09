/**
 * Dịch vụ chia sẻ đa nền tảng cho MasterVoca:
 * - Di động: ưu tiên Web Share API kèm tệp ảnh PNG (`navigator.share({ files })`), rơi xuống chia sẻ liên kết.
 * - Máy tính: sao chép ảnh vào clipboard (`ClipboardItem`), rơi xuống sao chép văn bản + tải ảnh PNG nếu yêu cầu.
 */

export interface ShareCanvasOrLinkOptions {
  canvas?: HTMLCanvasElement | null;
  blob?: Blob | null;
  filename?: string;
  title: string;
  text: string;
  url: string;
  /** Nếu fallback trên desktop, tự động tải ảnh PNG xuống máy */
  downloadOnFallback?: boolean;
}

export type ShareMethod =
  | 'native-file'
  | 'native-link'
  | 'clipboard-image'
  | 'clipboard-text'
  | 'download'
  | 'cancelled'
  | 'failed';

export interface ShareResult {
  ok: boolean;
  method: ShareMethod;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'AbortError'
  );
}

/** Tải xuống một Blob ảnh/tệp về máy người dùng */
export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
}

/** Sao chép văn bản vào clipboard (có fallback `execCommand` cho trình duyệt cũ) */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // rơi xuống fallback textarea bên dưới
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

async function copyBlobImageToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
    return true;
  } catch {
    return false;
  }
}

/** Sao chép ảnh từ phần tử `<canvas>` vào clipboard dưới dạng PNG */
export async function copyCanvasImageToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  const blob = await canvasToPngBlob(canvas);
  if (!blob) return false;
  return copyBlobImageToClipboard(blob);
}

/**
 * Chia sẻ thẻ ảnh Canvas/Blob kèm đường dẫn thách đấu, tự chọn phương thức tốt nhất theo thiết bị.
 */
export async function shareCanvasOrLink(options: ShareCanvasOrLinkOptions): Promise<ShareResult> {
  const {
    canvas,
    blob: providedBlob,
    filename = 'mastervoca-challenge.png',
    title,
    text,
    url,
    downloadOnFallback = false,
  } = options;

  const blob = providedBlob ?? (canvas ? await canvasToPngBlob(canvas) : null);

  // 1. Ưu tiên Web Share API kèm File PNG (iOS / Android)
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([blob], filename, { type: 'image/png' });
    const canShareFile =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

    if (canShareFile) {
      try {
        await navigator.share({ files: [file], title, text, url });
        return { ok: true, method: 'native-file' };
      } catch (err) {
        if (isAbortError(err)) return { ok: false, method: 'cancelled' };
        // Thử tiếp chia sẻ link thuần bên dưới
      }
    }
  }

  // 2. Fallback Web Share API dạng liên kết + nội dung
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { ok: true, method: 'native-link' };
    } catch (err) {
      if (isAbortError(err)) return { ok: false, method: 'cancelled' };
    }
  }

  // 3. Desktop fallback: sao chép ảnh vào clipboard
  if (blob) {
    const copiedImg = await copyBlobImageToClipboard(blob);
    if (downloadOnFallback) {
      downloadBlob(blob, filename);
    }
    if (copiedImg) {
      return { ok: true, method: 'clipboard-image' };
    }
  }

  // 4. Fallback sao chép lời mời + đường dẫn
  const shareText = text.includes(url) ? text : `${text}\n${url}`;
  const copiedText = await copyTextToClipboard(shareText);
  if (blob && downloadOnFallback) {
    downloadBlob(blob, filename);
    return { ok: true, method: copiedText ? 'clipboard-text' : 'download' };
  }
  if (copiedText) {
    return { ok: true, method: 'clipboard-text' };
  }

  if (blob) {
    downloadBlob(blob, filename);
    return { ok: true, method: 'download' };
  }

  return { ok: false, method: 'failed' };
}
