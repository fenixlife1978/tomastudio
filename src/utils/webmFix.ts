/**
 * Injects or updates the EBML Duration element inside a WebM Info block
 * so Chrome/Edge MediaRecorder files report accurate duration and seeking
 * in desktop video players and browsers.
 */

function readVint(bytes: Uint8Array, offset: number): { value: number; length: number; unknown: boolean } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    length++;
    mask >>= 1;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  let value = first & (mask - 1);
  let allOnes = value === mask - 1;
  for (let i = 1; i < length; i++) {
    const b = bytes[offset + i];
    if (b !== 0xff) allOnes = false;
    value = value * 256 + b;
  }
  return { value, length, unknown: allOnes };
}

function writeVintFixedLength(value: number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i >= 0; i--) {
    out[i] = v & 0xff;
    v = Math.floor(v / 256);
  }
  out[0] |= 1 << (8 - length);
  return out;
}

function findSequence(haystack: Uint8Array, needle: number[], start = 0, end = haystack.length): number {
  const limit = Math.min(end, haystack.length) - needle.length;
  for (let i = start; i <= limit; i++) {
    let matched = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return i;
  }
  return -1;
}

export async function patchWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  if (!blob.type.includes('webm') || blob.size < 64 || durationMs <= 0) {
    return blob;
  }

  try {
    const headLen = Math.min(blob.size, 65536);
    const headBuffer = await blob.slice(0, headLen).arrayBuffer();
    const bytes = new Uint8Array(headBuffer);

    // Find Segment (0x18538067)
    const segIdx = findSequence(bytes, [0x18, 0x53, 0x80, 0x67], 0, headLen);
    if (segIdx === -1) return blob;
    const segSizeVint = readVint(bytes, segIdx + 4);
    if (!segSizeVint) return blob;

    // Only patch safely if Segment size is unknown (standard MediaRecorder output)
    // because changing byte length on a known-size Segment shifts Segment size too.
    // If Duration already exists inside Info, in-place replacement works for both!
    const infoIdx = findSequence(bytes, [0x15, 0x49, 0xa9, 0x66], segIdx + 4 + segSizeVint.length, headLen);
    if (infoIdx === -1) return blob;

    const infoSizeOffset = infoIdx + 4;
    const infoSizeVint = readVint(bytes, infoSizeOffset);
    if (!infoSizeVint || infoSizeVint.unknown) return blob;

    const infoDataStart = infoSizeOffset + infoSizeVint.length;
    const infoDataEnd = infoDataStart + infoSizeVint.value;
    if (infoDataEnd > bytes.length) return blob;

    // Check TimecodeScale (0x2AD7B1), default 1,000,000 ns
    let timecodeScale = 1_000_000;
    const tsIdx = findSequence(bytes, [0x2a, 0xd7, 0xb1], infoDataStart, infoDataEnd);
    if (tsIdx !== -1) {
      const tsSize = readVint(bytes, tsIdx + 3);
      if (tsSize && tsSize.value > 0 && tsSize.value <= 8 && tsIdx + 3 + tsSize.length + tsSize.value <= infoDataEnd) {
        let val = 0;
        const valStart = tsIdx + 3 + tsSize.length;
        for (let i = 0; i < tsSize.value; i++) {
          val = val * 256 + bytes[valStart + i];
        }
        if (val > 0) timecodeScale = val;
      }
    }

    const scaledDuration = (durationMs * 1_000_000) / timecodeScale;

    // Check if Duration element (0x4489) already exists inside Info
    const durIdx = findSequence(bytes, [0x44, 0x89], infoDataStart, infoDataEnd);
    if (durIdx !== -1) {
      const durSize = readVint(bytes, durIdx + 2);
      if (durSize && (durSize.value === 4 || durSize.value === 8)) {
        const valStart = durIdx + 2 + durSize.length;
        if (valStart + durSize.value <= infoDataEnd) {
          const patchedHead = new Uint8Array(bytes);
          const view = new DataView(patchedHead.buffer);
          if (durSize.value === 8) {
            view.setFloat64(valStart, scaledDuration, false);
          } else {
            view.setFloat32(valStart, scaledDuration, false);
          }
          return new Blob([patchedHead, blob.slice(headLen)], { type: blob.type });
        }
      }
      return blob;
    }

    // Duration doesn't exist: insert 11-byte Duration element (0x44 0x89 0x88 + float64)
    if (!segSizeVint.unknown) {
      return blob;
    }

    const newInfoSize = infoSizeVint.value + 11;
    const maxForVintLen = Math.pow(2, 7 * infoSizeVint.length) - 2;
    if (newInfoSize > maxForVintLen) {
      return blob;
    }

    const newSizeBytes = writeVintFixedLength(newInfoSize, infoSizeVint.length);
    const durElement = new Uint8Array(11);
    durElement[0] = 0x44;
    durElement[1] = 0x89;
    durElement[2] = 0x88; // size 8
    new DataView(durElement.buffer).setFloat64(3, scaledDuration, false);

    const beforeInfoData = bytes.slice(0, infoDataStart);
    beforeInfoData.set(newSizeBytes, infoSizeOffset);
    const infoBody = bytes.slice(infoDataStart, infoDataEnd);
    const afterInfo = bytes.slice(infoDataEnd);

    return new Blob([beforeInfoData, infoBody, durElement, afterInfo, blob.slice(headLen)], {
      type: blob.type,
    });
  } catch {
    return blob;
  }
}
