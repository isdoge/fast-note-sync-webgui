const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export interface VaultUsage {
  noteSize: number;
  fileSize: number;
  usedSize: number;
  displaySize: number;
  noteWidth: number;
  fileWidth: number;
  noteShareLabel: string;
  fileShareLabel: string;
}

export function parseNonNegativeBytes(bytes: string | number | undefined): number {
  if (bytes === undefined || bytes === null || bytes === "") return 0;
  const num = typeof bytes === "string" ? Number(bytes.trim()) : bytes;
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num;
}

export function formatVaultBytes(bytes: string | number | undefined): string {
  const numBytes = parseNonNegativeBytes(bytes);
  if (numBytes <= 0) return "0 B";
  if (numBytes < 1024) return `${Math.round(numBytes)} B`;

  const unitIndex = Math.min(
    Math.floor(Math.log(numBytes) / Math.log(1024)),
    BYTE_UNITS.length - 1
  );
  return `${(numBytes / Math.pow(1024, unitIndex)).toFixed(2)} ${BYTE_UNITS[unitIndex]}`;
}

export function formatSharePercent(bytes: number, total: number): string {
  if (!Number.isFinite(bytes) || !Number.isFinite(total) || total <= 0 || bytes <= 0) {
    return "0%";
  }
  const raw = (bytes / total) * 100;
  if (raw < 1) return "<1%";
  if (raw > 99 && bytes < total) return ">99%";
  return `${Math.round(raw)}%`;
}

export function computeVaultUsage(
  noteSizeRaw: string | number | undefined,
  fileSizeRaw: string | number | undefined,
  totalSizeRaw?: string | number | undefined
): VaultUsage {
  const noteSize = parseNonNegativeBytes(noteSizeRaw);
  const fileSize = parseNonNegativeBytes(fileSizeRaw);
  const usedSize = noteSize + fileSize;
  const parsedTotal = parseNonNegativeBytes(totalSizeRaw);
  const displaySize = usedSize === 0 || parsedTotal > 0 ? parsedTotal : usedSize;

  let noteWidth = 0;
  let fileWidth = 0;
  if (usedSize > 0) {
    if (noteSize > 0 && fileSize === 0) {
      noteWidth = 100;
    } else if (noteSize === 0 && fileSize > 0) {
      fileWidth = 100;
    } else if (noteSize > 0 && fileSize > 0) {
      const rawNoteWidth = (noteSize / usedSize) * 100;
      noteWidth = Math.min(95, Math.max(5, rawNoteWidth));
      fileWidth = 100 - noteWidth;
    }
  }

  return {
    noteSize,
    fileSize,
    usedSize,
    displaySize,
    noteWidth,
    fileWidth,
    noteShareLabel: formatSharePercent(noteSize, usedSize),
    fileShareLabel: formatSharePercent(fileSize, usedSize),
  };
}
