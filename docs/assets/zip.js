// Shared ZIP writer for the free tools' "many files → one download" features (Fix Garbled Arabic batch).
// Stored entries (no compression), UTF-8 file names (flag bit 11), no ZIP64: the caller keeps the total under
// 4 GB and 65,535 files (MAX_BYTES / MAX_FILES). Same byte layout as docs/zatca-qr/bulk.js's zip(), which
// tools/fix-arabic-text/batch-test.mjs checks byte for byte. Runs in the browser (window.Pele360Zip) and in Node.
(function (root) {
  "use strict";
  var MAX_BYTES = 0xFFFFFFFF - 1024 * 1024, MAX_FILES = 65535;
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // entries: [{ name, data: Uint8Array }] → Uint8Array (a valid .zip). date: optional Date for the file times.
  function zip(entries, date) {
    if (entries.length > MAX_FILES) throw new Error("Too many files for one ZIP (" + entries.length + ").");
    var d = date || new Date();
    var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var dosDate = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    function u16(a, v) { a.push(v & 0xFF, (v >>> 8) & 0xFF); }
    function u32(a, v) { a.push(v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF); }
    entries.forEach(function (e) {
      var name = enc.encode(e.name), data = e.data, crc = crc32(data), h = [];
      u32(h, 0x04034b50); u16(h, 20); u16(h, 0x0800); u16(h, 0); u16(h, dosTime); u16(h, dosDate);
      u32(h, crc); u32(h, data.length); u32(h, data.length); u16(h, name.length); u16(h, 0);
      parts.push(new Uint8Array(h), name, data);
      var c = [];
      u32(c, 0x02014b50); u16(c, 20); u16(c, 20); u16(c, 0x0800); u16(c, 0); u16(c, dosTime); u16(c, dosDate);
      u32(c, crc); u32(c, data.length); u32(c, data.length); u16(c, name.length); u16(c, 0); u16(c, 0);
      u16(c, 0); u16(c, 0); u32(c, 0); u32(c, offset);
      central.push(new Uint8Array(c), name);
      offset += h.length + name.length + data.length;
      if (offset > MAX_BYTES) throw new Error("The files are too large for one ZIP (over 4 GB).");
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0), end = [];
    u32(end, 0x06054b50); u16(end, 0); u16(end, 0); u16(end, entries.length); u16(end, entries.length);
    u32(end, cdSize); u32(end, offset); u16(end, 0);
    var all = parts.concat(central, [new Uint8Array(end)]), size = all.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(size), at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  var api = { zip: zip, crc32: crc32, MAX_BYTES: MAX_BYTES, MAX_FILES: MAX_FILES };
  if (typeof module === "object" && module.exports) module.exports = api; else root.Pele360Zip = api;
})(typeof self !== "undefined" ? self : this);
