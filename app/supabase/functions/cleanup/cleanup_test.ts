// Prüft das Leeren des Papierkorbs. Was hineinkommt und wann es wieder dran ist, prüft tests/accounts_test.sql.
import assert from "node:assert/strict";
import { emptyTrash, type File } from "./cleanup.ts";

async function run(batches: File[][], broken = "") {
  const removed: [string, string[]][] = [];
  const done: number[] = [];
  const log = console.error;
  console.error = () => {};
  try {
    const result = await emptyTrash(
      { claim: () => Promise.resolve(batches.shift() ?? []), done: (ids) => Promise.resolve(void done.push(...ids)) },
      (bucket, paths) => bucket === broken ? Promise.reject(new Error("Speicher weg")) : Promise.resolve(void removed.push([bucket, paths])),
      3,
    );
    return { result, removed, done };
  } finally {
    console.error = log;
  }
}
const file = (id: number, bucket: string): File => ({ id, bucket, path: `${id}.jpg` });

Deno.test("Je Bucket ein Aufruf, so lange etwas da ist", async () => {
  const { result, removed, done } = await run([[file(1, "photos"), file(2, "avatars"), file(3, "photos")], [file(4, "photos")]]);
  assert.deepEqual(removed, [["photos", ["1.jpg", "3.jpg"]], ["avatars", ["2.jpg"]], ["photos", ["4.jpg"]]]);
  assert.deepEqual(done, [1, 3, 2, 4]);
  assert.deepEqual(result, { deleted: 4, failed: 0 });
});

Deno.test("Klappt ein Bucket nicht, bleibt nur der liegen", async () => {
  const { result, done } = await run([[file(1, "photos"), file(2, "avatars")]], "photos");
  assert.deepEqual(done, [2]);
  assert.deepEqual(result, { deleted: 1, failed: 1 });
});

Deno.test("Endet auch, wenn immer etwas nachkommt", async () => {
  const { result } = await run(Array.from({ length: 9 }, (_, i) => [file(i, "photos")]));
  assert.equal(result.deleted, 3);
});
