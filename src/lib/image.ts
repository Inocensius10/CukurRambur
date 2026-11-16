/** Utilitas gambar: kompres, muat, dan konversi. */

export const MAX_IMAGE_SIZE = 1080
export const JPEG_QUALITY = 0.85

export interface CompressedImage {
  blob: Blob
  url: string // object URL (panggil URL.revokeObjectURL bila sudah tidak dipakai)
  width: number
  height: number
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = JPEG_QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal memproses gambar.'))), 'image/jpeg', quality),
  )
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Gambar tidak dapat dibaca. Gunakan format JPG atau PNG.'))
    img.src = src
  })
}

async function decode(source: Blob): Promise<{ draw: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  // createImageBitmap menerapkan orientasi EXIF (foto HP tidak terbalik)
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(source, { imageOrientation: 'from-image' })
      return { draw: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() }
    } catch {
      /* fallback ke <img> */
    }
  }
  const url = URL.createObjectURL(source)
  try {
    const img = await loadImage(url)
    return { draw: img, width: img.naturalWidth, height: img.naturalHeight, cleanup: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

/** Kompres gambar ke sisi terpanjang maks 1080px, JPEG kualitas 0.85. */
export async function compressImage(
  source: Blob | HTMLCanvasElement,
  maxSize = MAX_IMAGE_SIZE,
  quality = JPEG_QUALITY,
): Promise<CompressedImage> {
  let draw: CanvasImageSource
  let width: number
  let height: number
  let cleanup = () => {}
  if (source instanceof HTMLCanvasElement) {
    draw = source
    width = source.width
    height = source.height
  } else {
    if (source.type && !source.type.startsWith('image/')) throw new Error('File harus berupa gambar (JPG/PNG).')
    ;({ draw, width, height, cleanup } = await decode(source))
  }
  if (!width || !height) throw new Error('Ukuran gambar tidak valid.')
  const scale = Math.min(1, maxSize / Math.max(width, height))
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Browser tidak mendukung canvas.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(draw, 0, 0, w, h)
  cleanup()
  const blob = await canvasToBlob(canvas, quality)
  return { blob, url: URL.createObjectURL(blob), width: w, height: h }
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}
