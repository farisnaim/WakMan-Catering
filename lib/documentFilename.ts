export function documentFilename(name: string | undefined, number: string) {
  const clean = (value: string) =>
    value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  const firstName = clean(name?.trim().split(/\s+/)[0] ?? "") || "Pelanggan";
  const documentNumber = clean(number) || "Dokumen";
  return `WM_${firstName} - ${documentNumber}.pdf`;
}
