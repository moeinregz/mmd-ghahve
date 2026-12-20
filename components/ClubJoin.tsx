"use client";
import { useFormState, useFormStatus } from "react-dom";
import { joinClubAction, type FormState } from "@/app/(store)/club/actions";

function Btn() {
  const { pending } = useFormStatus();
  return (
    <button className="btn gold" disabled={pending}>
      {pending ? "…" : "عضویت در باشگاه"}
    </button>
  );
}

/** فرم عضویت باشگاه مشتریان (فقط شماره موبایل و اسم) */
export default function ClubJoin({ source = "home" }: { source?: string }) {
  const [st, act] = useFormState<FormState, FormData>(joinClubAction, {});
  if (st.ok) return <div className="alert ok club-join-done">{st.ok}</div>;
  return (
    <form action={act} className="club-join-form">
      <input type="hidden" name="source" value={source} />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
      <input className="input" name="name" placeholder="اسمت (اختیاری)" autoComplete="name" />
      <input className="input" name="phone" required inputMode="tel" dir="ltr" placeholder="09xxxxxxxxx" autoComplete="tel" aria-label="شماره موبایل" />
      <Btn />
      {st.error && <div className="alert bad" style={{ gridColumn: "1 / -1" }}>{st.error}</div>}
    </form>
  );
}
