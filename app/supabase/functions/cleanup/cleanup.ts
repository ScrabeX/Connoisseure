export type File = { id: number; bucket: string; path: string };
export type Trash = { claim(): Promise<File[]>; done(ids: number[]): Promise<void> };
/** Löscht Dateien aus einem Bucket. Was es nicht mehr gibt, zählt als gelöscht. */
export type Remove = (bucket: string, paths: string[]) => Promise<void>;

/** Leert den Papierkorb. Was nicht klappt, bleibt liegen und kommt später wieder dran (claim_trash). */
export async function emptyTrash(trash: Trash, remove: Remove, rounds = 20) {
  let deleted = 0, failed = 0;
  for (let i = 0; i < rounds; i++) {
    const files = await trash.claim();
    if (!files.length) break;
    for (const [bucket, group] of Map.groupBy(files, (file) => file.bucket)) {
      try {
        await remove(bucket, group.map((file) => file.path));
        await trash.done(group.map((file) => file.id));
        deleted += group.length;
      } catch (e) {
        console.error(`${bucket}: ${e instanceof Error ? e.message : e}`);
        failed += group.length;
      }
    }
  }
  return { deleted, failed };
}
