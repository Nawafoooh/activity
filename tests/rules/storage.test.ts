import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { ref, uploadBytes, getBytes } from "firebase/storage";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-almunthir", storage: { rules: readFileSync("storage.rules", "utf8"), host: "127.0.0.1", port: 9199 } });
});
afterAll(async () => env?.cleanup());
const img = new Uint8Array(1024);

describe("Storage", () => {
  it("الطالب لا يرفع ملفات", async () => {
    const s = env.authenticatedContext("stu", { role: "student" }).storage();
    await assertFails(uploadBytes(ref(s, "media/stu/a.webp"), img, { contentType: "image/webp" }));
  });
  it("المعلم يرفع صورة في مجلده فقط وبالأنواع المسموحة", async () => {
    const s = env.authenticatedContext("t1", { role: "teacher" }).storage();
    await assertSucceeds(uploadBytes(ref(s, "media/t1/a.webp"), img, { contentType: "image/webp" }));
    await assertFails(uploadBytes(ref(s, "media/t2/a.webp"), img, { contentType: "image/webp" }));
    await assertFails(uploadBytes(ref(s, "media/t1/a.svg"), img, { contentType: "image/svg+xml" }));
    await assertFails(uploadBytes(ref(s, "media/t1/big.jpg"), new Uint8Array(4 * 1024 * 1024), { contentType: "image/jpeg" }));
  });
  it("الملفات الخاصة لا تُقرأ مباشرة", async () => {
    const t = env.authenticatedContext("t1", { role: "teacher" }).storage();
    await assertSucceeds(uploadBytes(ref(t, "private/t1/doc.pdf"), img, { contentType: "application/pdf" }));
    await assertFails(getBytes(ref(t, "private/t1/doc.pdf")));
  });
});
