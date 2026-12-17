// Builds small but valid PDF files in memory for the check scripts, so no
// sample files have to be committed (*.pdf is git-ignored anyway).
//
//   makeTestPdf([['Page one, line one', 'line two'], [], ['Page three']])
//
// Each inner array is one page; each string is one line of text. An empty
// array makes a page with no text at all (like a scanned image page).

const escapeText = (text) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export function makeTestPdf(pages) {
  const objects = []; // objects[i] is the body of object number i + 1
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = add(null); // filled in once the page tree exists
  const pagesId = add(null);
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = pages.map((lines) => {
    const stream = lines.length
      ? `BT /F1 12 Tf 14 TL 72 720 Td ${lines.map((line) => `(${escapeText(line)}) Tj T*`).join(' ')} ET`
      : '';
    const contentId = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    return add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  // Write the objects, remembering each one's byte offset for the xref table.
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

// Starts like a PDF (so it passes the upload check) but is not one.
export function makeBrokenPdf() {
  return Buffer.from('%PDF-1.7\nthis is not really a pdf, just some bytes\n%%EOF\n', 'latin1');
}
