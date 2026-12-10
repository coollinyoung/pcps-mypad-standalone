// Two small vector pages, deliberately different, for page/zoom/render testing.
export function pdfFixture() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    ...["6", "7"].map(
      (n) =>
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents " +
        n +
        " 0 R >>",
    ),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (let i = 1; i <= 2; i++) {
    const stream =
      "0.1 0.4 0.45 rg 40 680 515 95 re f\nBT /F1 26 Tf 1 1 1 rg 65 730 Td (MyPad - PDF Reader) Tj ET\nBT /F1 18 Tf 0.1 0.2 0.2 rg 65 630 Td (Page " +
      i +
      " of 2) Tj 0 -45 Td (Read, change pages, and zoom.) Tj ET\n";
    objects.push(
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
    );
  }
  let pdf = "%PDF-1.4\n",
    offsets = [0];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  const start = pdf.length;
  pdf +=
    "xref\n0 " +
    offsets.length +
    "\n0000000000 65535 f \n" +
    offsets
      .slice(1)
      .map((o) => String(o).padStart(10, "0") + " 00000 n \n")
      .join("") +
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    start +
    "\n%%EOF\n";
  return new TextEncoder().encode(pdf);
}
