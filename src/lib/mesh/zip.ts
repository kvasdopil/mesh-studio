// "Download rig": append the editable session to the generated asset archive as session.json.
// The archive's compressed PNG entries are reused byte for byte; only a stored entry is added.

function crc32(data: Uint8Array) {
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

export async function exportRig(session: unknown, archiveUrl: string) {
  const response = await fetch(archiveUrl);
  if (!response.ok) throw new Error("Could not load the archive");
  const source = new Uint8Array(await response.arrayBuffer());
  const view = new DataView(source.buffer);
  const end = source.length - 22;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50)
    throw new Error("Unexpected archive format");
  const central = view.getUint32(end + 16, true);
  const count = view.getUint16(end + 10, true);
  const enc = new TextEncoder();
  const name = enc.encode("session.json");
  const data = enc.encode(JSON.stringify(session, null, 2));
  const crc = crc32(data);
  function record(directory: boolean) {
    const size = directory ? 46 : 30;
    const array = new Uint8Array(size + name.length);
    const v = new DataView(array.buffer);
    v.setUint32(0, directory ? 0x02014b50 : 0x04034b50, true);
    v.setUint16(4, 20, true);
    if (directory) v.setUint16(6, 20, true);
    const offset = directory ? 2 : 0;
    v.setUint32(14 + offset, crc, true);
    v.setUint32(18 + offset, data.length, true);
    v.setUint32(22 + offset, data.length, true);
    v.setUint16(26 + offset, name.length, true);
    array.set(name, size);
    if (directory) v.setUint32(42, central, true);
    return array;
  }
  const local = record(false);
  const entry = record(true);
  const tail = source.slice(end);
  const t = new DataView(tail.buffer);
  t.setUint16(8, count + 1, true);
  t.setUint16(10, count + 1, true);
  t.setUint32(12, end - central + entry.length, true);
  t.setUint32(16, central + local.length + data.length, true);
  return new Blob(
    [source.slice(0, central), local, data, source.slice(central, end), entry, tail],
    {
      type: "application/zip",
    },
  );
}
