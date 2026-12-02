import { test } from 'node:test';
import { throws, doesNotThrow } from 'node:assert';
import { validateSafeImage } from '../src/safe-image';
import { validJpeg, validPng } from './image-fixtures';

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  new DataView(chunk.buffer).setUint32(0, data.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < chunk.length - 4; i++) {
    crc ^= chunk[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  new DataView(chunk.buffer).setUint32(chunk.length - 4, (crc ^ 0xffffffff) >>> 0);
  return chunk;
}

test('accepts clean browser PNG and JFIF JPEG', () => {
  doesNotThrow(() => validateSafeImage(validPng, 'png'));
  doesNotThrow(() => validateSafeImage(validJpeg, 'jpg'));
});

test('rejects PNG metadata, trailing bytes and corrupted CRC', () => {
  const gps = pngChunk('tEXt', new TextEncoder().encode('GPS=45.5,-73.6'));
  const withText = new Uint8Array(validPng.length + gps.length);
  withText.set(validPng.subarray(0, 8), 0);
  withText.set(gps, 8);
  withText.set(validPng.subarray(8), 8 + gps.length);
  throws(() => validateSafeImage(withText, 'png'));
  throws(() => validateSafeImage(Uint8Array.from([...validPng, 0]), 'png'));
  const broken = Uint8Array.from(validPng); broken[29] ^= 1;
  throws(() => validateSafeImage(broken, 'png'));
  throws(() => validateSafeImage(validPng.subarray(0, validPng.length - 12), 'png'));
  const zeroWidthHeader = Uint8Array.from(validPng.subarray(16, 29));
  zeroWidthHeader.fill(0, 0, 4);
  const badDimensions = Uint8Array.from([...validPng.subarray(0, 8), ...pngChunk('IHDR', zeroWidthHeader), ...validPng.subarray(33)]);
  throws(() => validateSafeImage(badDimensions, 'png'));
  throws(() => validateSafeImage(validPng.subarray(0, 7), 'png'));
});

test('rejects JPEG EXIF, comments, malformed segments and trailing bytes', () => {
  const exif = Uint8Array.from([0xff, 0xe1, 0, 12, 69, 120, 105, 102, 0, 0, 71, 80, 83, 0]);
  const withExif = Uint8Array.from([...validJpeg.subarray(0, 2), ...exif, ...validJpeg.subarray(2)]);
  throws(() => validateSafeImage(withExif, 'jpg'));
  throws(() => validateSafeImage(Uint8Array.from([...validJpeg, 0]), 'jpg'));
  const broken = Uint8Array.from(validJpeg); broken[3] = 0xff;
  throws(() => validateSafeImage(broken, 'jpg'));
  throws(() => validateSafeImage(validJpeg.subarray(0, validJpeg.length - 2), 'jpg'));
  const badJfif = Uint8Array.from(validJpeg); badJfif[6] = 0;
  throws(() => validateSafeImage(badJfif, 'jpg'));
  const noFrame = Uint8Array.from([...validJpeg.subarray(0, 20), 0xff, 0xd9]);
  throws(() => validateSafeImage(noFrame, 'jpg'));
});
