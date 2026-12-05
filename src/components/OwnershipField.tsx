"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  OWNERSHIP_OPTIONS,
  banStatus,
  isHttpsUrl,
  parseMoney,
  todayKey,
  type Ownership,
} from "@/lib/library";

type Row = {
  ownership: Ownership | null;
  price: number | null;
  purchased_on: string | null;
  shop_url: string | null;
};

const inputClass =
  "w-full rounded-lg border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

export default function OwnershipField({ bookId }: { bookId: string }) {
  const [row, setRow] = useState<Row | null>(null);
  const [price, setPrice] = useState("");
  const [shopUrl, setShopUrl] = useState("");
  const [ban, setBan] = useState<{ start: string | null; end: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  function applyRow(next: Row) {
    setRow(next);
    setPrice(next.price == null ? "" : String(next.price));
    setShopUrl(next.shop_url ?? "");
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data, error: loadError } = await supabase
        .from("books")
        .select("ownership, price, purchased_on, shop_url")
        .eq("id", bookId)
        .maybeSingle();

      const { data: budget } = await supabase
        .from("library_budgets")
        .select("ban_start, ban_end")
        .eq("year", new Date().getFullYear())
        .maybeSingle();

      if (cancelled) return;

      if (loadError) {
        setError("Couldn't load the physical library details: " + loadError.message);
        return;
      }

      applyRow(
        (data as Row | null) ?? {
          ownership: null,
          price: null,
          purchased_on: null,
          shop_url: null,
        }
      );
      setBan(
        budget
          ? {
              start: budget.ban_start as string | null,
              end: budget.ban_end as string | null,
            }
          : null
      );
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  async function save(patch: Partial<Row>) {
    setSaving(true);
    setError("");
    setSaved(false);

    const { data, error: updateError } = await supabase
      .from("books")
      .update(patch)
      .eq("id", bookId)
      .select("ownership, price, purchased_on, shop_url")
      .single();

    setSaving(false);

    if (updateError || !data) {
      setError(updateError?.message ?? "Couldn't save.");
      return;
    }

    applyRow(data as Row);
    setSaved(true);
  }

  async function changeOwnership(value: string) {
    const next = (value || null) as Ownership | null;

    if (
      next === "owned" &&
      row?.ownership !== "owned" &&
      banStatus(ban?.start, ban?.end) === "active" &&
      !window.confirm(
        `Your book-buying ban is active until ${ban?.end}. Mark this book as owned anyway?`
      )
    ) {
      return;
    }

    const patch: Partial<Row> = { ownership: next };

    if (next === "owned" && row?.ownership === "wishlist" && !row.purchased_on) {
      patch.purchased_on = todayKey();
    }

    await save(patch);
  }

  async function savePrice() {
    if (!row) return;
    const parsed = parseMoney(price);

    if (parsed === "invalid") {
      setError("Please enter a valid price, for example 12.99");
      return;
    }

    if (parsed === row.price) return;
    await save({ price: parsed });
  }

  async function saveUrl() {
    if (!row) return;
    const text = shopUrl.trim();

    if (text && !isHttpsUrl(text)) {
      setError("The shop link must be a valid address starting with https://");
      return;
    }

    if ((text || null) === row.shop_url) return;
    await save({ shop_url: text || null });
  }

  function noEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
    }
  }

  if (!row) {
    return error ? (
      <p role="alert" className="text-xs text-red-700">
        {error}
      </p>
    ) : null;
  }

  return (
    <div className={`space-y-3 ${saving ? "opacity-60" : ""}`}>
      <div>
        <p className="mb-1 block text-sm text-[#75634D]">Physical library</p>
        <select
          value={row.ownership ?? ""}
          onChange={(event) => void changeOwnership(event.target.value)}
          disabled={saving}
          className={inputClass}
        >
          <option value="">Not tracked</option>
          {OWNERSHIP_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {(row.ownership === "owned" || row.ownership === "wishlist") && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-[#75634D]">
            {row.ownership === "owned" ? "Price paid (€)" : "Expected price (€)"}
            <input
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              onBlur={() => void savePrice()}
              onKeyDown={noEnter}
              inputMode="decimal"
              placeholder="e.g. 12.99"
              className={`mt-1 ${inputClass}`}
            />
          </label>

          {row.ownership === "owned" && (
            <label className="block text-xs text-[#75634D]">
              Bought on
              <input
                type="date"
                value={row.purchased_on ?? ""}
                onChange={(event) =>
                  void save({ purchased_on: event.target.value || null })
                }
                className={`mt-1 ${inputClass}`}
              />
            </label>
          )}
        </div>
      )}

      {row.ownership === "owned" && (
        <p className="text-xs text-[#8C7D6A]">
          Leave the date empty for books you already had, so they aren&apos;t
          counted as spending this year.
        </p>
      )}

      {row.ownership === "wishlist" && (
        <label className="block text-xs text-[#75634D]">
          Link to the shop (optional)
          <input
            type="url"
            value={shopUrl}
            onChange={(event) => setShopUrl(event.target.value)}
            onBlur={() => void saveUrl()}
            onKeyDown={noEnter}
            placeholder="https://..."
            className={`mt-1 ${inputClass}`}
          />
        </label>
      )}

      <p className="text-xs text-[#8C7D6A]">
        Saves straight away, even if you click Cancel on the form.
        {saved && <span className="ml-2 text-[#65795A]">Saved ✓</span>}
      </p>

      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}