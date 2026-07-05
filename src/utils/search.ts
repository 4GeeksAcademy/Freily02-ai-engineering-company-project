export type EqualityFn<T> = (left: T, right: T) => boolean;
export type CompareFn<T> = (left: T, right: T) => number;

export interface SearchPerformanceResult {
  linearMs: number;
  binaryMs: number;
  winner: "linear" | "binary" | "tie";
  size: number;
  iterations: number;
}

function defaultEquals<T>(left: T, right: T): boolean {
  return Object.is(left, right);
}

export function linearSearch<T>(
  items: readonly T[],
  target: T,
  equals: EqualityFn<T> = defaultEquals,
): number {
  if (items.length === 0) {
    return -1;
  }

  for (let index = 0; index < items.length; index += 1) {
    if (equals(items[index], target)) {
      return index;
    }
  }

  return -1;
}

export function binarySearch<T>(
  items: readonly T[],
  target: T,
  compare: CompareFn<T>,
): number {
  if (items.length === 0) {
    return -1;
  }

  let left = 0;
  let right = items.length - 1;

  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    const comparison = compare(items[middle], target);

    if (comparison === 0) {
      return middle;
    }

    if (comparison < 0) {
      left = middle + 1;
      continue;
    }

    right = middle - 1;
  }

  return -1;
}

export function compareSearchPerformance(
  size = 20000,
  iterations = 200,
): SearchPerformanceResult {
  const source = Array.from({ length: size }, (_, index) => index + 1);
  const target = source[source.length - 1];

  let linearMs = 0;
  let binaryMs = 0;

  for (let attempt = 0; attempt < iterations; attempt += 1) {
    const linearStart = performance.now();
    linearSearch(source, target);
    linearMs += performance.now() - linearStart;

    const binaryStart = performance.now();
    binarySearch(source, target, (left, right) => left - right);
    binaryMs += performance.now() - binaryStart;
  }

  const winner: "linear" | "binary" | "tie" = linearMs < binaryMs
    ? "linear"
    : binaryMs < linearMs
      ? "binary"
      : "tie";

  console.log("TrackFlow search benchmark:", {
    size,
    iterations,
    linearMs: Number(linearMs.toFixed(4)),
    binaryMs: Number(binaryMs.toFixed(4)),
    winner,
  });

  return {
    linearMs,
    binaryMs,
    winner,
    size,
    iterations,
  };
}
