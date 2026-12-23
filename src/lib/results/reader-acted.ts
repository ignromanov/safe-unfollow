// Module memory on purpose: a reload forgets the choice, and nothing is written to disk.
const actedFiles = new Set<string>();

export function markReaderActed(fileHash: string): void {
  actedFiles.add(fileHash);
}

export function forgetReaderActed(): void {
  actedFiles.clear();
}

export function hasReaderActed(fileHash: string): boolean {
  return actedFiles.has(fileHash);
}
