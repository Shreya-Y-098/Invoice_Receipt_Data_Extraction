export function normalizeFileName(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'document';
  // Collapse duplicated trailing extensions like "invoice.pdf.pdf" -> "invoice.pdf"
  return trimmed.replace(/(\.(pdf|png|jpe?g|txt))+$/i, (match) => {
    const firstExt = /\.(pdf|png|jpe?g|txt)/i.exec(match);
    return firstExt ? firstExt[0].toLowerCase() : match;
  });
}
