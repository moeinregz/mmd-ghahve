import { getSettings, siteUrl } from "@/lib/settings";
import {
  publishCatalog,
  adminPasswordAction,
  basalamCategoryAction,
  basalamTestAction,
  saveSettingsAction,
} from "../../actions";
import { StateForm, Submit } from "../../ui";

export const metadata = { title: "تنظیمات" };

type S = Record<string, string>;

function T({ s, k, label, hint, ltr }: { s: S; k: string; label: string; hint?: string; ltr?: boolean }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input name={k} defaultValue={s[k]} dir={ltr ? "ltr" : undefined} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Secret({ s, k, label }: { s: S; k: string; label: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        name={k}
        type="password"
        dir="ltr"
        autoComplete="new-password"
        placeholder={s[k] ? "•••••• ذخیره شده (برای تغییر بنویس)" : ""}
      />
    </div>
  );
}

function Flag({ s, k, label }: { s: S; k: string; label: string }) {
  return (
    <label className="check">
      <input type="hidden" name={`_flag_${k}`} value="1" />
      <input type="checkbox" name={k} defaultChecked={s[k] === "1"} /> {label}
    </label>
  );
}

export default async function Settings() {
  const s = await getSettings();
  return (
    <>
      <h1>تنظیمات</h1>
      <div className="stack">
        <StateForm action={saveSettingsAction} className="card stack">
          <input type="hidden" name="_section" value="فروشگاه" />
          <b>🏬 فروشگاه و ارسال</b>
          <div className="grid2">
            <T s={s} k="shop_name" label="نام فروشگاه" />
            <T s={s} k="shop_tagline" label="شعار" />
            <T s={s} k="shop_phone" label="تلفن" />
            <T s={s} k="instagram" label="اینستاگرام" ltr />
            <div className="span2">
              <T s={s} k="shop_address" label="آدرس" />
            </div>
            <T s={s} k="shipping_fee" label="هزینه‌ی ارسال (تومان)" ltr />
            <T
              s={s}
              k="free_shipping_over"
              label="ارسال رایگان برای خرید بالای (تومان)"
              hint="۰ = همیشه هزینه‌ی ارسال"
              ltr
            />
          </div>
          <Submit>ذخیره</Submit>
        </StateForm>

        <StateForm action={saveSettingsAction} className="card stack">
          <input type="hidden" name="_section" value="باشگاه" />
          <b>🎁 امتیاز باشگاه مشتریان</b>
          <Flag
            s={s}
            k="club_points_enabled"
            label="امتیاز باشگاه فعال باشه (خاموش: امتیاز هدیه، گرفتن و خرج کردن امتیاز و بخش باشگاه از سایت حذف می‌شن)"
          />
          <div className="grid2">
            <T s={s} k="club_earn_per" label="به ازای هر چند تومان خرید ۱ امتیاز؟" ltr />
            <T s={s} k="club_point_value" label="ارزش هر امتیاز موقع خرج کردن (تومان)" ltr />
            <T s={s} k="club_welcome_points" label="امتیاز هدیه‌ی عضویت" ltr />
            <T s={s} k="club_max_redeem_percent" label="حداکثر درصد سفارش که با امتیاز پرداخت می‌شه" ltr />
          </div>
          <p className="muted" style={{ fontSize: ".82rem" }}>
            سطح‌ها: برنزی (×۱)، نقره‌ای از ۳ میلیون خرید (×۱.۵)، طلایی از ۸ میلیون (×۲). برای تغییر سطح‌ها فایل lib/club.ts
            رو ویرایش کن.
          </p>
          <Submit>ذخیره</Submit>
        </StateForm>

        <StateForm action={saveSettingsAction} className="card stack">
          <b>پرداخت و هماهنگی سفارش</b>
          <input type="hidden" name="_section" value="پرداخت" />
          <T s={s} k="card_number" label="شماره کارت" ltr hint="برای غیرفعال کردن کارت به کارت خالی بگذارید." />
          <T s={s} k="card_owner" label="نام صاحب کارت" />
          <small>برای سفارش تلفنی، تلفن فروشگاه را در بخش بالا وارد کنید. خالی بودن آن تماس را غیرفعال می‌کند.</small>
          <Submit>ذخیره پرداخت</Submit>
        </StateForm>

        <div className="card stack">
          <b>ترب و خروجی محصولات</b>
          <p>دامنه فروشگاه را در ترب ثبت کنید. قیمت و موجودی در صفحات محصول درج شده‌اند.</p>
          <a href="/sitemap.xml" dir="ltr">
            {siteUrl()}/sitemap.xml
          </a>
          <a href="/api/catalog">مشاهده JSON محصولات و شناسه‌ها</a>
          <a href="/api/catalog?format=csv">دانلود CSV محصولات</a>
        </div>
        <div className="card stack">
          <StateForm action={saveSettingsAction} className="stack">
            <b>دیجی‌کالا • تنوع‌های ثبت‌شده</b>
            <Secret s={s} k="dk_token" label="توکن دسترسی فروشنده" />
            <div className="field">
              <label>هر خط شناسه محصول سایت، سپس دو نقطه و شناسه تنوع دیجی‌کالا</label>
              <textarea name="dk_map" dir="ltr" defaultValue={s.dk_map} placeholder="12:12345678" />
            </div>
            <small>ابتدا با یک کالا آزمایش کنید. ارسال، قیمت به ریال و موجودی فروشنده را تغییر می‌دهد.</small>
            <Submit>ذخیره تنظیمات دیجی‌کالا</Submit>
          </StateForm>
          <StateForm action={publishCatalog}>
            <input type="hidden" name="channel" value="dk" />
            <Submit>ارسال قیمت و موجودی به دیجی‌کالا</Submit>
          </StateForm>
        </div>
        <div className="card stack">
          <StateForm action={saveSettingsAction} className="stack">
            <b>اسنپ‌مارکت • ارسال از طریق واسط</b>
            <small>
              نیاز به واسط سازگار با قالب JSON فروشگاه دارد. آدرس آن در متغیر SNAPPMARKET_BRIDGE_URL سرور تنظیم می‌شود.
            </small>
            <Secret s={s} k="snappmarket_token" label="توکن واسط" />
            <Submit>ذخیره توکن واسط</Submit>
          </StateForm>
          <StateForm action={publishCatalog}>
            <input type="hidden" name="channel" value="snapp" />
            <Submit>ارسال محصولات به واسط</Submit>
          </StateForm>
        </div>
        <div className="card stack">
          <b>🛍️ اتصال به غرفه‌ی باسلام</b>
          <ol className="muted" style={{ fontSize: ".85rem", paddingInlineStart: 18, listStyle: "decimal" }}>
            <li>
              تو developers.basalam.com/panel/tokens یک «توکن دسترسی شخصی» با دسترسی مدیریت محصولات غرفه بساز و این‌جا وارد
              کن.
            </li>
            <li>ذخیره کن و «تست اتصال» رو بزن؛ شناسه‌ی غرفه خودکار پر می‌شه.</li>
            <li>با «جستجوی دسته» شناسه‌ی دسته‌ی باسلام (مثلاً قهوه) رو پیدا کن و وارد کن.</li>
            <li>
              از صفحه‌ی هر محصول «ارسال به باسلام» یا از لیست محصولات «ارسال همه» رو بزن. عکس محصول هم خودکار آپلود می‌شه.
            </li>
          </ol>
          <StateForm action={saveSettingsAction}>
            <input type="hidden" name="_section" value="باسلام" />
            <div className="grid2">
              <Secret s={s} k="basalam_token" label="توکن دسترسی (Access Token)" />
              <T s={s} k="basalam_vendor_id" label="شناسه‌ی غرفه (Vendor ID)" hint="با تست اتصال خودکار پر می‌شه" ltr />
              <T s={s} k="basalam_category_id" label="شناسه‌ی دسته‌بندی باسلام" ltr />
              <div className="field">
                <label>واحد قیمت در باسلام</label>
                <select name="basalam_price_unit" defaultValue={s.basalam_price_unit || "rial"}>
                  <option value="rial">ریال (قیمت سایت × ۱۰)</option>
                  <option value="toman">تومان (همون قیمت سایت)</option>
                </select>
                <small>بعد از ارسال اولین محصول، قیمتش رو تو باسلام چک کن؛ اگه ۱۰ برابر بود اینو عوض کن.</small>
              </div>
              <div className="field">
                <label>واحد فروش</label>
                <select name="basalam_unit_type" defaultValue={s.basalam_unit_type || "6304"}>
                  <option value="6304">عدد (هر بسته)</option>
                  <option value="6306">گرم</option>
                  <option value="6305">کیلوگرم</option>
                </select>
              </div>
              <T s={s} k="basalam_preparation_days" label="زمان آماده‌سازی (روز)" ltr />
              <div className="span2">
                <T s={s} k="basalam_base_url" label="آدرس API" ltr />
              </div>
            </div>
            <Submit className="btn sm">ذخیره</Submit>
          </StateForm>
          <StateForm action={basalamTestAction} className="row">
            <Submit className="btn light sm">🔌 تست اتصال باسلام</Submit>
          </StateForm>
          <StateForm action={basalamCategoryAction} className="stack">
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input className="input" name="q" placeholder="جستجوی دسته‌ی باسلام، مثلاً: قهوه" />
              <Submit className="btn light sm">جستجوی دسته</Submit>
            </div>
          </StateForm>
        </div>

        <StateForm action={adminPasswordAction} className="card stack">
          <b>🔐 تغییر رمز مدیر</b>
          <div className="grid2">
            <div className="field">
              <label>رمز فعلی</label>
              <input name="current" type="password" required dir="ltr" />
            </div>
            <div className="field">
              <label>رمز جدید (حداقل ۸ کاراکتر)</label>
              <input name="next" type="password" required minLength={8} dir="ltr" />
            </div>
          </div>
          <Submit>تغییر رمز</Submit>
        </StateForm>
      </div>
    </>
  );
}
