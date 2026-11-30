function pdfText(value: string) {
  let encoded = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 63;
    if (code === 40 || code === 41 || code === 92) encoded += `\\${char}`;
    else if (code >= 32 && code <= 126) encoded += char;
    else if (code <= 255) encoded += `\\${code.toString(8).padStart(3, "0")}`;
    else encoded += "?";
  }
  return `(${encoded})`;
}

export function simplePdf(title: string, lines: string[]) {
  const pages: string[][] = [];
  for (let index = 0; index < Math.max(lines.length, 1); index += 42) pages.push(lines.slice(index, index + 42));
  if (!pages.length) pages.push([]);
  const objects: string[] = [];
  const pageIds: number[] = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const kidsPlaceholder = 1;
  objects.push("");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  pages.forEach((page, pageIndex) => {
    const content = [
      "BT /F1 12 Tf 48 800 Td 14 TL",
      `${pdfText(pageIndex === 0 ? title : `${title} (continua)`)} Tj T*`,
      "/F1 10 Tf",
      ...page.map((line) => `${pdfText(line)} Tj T*`),
      "ET",
    ].join("\n");
    const contentId = objects.length + 2;
    pageIds.push(objects.length + 1);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
  });
  objects[kidsPlaceholder] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

export function spreadsheet(rows: string[][]) {
  const cells = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";"));
  return `\uFEFF${cells.join("\r\n")}`;
}
