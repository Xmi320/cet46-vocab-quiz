// 生成应用图标:SVG → PNG(无头 Chrome 截图) → ICO
import { writeFileSync, readFileSync } from 'node:fs';

const pngPath = process.argv[2];
const icoPath = process.argv[3];

const png = readFileSync(pngPath);
if (png.readUInt32BE(0) !== 0x89504e47) {
  throw new Error('不是有效的 PNG');
}
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
console.log(`PNG ${width}x${height}, ${png.length} bytes`);

// ICO: 6 字节头 + 16 字节目录项 + PNG 数据
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type = icon
header.writeUInt16LE(1, 4); // count
header.writeUInt8(width >= 256 ? 0 : width, 6);
header.writeUInt8(height >= 256 ? 0 : height, 7);
header.writeUInt8(0, 8); // palette
header.writeUInt8(0, 9); // reserved
header.writeUInt16LE(1, 10); // color planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(png.length, 14); // size
header.writeUInt32LE(22, 18); // offset

writeFileSync(icoPath, Buffer.concat([header, png]));
console.log('ICO written:', icoPath, 22 + png.length, 'bytes');
