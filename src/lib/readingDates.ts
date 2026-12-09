import { supabase } from "@/lib/supabase";
import { todayKey } from "@/lib/library";

// Returns an error message, or "" when it worked.

/** The book just became "Reading": its open reading starts today (or a new one is made). */
export async function startReadingToday(bookId: string): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return "Please log in again.";

  const today = todayKey();

  const { data: open, error } = await supabase
    .from("book_readings")
    .select("id")
    .eq("book_id", bookId)
    .is("end_date", null)
    .order("start_date", { ascending: false })
    .limit(1);

  if (error) return error.message;

  if (open && open.length > 0) {
    const { error: updateError } = await supabase
      .from("book_readings")
      .update({ start_date: today })
      .eq("id", open[0].id);
    return updateError?.message ?? "";
  }

  const { error: insertError } = await supabase
    .from("book_readings")
    .insert({ book_id: bookId, owner_id: user.id, start_date: today, end_date: null });
  return insertError?.message ?? "";
}

/** Finish a book today: closes the open reading, sets the status to Read. */
export async function finishReadingToday(
  bookId: string,
  totalPages: number | null
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return "Please log in again.";

  const today = todayKey();

  const { data: open, error } = await supabase
    .from("book_readings")
    .select("id, start_date")
    .eq("book_id", bookId)
    .is("end_date", null)
    .order("start_date", { ascending: false })
    .limit(1);

  if (error) return error.message;

  if (open && open.length > 0) {
    const start = open[0].start_date as string;
    const { error: updateError } = await supabase
      .from("book_readings")
      .update({ end_date: today < start ? start : today })
      .eq("id", open[0].id);
    if (updateError) return updateError.message;
  } else {
    const { error: insertError } = await supabase
      .from("book_readings")
      .insert({ book_id: bookId, owner_id: user.id, start_date: today, end_date: today });
    if (insertError) return insertError.message;
  }

  const patch: Record<string, unknown> = { status: "Read" };
  if (totalPages) patch.current_page = totalPages;

  const { error: bookError } = await supabase
    .from("books")
    .update(patch)
    .eq("id", bookId)
    .eq("owner_id", user.id);

  return bookError?.message ?? "";
}