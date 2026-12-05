import { LuTag } from "react-icons/lu";
import { formatProgramPrice } from "@/lib/format-program-price";
import type { PublicOffer } from "@/lib/public-content-api";

export function ProgramPriceDisplay({ price, normalPrice, months, discountPercent, minimum = false, promotion }: { price: number | null; normalPrice?: number | null; months: number | string; discountPercent?: number; minimum?: boolean; promotion?: PublicOffer["promotion"] }) {
  const discounted = price != null && normalPrice != null && Number.isSafeInteger(price) && Number.isSafeInteger(normalPrice) && price >= 0 && price < normalPrice;
  const rate = promotion?.discount_percent ?? discountPercent;
  const validPercent = discounted && rate != null && Number.isFinite(rate) && rate > 0 && rate <= 100 && normalPrice - Math.round(normalPrice * rate / 100) === price;
  const percent = validPercent ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(rate) : null;
  return <div className="pricing-price-box">
    {promotion && percent && <div className="pricing-promo-badge">
      {promotion.name && <div className="pricing-promo-name" title={promotion.name}>{promotion.name}</div>}
      <b>{percent}%</b> DISKON
    </div>}
    {discounted && <div className="pricing-discount-row"><s>{formatProgramPrice(normalPrice)}</s>{!promotion && <span>{percent ? `Diskon ${percent}%` : `Hemat ${formatProgramPrice(normalPrice - price)}`}</span>}</div>}
    <span className="pricing-amount">{minimum && price != null && price > 0 && <span className="pricing-prefix">Mulai </span>}{formatProgramPrice(price)}</span>
    {price != null && price > 0 && <span className="pricing-period">/{months} bulan</span>}
    {promotion && discounted && <div className="pricing-promo-saving"><LuTag aria-hidden="true" /> Hemat Rp{(normalPrice - price).toLocaleString("id-ID")}</div>}
  </div>;
}
