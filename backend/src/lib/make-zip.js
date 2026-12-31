import { crc32, deflateRawSync } from 'node:zlib';

const u16 = (...n) => Buffer.from(new Uint16Array(n).buffer);
const u32 = (...n) => Buffer.from(new Uint32Array(n).buffer);

function writer() {
  const directory = [];
  let offset = 0;
  return {
    /** @param {string | Buffer} content */
    add(name, content) {
      const [fileName, data] = [Buffer.from(name), Buffer.from(content)];
      const packed = deflateRawSync(data);
      // Version, UTF-8 names, deflate, and 1 January 1980 as the date.
      const header = Buffer.concat([u16(20, 0x0800, 8, 0, 0x21), u32(crc32(data), packed.length, data.length), u16(fileName.length, 0)]);
      directory.push(Buffer.concat([u32(0x02014b50), u16(20), header, u16(0, 0, 0), u32(0, offset), fileName]));
      const entry = Buffer.concat([u32(0x04034b50), header, fileName, packed]);
      offset += entry.length;
      return entry;
    },
    end() {
      const list = Buffer.concat(directory);
      return Buffer.concat([list, u32(0x06054b50), u16(0, 0, directory.length, directory.length), u32(list.length, offset), u16(0)]);
    },
  };
}

/** A ZIP of small files, all in memory. */
export function zip(files) {
  const z = writer();
  return Buffer.concat([...Object.entries(files).map(([name, content]) => z.add(name, content)), z.end()]);
}

/** A ZIP written file by file, so only one of them is in memory at a time. @param files gives [name, content] */
export async function* zipStream(files) {
  const z = writer();
  for await (const [name, content] of files) yield z.add(name, content);
  yield z.end();
}
