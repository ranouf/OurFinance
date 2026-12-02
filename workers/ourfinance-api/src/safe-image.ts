/** Only image structure needed by the receipt contract is accepted; metadata is never forwarded. */
export function validateSafeImage(bytes: Uint8Array, format: 'png' | 'jpg'): void {
  if (format === 'png') validatePng(bytes);
  else validateJpeg(bytes);
}

function invalid(): never { throw new Error('Structure d’image ou métadonnées interdites'); }

function uint32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] * 0x1000000 + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
}

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function validatePng(bytes: Uint8Array): void {
  if (bytes.length < 8 || ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) invalid();
  let offset = 8;
  let seenHeader = false;
  let seenData = false;
  let seenEnd = false;
  let dataClosed = false;
  let seenPalette = false;
  let seenTransparency = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) invalid();
    const length = uint32(bytes, offset);
    const end = offset + 12 + length;
    if (!Number.isSafeInteger(end) || end > bytes.length) invalid();
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (!['IHDR', 'PLTE', 'IDAT', 'tRNS', 'IEND'].includes(type)) invalid();
    if (crc32(bytes, offset + 4, offset + 8 + length) !== uint32(bytes, offset + 8 + length)) invalid();
    if (!seenHeader && (type !== 'IHDR' || length !== 13)) invalid();
    if (type === 'IHDR') {
      if (seenHeader || uint32(bytes, offset + 8) === 0 || uint32(bytes, offset + 12) === 0 || bytes[offset + 18] !== 0 || bytes[offset + 19] !== 0 || bytes[offset + 20] > 1) invalid();
      seenHeader = true;
    } else if (type === 'PLTE') {
      if (seenPalette || seenData || length === 0 || length > 768 || length % 3 !== 0) invalid();
      seenPalette = true;
    } else if (type === 'tRNS') {
      if (seenTransparency || seenData || length === 0) invalid();
      seenTransparency = true;
    } else if (type === 'IDAT') {
      if (dataClosed || length === 0) invalid();
      seenData = true;
    } else if (type === 'IEND') {
      if (!seenData || seenEnd || length !== 0 || end !== bytes.length) invalid();
      seenEnd = true;
    }
    if (seenData && type !== 'IDAT') dataClosed = true;
    offset = end;
  }
  if (!seenHeader || !seenData || !seenEnd) invalid();
}

function validateJpeg(bytes: Uint8Array): void {
  if (bytes.length < 8 || bytes[0] !== 0xff || bytes[1] !== 0xd8) invalid();
  let offset = 2;
  let inScan = false;
  let seenFrame = false;
  let seenScan = false;
  while (offset < bytes.length) {
    if (inScan && bytes[offset] !== 0xff) { offset++; continue; }
    if (bytes[offset++] !== 0xff) invalid();
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) invalid();
    const marker = bytes[offset++];
    if (inScan && (marker === 0x00 || marker >= 0xd0 && marker <= 0xd7)) continue;
    inScan = false;
    if (marker === 0xd9) { if (!seenFrame || !seenScan || offset !== bytes.length) invalid(); return; }
    if (marker === 0xd8 || marker === 0x01 || marker === 0x00 || marker >= 0xd0 && marker <= 0xd7 || marker >= 0xe1 && marker <= 0xef || marker === 0xfe) invalid();
    if (offset + 2 > bytes.length) invalid();
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) invalid();
    if (marker === 0xe0 && (length < 7 || ![74, 70, 73, 70, 0].every((byte, i) => bytes[offset + 2 + i] === byte))) invalid();
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      const height = bytes[offset + 3] * 256 + bytes[offset + 4];
      const width = bytes[offset + 5] * 256 + bytes[offset + 6];
      if (length < 8 || height === 0 || width === 0) invalid();
      seenFrame = true;
    }
    if (marker === 0xda) { if (!seenFrame || length < 6) invalid(); seenScan = true; inScan = true; }
    offset += length;
  }
  invalid();
}
