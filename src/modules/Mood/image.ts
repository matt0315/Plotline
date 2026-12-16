/** Shrink a photo so a board of them stays light enough to save with the event. */
const MAX = 720
const MAX_CHARS = 180_000

export const shrink = async (file: Blob): Promise<{ image: string; w: number; h: number }> => {
  const bmp = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  let k = Math.min(1, MAX / Math.max(bmp.width, bmp.height))
  let q = 0.76
  for (;;) {
    const w = Math.max(1, Math.round(bmp.width * k))
    const h = Math.max(1, Math.round(bmp.height * k))
    canvas.width = w
    canvas.height = h
    const c = canvas.getContext('2d')!
    // Transparent PNGs would otherwise turn black.
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, h)
    c.drawImage(bmp, 0, 0, w, h)
    const image = canvas.toDataURL('image/jpeg', q)
    if (image.length <= MAX_CHARS || k < 0.2) {
      bmp.close()
      return { image, w, h }
    }
    k *= 0.85
    q = Math.max(0.6, q - 0.05)
  }
}

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** The main colours in a picture: common ones first, skipping any too close to one already picked. */
export const colorsIn = async (src: string, count = 5): Promise<string[]> => {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, 64, 64)
  const { data } = x.getImageData(0, 0, 64, 64)
  const bins = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < data.length; i += 4) {
    const k = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5)
    const b = bins.get(k) ?? [0, 0, 0, 0]
    b[0] += data[i]
    b[1] += data[i + 1]
    b[2] += data[i + 2]
    b[3]++
    bins.set(k, b)
  }
  const avg = [...bins.values()].map(([r, g, b, n]) => {
    const c = [r / n, g / n, b / n] as const
    const sat = Math.max(...c) - Math.min(...c)
    // A small splash of real colour says more about a photo than a big grey wall.
    return { c, score: n * (1 + sat / 64) }
  })
  const out: (readonly [number, number, number])[] = []
  for (const gap of [70, 40]) {
    for (const { c } of avg.sort((a, b) => b.score - a.score)) {
      if (out.length >= count) break
      if (out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > gap)) out.push(c)
    }
  }
  return out.map((c) => hex(...c))
}
