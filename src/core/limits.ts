export const MAX_FILE_BYTES = 26_214_400; // 25 MiB
export const MAX_TOTAL_BYTES = 67_108_864; // 64 MiB
export const MAX_LOCKFILES = 50;
export const MAX_POLICY_FILES = 500;
export const MAX_GIT_TIMEOUT_MS = 10_000;
export const MAX_DEPTH = 64;
export const MAX_ENTRIES = 100_000;
export const MAX_SCALAR_BYTES = 1_048_576; // 1 MiB

export const LIMITS = Object.freeze({
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_GIT_TIMEOUT_MS,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_SCALAR_BYTES,
});

export type FileSizeCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: "LIMIT_FILE_TOO_LARGE"; readonly message: string };

export type ScalarBytesCheckResult =
  | { readonly ok: true; readonly byteLength: number }
  | {
      readonly ok: false;
      readonly code: "LIMIT_SCALAR_TOO_LARGE";
      readonly byteLength: number;
      readonly message: string;
    };

export type BudgetResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: "LIMIT_AGGREGATE_EXCEEDED"; readonly message: string };

export type BudgetTrackerOptions = {
  readonly maxLockfiles?: number;
  readonly maxPolicyFiles?: number;
  readonly maxTotalBytes?: number;
};

function isNonNegativeSafeInt(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function checkFileSize(bytes: number, maxBytes: number = MAX_FILE_BYTES): FileSizeCheckResult {
  if (!isNonNegativeSafeInt(maxBytes)) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: "Invalid maximum file byte limit",
    };
  }
  if (!isNonNegativeSafeInt(bytes)) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: "Invalid file byte size",
    };
  }
  if (bytes > maxBytes) {
    return {
      ok: false,
      code: "LIMIT_FILE_TOO_LARGE",
      message: `File size ${bytes} bytes exceeds limit of ${maxBytes} bytes`,
    };
  }
  return { ok: true };
}

export function checkScalarBytes(
  value: string,
  maxBytes: number = MAX_SCALAR_BYTES,
): ScalarBytesCheckResult {
  const byteLength = Buffer.byteLength(value, "utf8");
  if (!isNonNegativeSafeInt(maxBytes)) {
    return {
      ok: false,
      code: "LIMIT_SCALAR_TOO_LARGE",
      byteLength,
      message: "Invalid maximum scalar byte limit",
    };
  }
  if (byteLength > maxBytes) {
    return {
      ok: false,
      code: "LIMIT_SCALAR_TOO_LARGE",
      byteLength,
      message: `Scalar size ${byteLength} UTF-8 bytes exceeds limit of ${maxBytes} bytes`,
    };
  }
  return { ok: true, byteLength };
}

export class BudgetTracker {
  readonly #maxLockfiles: number;
  readonly #maxPolicyFiles: number;
  readonly #maxTotalBytes: number;
  #lockfilesUsed = 0;
  #policyFilesUsed = 0;
  #bytesUsed = 0;

  constructor(options?: BudgetTrackerOptions) {
    const maxLockfiles = options?.maxLockfiles ?? MAX_LOCKFILES;
    const maxPolicyFiles = options?.maxPolicyFiles ?? MAX_POLICY_FILES;
    const maxTotalBytes = options?.maxTotalBytes ?? MAX_TOTAL_BYTES;

    if (
      !isNonNegativeSafeInt(maxLockfiles) ||
      !isNonNegativeSafeInt(maxPolicyFiles) ||
      !isNonNegativeSafeInt(maxTotalBytes)
    ) {
      throw new RangeError("BudgetTracker limits must be non-negative safe integers");
    }

    this.#maxLockfiles = maxLockfiles;
    this.#maxPolicyFiles = maxPolicyFiles;
    this.#maxTotalBytes = maxTotalBytes;
  }

  get lockfilesUsed(): number {
    return this.#lockfilesUsed;
  }

  get policyFilesUsed(): number {
    return this.#policyFilesUsed;
  }

  get bytesUsed(): number {
    return this.#bytesUsed;
  }

  get remainingBytes(): number {
    return this.#maxTotalBytes - this.#bytesUsed;
  }

  get maxLockfiles(): number {
    return this.#maxLockfiles;
  }

  get maxPolicyFiles(): number {
    return this.#maxPolicyFiles;
  }

  get maxTotalBytes(): number {
    return this.#maxTotalBytes;
  }

  consumeLockfile(): BudgetResult {
    if (this.#lockfilesUsed >= this.#maxLockfiles) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Lockfile count exceeds limit of ${this.#maxLockfiles}`,
      };
    }
    this.#lockfilesUsed += 1;
    return { ok: true };
  }

  consumePolicyFile(): BudgetResult {
    if (this.#policyFilesUsed >= this.#maxPolicyFiles) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Policy file count exceeds limit of ${this.#maxPolicyFiles}`,
      };
    }
    this.#policyFilesUsed += 1;
    return { ok: true };
  }

  consumeBytes(bytes: number): BudgetResult {
    if (!isNonNegativeSafeInt(bytes)) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: "Invalid byte count for aggregate budget",
      };
    }
    if (bytes > this.#maxTotalBytes - this.#bytesUsed) {
      return {
        ok: false,
        code: "LIMIT_AGGREGATE_EXCEEDED",
        message: `Aggregate byte budget exceeds limit of ${this.#maxTotalBytes} bytes`,
      };
    }
    this.#bytesUsed += bytes;
    return { ok: true };
  }
}
