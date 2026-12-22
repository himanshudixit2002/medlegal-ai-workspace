export interface DiffPart {
  type: "same" | "added" | "removed";
  text: string;
}

const MAX_WORDS = 4_000;

/** A word-by-word comparison, from the longest common sequence of words. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.match(/\s+|[^\s]+/g) ?? [];
  const b = after.match(/\s+|[^\s]+/g) ?? [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const [left, right] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];

  const parts: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = parts.at(-1);
    if (last?.type === type) last.text += text;
    else if (text) parts.push({ type, text });
  };
  push("same", a.slice(0, start).join(""));

  if (left.length > MAX_WORDS || right.length > MAX_WORDS) {
    push("removed", left.join(""));
    push("added", right.join(""));
  } else {
    const width = right.length + 1;
    const lengths = new Uint16Array((left.length + 1) * width);
    for (let i = left.length - 1; i >= 0; i--) {
      for (let j = right.length - 1; j >= 0; j--) {
        lengths[i * width + j] =
          left[i] === right[j] ? lengths[(i + 1) * width + j + 1]! + 1 : Math.max(lengths[(i + 1) * width + j]!, lengths[i * width + j + 1]!);
      }
    }
    let [i, j] = [0, 0];
    while (i < left.length || j < right.length) {
      if (i < left.length && j < right.length && left[i] === right[j]) {
        push("same", left[i]!);
        i++;
        j++;
      } else if (j >= right.length || (i < left.length && lengths[(i + 1) * width + j]! >= lengths[i * width + j + 1]!)) {
        push("removed", left[i++]!);
      } else {
        push("added", right[j++]!);
      }
    }
  }
  push("same", a.slice(a.length - end).join(""));
  return parts;
}
