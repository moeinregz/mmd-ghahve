"use client";
import { useState } from "react";

/**
 * انتخاب عکس با فشرده‌سازی در مرورگر: عکس گوشی (۳ تا ۱۰ مگ) قبل از آپلود به حداکثر ۱۶۰۰ پیکسل
 * و JPEG با کیفیت ۸۵٪ تبدیل می‌شه (معمولاً ۲۰۰ تا ۶۰۰ کیلوبایت). این‌جوری محدودیت حجم آپلود سرور هم مشکلی ایجاد نمی‌کنه.
 */
export default function ImageInput({ name = "image_file", maxSide = 1600, hint }: { name?: string; maxSide?: number; hint?: string }) {
  const [info, setInfo] = useState("");

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    setInfo("");
    if (!file || !file.type.startsWith("image/") || file.type === "image/gif") return;
    // تا فشرده‌سازی تموم نشده، فرم ارسال نشه
    input.setCustomValidity("در حال آماده‌سازی عکس… چند لحظه صبر کن");
    setInfo("در حال آماده‌سازی عکس…");
    try {
      const bmp = await createImageBitmap(file);
      const TARGET = 700 * 1024; // زیر محدودیت‌های رایج حجم آپلود سرور
      if (Math.max(bmp.width, bmp.height) <= maxSide && file.size < TARGET) {
        setInfo(`${Math.round(file.size / 1024).toLocaleString("fa-IR")} کیلوبایت`);
        return;
      }
      const encode = (side: number, q: number): Promise<Blob | null> => {
        const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bmp.width * scale);
        canvas.height = Math.round(bmp.height * scale);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        return new Promise((r) => canvas.toBlob(r, "image/jpeg", q));
      };
      // اول کیفیت، بعد اندازه رو کم می‌کنیم تا زیر حد مجاز بیاد
      let blob: Blob | null = null;
      outer: for (const side of [maxSide, 1280, 1024, 800]) {
        for (const q of [0.85, 0.75, 0.65, 0.55]) {
          blob = await encode(side, q);
          if (blob && blob.size <= TARGET) break outer;
        }
      }
      if (!blob || blob.size >= file.size) {
        setInfo(`${Math.round(file.size / 1024).toLocaleString("fa-IR")} کیلوبایت`);
        return;
      }
      const out = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(out);
      input.files = dt.files;
      setInfo(`فشرده شد: ${Math.round(file.size / 1024).toLocaleString("fa-IR")} ← ${Math.round(out.size / 1024).toLocaleString("fa-IR")} کیلوبایت`);
    } catch {
      /* اگه مرورگر پشتیبانی نکرد، همون فایل اصلی آپلود می‌شه */
      setInfo("");
    } finally {
      input.setCustomValidity("");
    }
  }

  return (
    <>
      <input type="file" name={name} accept="image/*" onChange={onChange} />
      <small>{info || hint}</small>
    </>
  );
}
