// An mp3's length from its own header, without decoding it. Used by add-song (to fill in a song's
// `length`) and by test/songs.test.ts (to check it). MPEG-1 and MPEG-2 layer III, constant or
// variable bitrate (from its Xing/Info frame count).

/** Seconds, or undefined when the file does not say. */
export function mp3Seconds(data) {
  let pos = 0;
  if (data.subarray(0, 3).toString('latin1') === 'ID3') pos = 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]);
  while (pos < data.length - 4 && !(data[pos] === 0xff && (data[pos + 1] & 0xe0) === 0xe0)) pos++;
  if (pos >= data.length - 4) return undefined;
  const h = data.readUInt32BE(pos);
  const mpeg1 = ((h >> 19) & 3) === 3;
  const rate = [[44100, 48000, 32000], [22050, 24000, 16000]][mpeg1 ? 0 : 1][(h >> 10) & 3];
  const kbps = (mpeg1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[(h >> 12) & 15];
  if (!rate) return undefined;
  const mono = ((h >> 6) & 3) === 3;
  const side = mpeg1 ? (mono ? 17 : 32) : mono ? 9 : 17;
  const tag = data.subarray(pos + 4 + side, pos + 8 + side).toString('latin1');
  if ((tag === 'Xing' || tag === 'Info') && data.readUInt32BE(pos + 8 + side) & 1) {
    return (data.readUInt32BE(pos + 12 + side) * (mpeg1 ? 1152 : 576)) / rate;
  }
  return kbps ? ((data.length - pos) * 8) / (kbps * 1000) : undefined;
}

/** 161.3 to '2:41'. */
export const lengthOf = (seconds) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
