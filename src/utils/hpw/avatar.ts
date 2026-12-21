export function imageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length >= 24 && bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10')
    return { width: view.getUint32(16), height: view.getUint32(20) }
  if (
    bytes.length >= 30 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    const type = String.fromCharCode(...bytes.slice(12, 16))
    if (type === 'VP8X')
      return {
        width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
        height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
      }
    if (type === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a)
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
    if (type === 'VP8L' && bytes[20] === 0x2f) {
      const packed = view.getUint32(21, true)
      return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 }
    }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2
    while (pos + 4 <= bytes.length) {
      if (bytes[pos++] !== 0xff) return null
      while (bytes[pos] === 0xff) pos++
      const marker = bytes[pos++]
      if (marker === 0xd9 || marker === 0xda) break
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue
      if (pos + 2 > bytes.length) return null
      const length = view.getUint16(pos)
      if (length < 2 || pos + length > bytes.length) return null
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) &&
        length >= 7
      )
        return { width: view.getUint16(pos + 5), height: view.getUint16(pos + 3) }
      pos += length
    }
  }
  return null
}
export function cropRect(width: number, height: number, zoom: number, x: number, y: number) {
  const side = Math.min(width, height) / Math.max(1, Math.min(3, zoom))
  return {
    x: ((width - side) * Math.max(0, Math.min(100, x))) / 100,
    y: ((height - side) * Math.max(0, Math.min(100, y))) / 100,
    side,
  }
}
