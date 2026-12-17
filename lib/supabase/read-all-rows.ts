type Page<T> = { data: T[] | null; error: { message: string; code?: string } | null };

export async function readAllRows<T>(load: (start: number, end: number) => PromiseLike<Page<T>>): Promise<Page<T>> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await load(start, start + pageSize - 1);
    if (error && (start === 0 || error.code !== "PGRST103")) return { data: null, error };
    if (data) rows.push(...data);
    if (!data || data.length < pageSize) return { data: rows, error: null };
  }
}
