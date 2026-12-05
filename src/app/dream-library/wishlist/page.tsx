"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  MONTHS,
  amazonSearchUrl,
  banStatus,
  bolSearchUrl,
  daysBetween,
  formatDate,
  formatMoney,
  isHttpsUrl,
  normalizeKey,
  parseMoney,
  todayKey,
  type Ownership,
} from "@/lib/library";

type Book = {
  id: string;
  title: string;
  author: string;
  status: string;
  cover_id: number | null;
  custom_cover_url: string | null;
  ownership: Ownership | null;
  price: number | null;
  purchased_on: string | null;
  shop_url: string | null;
};

type Budget = {
  budget: number | null;
  savings: number | null;
  books_per_month_goal: number | null;
  ban_start: string | null;
  ban_end: string | null;
  ban_note: string | null;
};

const inputClass =
  "w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:border-[#8B6F47]";

function Cover({ book }: { book: Book }) {
  const [failed, setFailed] = useState(false);

  const src = book.custom_cover_url
    ? book.custom_cover_url
    : book.cover_id != null && book.cover_id > 0
      ? `https://covers.openlibrary.org/b/id/${book.cover_id}-M.jpg`
      : null;

  return (
    <div className="flex h-36 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#E8DDCC] shadow">
      {src && !failed ? (
        <img
          src={src}
          alt={`Cover of ${book.title}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="p-2 text-center font-serif text-xs text-[#554536]">
          {book.title}
        </span>
      )}
    </div>
  );
}

function WishlistContent() {
  const router = useRouter();

  const [year, setYear] = useState(new Date().getFullYear());
  const [userId, setUserId] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [links, setLinks] = useState({ amazon: "", bol: "" });
  const [form, setForm] = useState({
    budget: "",
    savings: "",
    perMonth: "",
    banStart: "",
    banEnd: "",
    banNote: "",
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [addTitle, setAddTitle] = useState("");
  const [addAuthor, setAddAuthor] = useState("");
  const [addPrice, setAddPrice] = useState("");
  const [addUrl, setAddUrl] = useState("");
  const [bulkText, setBulkText] = useState("");

  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [buyPrice, setBuyPrice] = useState("");
  const [buyDate, setBuyDate] = useState("");

  const load = useCallback(async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    setUserId(user.id);

    const { data: bookRows, error: booksError } = await supabase
      .from("books")
      .select(
        "id, title, author, status, cover_id, custom_cover_url, ownership, price, purchased_on, shop_url"
      )
      .eq("owner_id", user.id);

    const { data: budgetRow } = await supabase
      .from("library_budgets")
      .select("budget, savings, books_per_month_goal, ban_start, ban_end, ban_note")
      .eq("user_id", user.id)
      .eq("year", year)
      .maybeSingle();

    const { data: settingsRow } = await supabase
      .from("library_settings")
      .select("amazon_wishlist_url, bol_wishlist_url")
      .eq("user_id", user.id)
      .maybeSingle();

    if (booksError) {
      setError("Couldn't load your books: " + booksError.message);
      setLoading(false);
      return;
    }

    const loadedBudget = (budgetRow as Budget | null) ?? null;

    setBooks((bookRows ?? []) as Book[]);
    setBudget(loadedBudget);
    setLinks({
      amazon: (settingsRow?.amazon_wishlist_url as string | null) ?? "",
      bol: (settingsRow?.bol_wishlist_url as string | null) ?? "",
    });
    setForm({
      budget: loadedBudget?.budget != null ? String(loadedBudget.budget) : "",
      savings: loadedBudget?.savings != null ? String(loadedBudget.savings) : "",
      perMonth:
        loadedBudget?.books_per_month_goal != null
          ? String(loadedBudget.books_per_month_goal)
          : "",
      banStart: loadedBudget?.ban_start ?? "",
      banEnd: loadedBudget?.ban_end ?? "",
      banNote: loadedBudget?.ban_note ?? "",
    });
    setLoading(false);
  }, [router, year]);

  useEffect(() => {
    void load();
  }, [load]);

  function setField(name: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  const wishlist = useMemo(
    () =>
      books
        .filter((book) => book.ownership === "wishlist")
        .sort((a, b) =>
          a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true })
        ),
    [books]
  );

  const boughtThisYear = useMemo(
    () =>
      books.filter(
        (book) =>
          book.ownership === "owned" && book.purchased_on?.startsWith(`${year}-`)
      ),
    [books, year]
  );

  const wishTotal = wishlist.reduce((sum, book) => sum + (book.price ?? 0), 0);
  const spent = boughtThisYear.reduce((sum, book) => sum + (book.price ?? 0), 0);
  const left = budget?.budget != null ? budget.budget - spent : null;

  const monthCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0);
    boughtThisYear.forEach((book) => {
      const month = Number((book.purchased_on as string).slice(5, 7));
      if (month >= 1 && month <= 12) counts[month - 1]++;
    });
    return counts;
  }, [boughtThisYear]);

  const perMonthGoal = budget?.books_per_month_goal ?? null;
  const chartMax = Math.max(1, perMonthGoal ?? 0, ...monthCounts);

  const ban = banStatus(budget?.ban_start, budget?.ban_end);
  const banBreaks =
    budget?.ban_start && budget.ban_end
      ? books.filter(
          (book) =>
            book.ownership === "owned" &&
            book.purchased_on &&
            book.purchased_on >= (budget.ban_start as string) &&
            book.purchased_on <= (budget.ban_end as string)
        ).length
      : 0;

  function banWarning(date: string) {
    if (
      budget?.ban_start &&
      budget.ban_end &&
      date >= budget.ban_start &&
      date <= budget.ban_end
    ) {
      return `That date is inside your book-buying ban (${formatDate(budget.ban_start)} to ${formatDate(budget.ban_end)}). Mark it as bought anyway?`;
    }
    return "";
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;

    const budgetValue = parseMoney(form.budget);
    const savingsValue = parseMoney(form.savings);

    if (budgetValue === "invalid" || savingsValue === "invalid") {
      setError("Please enter valid amounts, for example 250 or 12.50.");
      return;
    }

    const perMonthText = form.perMonth.trim();
    const perMonth = perMonthText === "" ? null : Number(perMonthText);

    if (perMonth !== null && (!Number.isInteger(perMonth) || perMonth < 0 || perMonth > 1000)) {
      setError("Books per month must be a whole number.");
      return;
    }

    if (Boolean(form.banStart) !== Boolean(form.banEnd)) {
      setError("Please choose both a start and an end date for the ban, or neither.");
      return;
    }

    if (form.banStart && form.banEnd < form.banStart) {
      setError("The ban can't end before it starts.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const { error: saveError } = await supabase.from("library_budgets").upsert(
      {
        user_id: userId,
        year,
        budget: budgetValue,
        savings: savingsValue,
        books_per_month_goal: perMonth,
        ban_start: form.banStart || null,
        ban_end: form.banEnd || null,
        ban_note: form.banNote.trim() || null,
      },
      { onConflict: "user_id,year" }
    );

    setBusy(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setMessage(`Budget for ${year} saved.`);
    await load();
  }

  async function saveLinks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;

    const amazon = links.amazon.trim();
    const bol = links.bol.trim();

    if ((amazon && !isHttpsUrl(amazon)) || (bol && !isHttpsUrl(bol))) {
      setError("Wishlist links must be valid addresses starting with https://");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const { error: saveError } = await supabase.from("library_settings").upsert(
      {
        user_id: userId,
        amazon_wishlist_url: amazon || null,
        bol_wishlist_url: bol || null,
      },
      { onConflict: "user_id" }
    );

    setBusy(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setMessage("Wishlist links saved.");
  }

  function findExisting(title: string, author: string) {
    const key = normalizeKey(title);
    const authorKey = normalizeKey(author);

    return books.find(
      (book) =>
        normalizeKey(book.title) === key &&
        (!authorKey || normalizeKey(book.author) === authorKey)
    );
  }

  async function addOne(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || busy) return;

    const title = addTitle.trim();
    const author = addAuthor.trim() || "Unknown author";
    const price = parseMoney(addPrice);
    const url = addUrl.trim();

    if (!title) {
      setError("Please enter a title.");
      return;
    }

    if (price === "invalid") {
      setError("Please enter a valid price.");
      return;
    }

    if (url && !isHttpsUrl(url)) {
      setError("The shop link must start with https://");
      return;
    }

    const existing = findExisting(title, addAuthor.trim());

    if (existing?.ownership === "owned") {
      setError(`You already own "${existing.title}".`);
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const result = existing
      ? await supabase
          .from("books")
          .update({
            ownership: "wishlist",
            ...(price !== null ? { price } : {}),
            ...(url ? { shop_url: url } : {}),
          })
          .eq("id", existing.id)
          .eq("owner_id", userId)
      : await supabase.from("books").insert({
          owner_id: userId,
          title: title.slice(0, 300),
          author: author.slice(0, 300),
          status: "Want to read",
          rating: 0,
          ownership: "wishlist",
          price,
          shop_url: url || null,
        });

    setBusy(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setMessage(
      existing
        ? `"${existing.title}" was already in your library, so it's now on your wishlist.`
        : `"${title}" was added to your wishlist.`
    );
    setAddTitle("");
    setAddAuthor("");
    setAddPrice("");
    setAddUrl("");
    await load();
  }

  async function addBulk() {
    if (!userId || busy) return;

    const lines = bulkText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    if (lines.length > 100) {
      setError("Please paste at most 100 lines at a time.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const seen = new Set<string>();
    const toInsert: Record<string, unknown>[] = [];
    const toLink: Book[] = [];
    let alreadyOwned = 0;

    for (const line of lines) {
      const cut = line.lastIndexOf(" - ");
      const title = (cut > 0 ? line.slice(0, cut) : line).trim();
      const author = cut > 0 ? line.slice(cut + 3).trim() : "";

      if (!title) continue;

      const key = normalizeKey(title);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const existing = findExisting(title, author);

      if (existing) {
        if (existing.ownership === "owned") alreadyOwned++;
        else if (existing.ownership !== "wishlist") toLink.push(existing);
        continue;
      }

      toInsert.push({
        owner_id: userId,
        title: title.slice(0, 300),
        author: (author || "Unknown author").slice(0, 300),
        status: "Want to read",
        rating: 0,
        ownership: "wishlist",
      });
    }

    if (toInsert.length > 0) {
      const { error: insertError } = await supabase.from("books").insert(toInsert);

      if (insertError) {
        setBusy(false);
        setError(insertError.message);
        return;
      }
    }

    for (const book of toLink) {
      await supabase
        .from("books")
        .update({ ownership: "wishlist" })
        .eq("id", book.id)
        .eq("owner_id", userId);
    }

    setBusy(false);
    setBulkText("");
    setMessage(
      `${toInsert.length} new books added, ${toLink.length} existing books moved to your wishlist` +
        (alreadyOwned > 0 ? `, ${alreadyOwned} skipped because you own them.` : ".")
    );
    await load();
  }

  function startBuying(book: Book) {
    setBuyingId(book.id);
    setBuyPrice(book.price == null ? "" : String(book.price));
    setBuyDate(todayKey());
    setError("");
  }

  async function markBought(book: Book) {
    if (!userId || busy) return;

    const price = parseMoney(buyPrice);

    if (price === "invalid") {
      setError("Please enter a valid price.");
      return;
    }

    if (!buyDate) {
      setError("Please choose the date you bought it.");
      return;
    }

    const warning = banWarning(buyDate);
    if (warning && !window.confirm(warning)) return;

    setBusy(true);
    setError("");
    setMessage("");

    const { error: updateError } = await supabase
      .from("books")
      .update({ ownership: "owned", price, purchased_on: buyDate })
      .eq("id", book.id)
      .eq("owner_id", userId);

    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setBuyingId(null);
    setMessage(`"${book.title}" moved to your bookcase.`);
    await load();
  }

  async function takeOff(book: Book) {
    if (!userId || busy) return;
    if (!window.confirm(`Take "${book.title}" off your wishlist? It stays in your library.`)) {
      return;
    }

    setBusy(true);
    const { error: updateError } = await supabase
      .from("books")
      .update({ ownership: null })
      .eq("id", book.id)
      .eq("owner_id", userId);
    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    await load();
  }

  const percentSaved =
    wishTotal > 0 && budget?.savings != null
      ? Math.min(100, Math.round((budget.savings / wishTotal) * 100))
      : 0;

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-4 py-10 text-[#453B32] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/dream-library"
          className="text-sm text-[#806b55] transition hover:text-[#4b3828]"
        >
          ← Back to the dream library
        </Link>

        <header className="mb-6 mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm uppercase tracking-[0.2em] text-[#9B866A]">
              The Reading Nook
            </p>
            <h1 className="font-serif text-4xl">Wishlist and budget</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setYear((current) => current - 1)}
              className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm hover:bg-[#EEE6D9]"
            >
              ←
            </button>
            <span className="px-2 font-serif text-xl">{year}</span>
            <button
              type="button"
              onClick={() => setYear((current) => current + 1)}
              className="rounded-full border border-[#D8CCBA] px-4 py-2 text-sm hover:bg-[#EEE6D9]"
            >
              →
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mb-4 text-sm text-green-800">
            {message}
          </p>
        )}

        {loading ? (
          <p>Opening your wishlist...</p>
        ) : (
          <div className="space-y-6">
            {ban !== "none" && budget?.ban_start && budget.ban_end && (
              <section
                className={`rounded-2xl border p-5 ${
                  ban === "active"
                    ? "border-[#E4B9A8] bg-[#FFF1EA]"
                    : "border-[#E5D8C5] bg-white/80"
                }`}
              >
                <h2 className="font-serif text-xl">
                  {ban === "active" && "🚫 Book-buying ban active"}
                  {ban === "upcoming" && "Book-buying ban coming up"}
                  {ban === "ended" && "Book-buying ban finished"}
                </h2>
                <p className="mt-1 text-sm text-[#786956]">
                  {formatDate(budget.ban_start)} → {formatDate(budget.ban_end)}
                  {ban === "active" &&
                    ` · ${daysBetween(todayKey(), budget.ban_end) + 1} days to go`}
                  {budget.ban_note && ` · ${budget.ban_note}`}
                </p>
                {banBreaks > 0 && (
                  <p className="mt-2 text-sm text-[#B46D51]">
                    {banBreaks} {banBreaks === 1 ? "book was" : "books were"}{" "}
                    bought during the ban.
                  </p>
                )}
                {banBreaks === 0 && ban !== "upcoming" && (
                  <p className="mt-2 text-sm text-[#65795A]">
                    No books bought during the ban so far.
                  </p>
                )}
              </section>
            )}

            <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
              <h2 className="font-serif text-2xl">Budget {year}</h2>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-[#FAF5ED] p-4">
                  <p className="text-xs text-[#8C7D6A]">Budget</p>
                  <p className="mt-1 font-serif text-xl">
                    {budget?.budget != null ? formatMoney(budget.budget) : "Not set"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF5ED] p-4">
                  <p className="text-xs text-[#8C7D6A]">Spent</p>
                  <p className="mt-1 font-serif text-xl">{formatMoney(spent)}</p>
                </div>
                <div className="rounded-xl bg-[#FAF5ED] p-4">
                  <p className="text-xs text-[#8C7D6A]">Left</p>
                  <p
                    className={`mt-1 font-serif text-xl ${
                      left != null && left < 0 ? "text-red-700" : ""
                    }`}
                  >
                    {left != null ? formatMoney(left) : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF5ED] p-4">
                  <p className="text-xs text-[#8C7D6A]">Books bought</p>
                  <p className="mt-1 font-serif text-xl">{boughtThisYear.length}</p>
                </div>
              </div>

              {budget?.savings != null && (
                <div className="mt-5">
                  <div className="flex justify-between text-sm">
                    <span>
                      Saved for my wishlist: {formatMoney(budget.savings)}
                    </span>
                    <span className="text-[#8C7D6A]">
                      wishlist total {formatMoney(wishTotal)}
                    </span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#E8DDCC]">
                    <div
                      className="h-full rounded-full bg-[#8A9A78]"
                      style={{ width: `${percentSaved}%` }}
                    />
                  </div>
                </div>
              )}

              <h3 className="mt-6 font-serif text-lg">Books bought per month</h3>
              <div className="relative mt-3 flex h-32 gap-2">
                {perMonthGoal != null && perMonthGoal > 0 && (
                  <div
                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#B46D51]"
                    style={{ bottom: `${(perMonthGoal / chartMax) * 100}%` }}
                  />
                )}
                {monthCounts.map((count, index) => {
                  const pct = (count / chartMax) * 100;
                  return (
                    <div key={index} className="relative h-full flex-1">
                      <div
                        className="absolute bottom-0 w-full rounded-t bg-[#8A9A78]"
                        style={{ height: `${pct}%` }}
                      />
                      {count > 0 && (
                        <span
                          className="absolute w-full text-center text-[10px] text-[#8C7D6A]"
                          style={{ bottom: `calc(${pct}% + 2px)` }}
                        >
                          {count}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex gap-2">
                {MONTHS.map((month) => (
                  <span
                    key={month}
                    className="flex-1 text-center text-[10px] text-[#8C7D6A]"
                  >
                    {month}
                  </span>
                ))}
              </div>
              {perMonthGoal != null && perMonthGoal > 0 && (
                <p className="mt-2 text-xs text-[#B46D51]">
                  Dashed line: my goal of {perMonthGoal} per month
                </p>
              )}
              <p className="mt-3 text-xs text-[#8C7D6A]">
                Spending counts books marked &quot;I own it&quot; with a
                &quot;Bought on&quot; date in {year}.
              </p>

              <form onSubmit={saveBudget} className="mt-6 space-y-4 border-t border-[#EEE2D1] pt-5">
                <h3 className="font-serif text-lg">Edit budget and ban</h3>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="block text-sm">
                    Budget for {year} (€)
                    <input
                      value={form.budget}
                      onChange={(event) => setField("budget", event.target.value)}
                      inputMode="decimal"
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                  <label className="block text-sm">
                    Saved for my wishlist (€)
                    <input
                      value={form.savings}
                      onChange={(event) => setField("savings", event.target.value)}
                      inputMode="decimal"
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                  <label className="block text-sm">
                    Books per month goal
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={form.perMonth}
                      onChange={(event) => setField("perMonth", event.target.value)}
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="block text-sm">
                    Buying ban starts
                    <input
                      type="date"
                      value={form.banStart}
                      onChange={(event) => setField("banStart", event.target.value)}
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                  <label className="block text-sm">
                    Buying ban ends
                    <input
                      type="date"
                      value={form.banEnd}
                      min={form.banStart || undefined}
                      onChange={(event) => setField("banEnd", event.target.value)}
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                  <label className="block text-sm">
                    Note (optional)
                    <input
                      value={form.banNote}
                      onChange={(event) => setField("banNote", event.target.value)}
                      maxLength={200}
                      placeholder="e.g. read my TBR first"
                      className={`mt-1 ${inputClass}`}
                    />
                  </label>
                </div>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-50"
                  >
                    Save
                  </button>
                  {(form.banStart || form.banEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setField("banStart", "");
                        setField("banEnd", "");
                        setField("banNote", "");
                      }}
                      className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm"
                    >
                      Clear the ban dates
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#8C7D6A]">
                  Clearing only removes the dates once you click Save.
                </p>
              </form>
            </section>

            <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
              <h2 className="font-serif text-2xl">
                Wishlist ({wishlist.length}) · {formatMoney(wishTotal)}
              </h2>

              {wishlist.length === 0 ? (
                <p className="mt-3 text-sm italic text-[#786956]">
                  Nothing on your wishlist yet. Add a book below, or set a book
                  to &quot;Want to buy&quot; in its edit form.
                </p>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {wishlist.map((book) => (
                    <article
                      key={book.id}
                      className="flex gap-4 rounded-2xl border border-[#EBE2D5] bg-[#FAF5ED] p-4"
                    >
                      <Cover book={book} />

                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/books/${book.id}`}
                          className="font-serif text-lg leading-snug hover:underline"
                        >
                          {book.title}
                        </Link>
                        <p className="text-sm text-[#75634D]">{book.author}</p>
                        <p className="mt-1 text-sm font-medium">
                          {book.price != null ? formatMoney(book.price) : "No price yet"}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          {book.shop_url && (
                            <a
                              href={book.shop_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline"
                            >
                              Shop link ↗
                            </a>
                          )}
                          <a
                            href={bolSearchUrl(book.title, book.author)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            bol.com ↗
                          </a>
                          <a
                            href={amazonSearchUrl(book.title, book.author)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            Amazon ↗
                          </a>
                        </div>

                        {buyingId === book.id ? (
                          <div className="mt-3 space-y-2">
                            <input
                              value={buyPrice}
                              onChange={(event) => setBuyPrice(event.target.value)}
                              inputMode="decimal"
                              placeholder="Price paid (€)"
                              className={inputClass}
                            />
                            <input
                              type="date"
                              value={buyDate}
                              onChange={(event) => setBuyDate(event.target.value)}
                              className={inputClass}
                            />
                            <div className="flex gap-3 text-xs">
                              <button
                                type="button"
                                onClick={() => void markBought(book)}
                                disabled={busy}
                                className="rounded-full bg-[#65795A] px-4 py-2 text-white disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setBuyingId(null)}
                                className="underline"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-3 flex flex-wrap gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => startBuying(book)}
                              className="rounded-full bg-[#65795A] px-4 py-2 text-white hover:bg-[#536849]"
                            >
                              I bought it
                            </button>
                            <button
                              type="button"
                              onClick={() => void takeOff(book)}
                              disabled={busy}
                              className="text-red-700 underline disabled:opacity-50"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <form onSubmit={addOne} className="mt-8 space-y-3 border-t border-[#EEE2D1] pt-5">
                <h3 className="font-serif text-lg">Add a book to the wishlist</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={addTitle}
                    onChange={(event) => setAddTitle(event.target.value)}
                    placeholder="Title"
                    className={inputClass}
                  />
                  <input
                    value={addAuthor}
                    onChange={(event) => setAddAuthor(event.target.value)}
                    placeholder="Author (optional)"
                    className={inputClass}
                  />
                  <input
                    value={addPrice}
                    onChange={(event) => setAddPrice(event.target.value)}
                    inputMode="decimal"
                    placeholder="Expected price (€, optional)"
                    className={inputClass}
                  />
                  <input
                    type="url"
                    value={addUrl}
                    onChange={(event) => setAddUrl(event.target.value)}
                    placeholder="Shop link (optional)"
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-50"
                >
                  Add to wishlist
                </button>
                <p className="text-xs text-[#8C7D6A]">
                  A book you already have in your library is moved to the
                  wishlist instead of being added twice. New books are added to
                  your library as &quot;Want to read&quot;, and the homepage finds
                  their covers.
                </p>
              </form>

              <div className="mt-8 space-y-3 border-t border-[#EEE2D1] pt-5">
                <h3 className="font-serif text-lg">Paste a list of titles</h3>
                <p className="text-sm text-[#786956]">
                  One book per line, as <em>Title - Author</em> (the author is
                  optional). Copy the titles from your Amazon or bol.com
                  wishlist page and paste them here.
                </p>
                <textarea
                  value={bulkText}
                  onChange={(event) => setBulkText(event.target.value)}
                  rows={5}
                  placeholder={"Fourth Wing - Rebecca Yarros\nThe Housemaid"}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => void addBulk()}
                  disabled={busy || !bulkText.trim()}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
                >
                  Add these books
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E5D8C5] bg-white/80 p-6">
              <h2 className="font-serif text-2xl">My shop wishlists</h2>
              <p className="mt-2 text-sm text-[#786956]">
                Save the links to your wishlists on other sites. They can&apos;t
                be imported automatically, but they&apos;re one click away here.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                {links.amazon && isHttpsUrl(links.amazon) && (
                  <a
                    href={links.amazon}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39]"
                  >
                    Open my Amazon wishlist ↗
                  </a>
                )}
                {links.bol && isHttpsUrl(links.bol) && (
                  <a
                    href={links.bol}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#75634D] px-5 py-3 text-sm text-white hover:bg-[#5D4C39]"
                  >
                    Open my bol.com wishlist ↗
                  </a>
                )}
              </div>

              <form onSubmit={saveLinks} className="mt-4 space-y-3">
                <input
                  type="url"
                  value={links.amazon}
                  onChange={(event) =>
                    setLinks((current) => ({ ...current, amazon: event.target.value }))
                  }
                  placeholder="Link to my Amazon wishlist"
                  className={inputClass}
                />
                <input
                  type="url"
                  value={links.bol}
                  onChange={(event) =>
                    setLinks((current) => ({ ...current, bol: event.target.value }))
                  }
                  placeholder="Link to my bol.com wishlist"
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm hover:bg-[#EEE6D9] disabled:opacity-50"
                >
                  Save links
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

export default function WishlistPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F8F5EE] p-8 text-[#453B32]">
          Opening your wishlist...
        </main>
      }
    >
      <WishlistContent />
    </Suspense>
  );
}