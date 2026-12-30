"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import CoverField from "@/components/CoverField";
import { uploadCover } from "@/lib/uploadCover";
import StarRating from "@/components/StarRating";
import ReadingDates, {
  ReadingDatesDraft,
  type DraftReading,
} from "@/components/ReadingDates";
import PollNotifications from "@/components/PollNotifications";
import { FormatsRead } from "@/components/Formats";
import ClubBookLink from "@/components/ClubBookLink";
import OwnershipField from "@/components/OwnershipField";
import SeriesCelebration from "@/components/SeriesCelebration";
import SeriesBoosts from "@/components/SeriesBoosts";
import CurrentClubReads from "@/components/CurrentClubReads";
import MessageAlerts from "@/components/MessageAlerts";
import { finishReadingToday, startReadingToday } from "@/lib/readingDates";
import TbrCard from "@/components/TbrCard";
import OpenLibrarySearch, { type OLResult } from "@/components/OpenLibrarySearch";

type BookStatus = "Reading" | "Rereading" | "Read" | "Want to read" | "Stopped reading";

type Book = {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  reading_version: string | null;
  rating: number;
  genre: string | null;
  notes: string | null;
  coverId?: number | null;
  custom_cover_url?: string | null;
  custom_cover_path?: string | null;
  color: string;
  initials: string;
  total_pages: number | null;
  current_page: number;
};

function normalizeKey(value: string) {
  return value
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const bookColors = ["#9DAF91", "#CDAA88", "#B68E8A", "#8C9D78", "#D4B77D", "#6F777F"];

function decorateBook(book: {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  reading_version: string | null;
  rating: number;
  genre: string | null;
  notes: string | null;
  coverId?: number | null;
  custom_cover_url?: string | null;
  custom_cover_path?: string | null;
  total_pages: number | null;
  current_page: number;
}): Book {
  return {
    ...book,
    color: bookColors[book.title.length % bookColors.length],
    initials: book.title
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase(),
  };
}

export default function Home() {
  const router = useRouter();
  const [books, setBooks] = useState<Book[]>([]);

  const [coverSuggestions, setCoverSuggestions] = useState<
    Record<string, number[]>
    >({});
  const [savingCoverFor, setSavingCoverFor] = useState<string | null>(null);
  const [manualCoverUrl, setManualCoverUrl] = useState<Record<string, string>>({});
  const [uploadingCoverFor, setUploadingCoverFor] = useState<string | null>(null);

  const attemptedCoverLookups = useRef(new Set<string>());
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All books");

  const [readingDates, setReadingDates] = useState<Record<string, string>>({});
  const [dateOrder, setDateOrder] = useState<"newest" | "oldest">("newest");
  
  const filteredBooks = useMemo(() => {
  const query = search.trim().toLowerCase();

  const list = books.filter((book) => {
    const matchesSearch =
      book.title.toLowerCase().includes(query) ||
      book.author.toLowerCase().includes(query);

    const matchesStatus = filter === "All books" || book.status === filter;

    return matchesSearch && matchesStatus;
  });

  const byTitle = (a: Book, b: Book) =>
    a.title.localeCompare(b.title, undefined, {
      sensitivity: "base",
      numeric: true,
    });

  if (filter === "Reading" || filter === "Want to read" || filter === "Stopped reading") {
    return [...list].sort(byTitle);
  }

  if (filter === "Read" || filter === "Rereading") {
    return [...list].sort((a, b) => {
      const dateA = readingDates[a.id];
      const dateB = readingDates[b.id];

      if (!dateA && !dateB) return byTitle(a, b);
      if (!dateA) return 1;
      if (!dateB) return -1;

      const compared = dateA.localeCompare(dateB);
      if (compared === 0) return byTitle(a, b);

      return dateOrder === "newest" ? -compared : compared;
    });
  }

  return list;
}, [books, search, filter, readingDates, dateOrder]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [addMode, setAddMode] = useState<"search" | "manual">("search");
  const [searchStatus, setSearchStatus] = useState<BookStatus>("Want to read");
  const [searchMessage, setSearchMessage] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newStatus, setNewStatus] =
    useState<BookStatus>("Want to read");
  const [newRating, setNewRating] = useState(0);
  const [newGenre, setNewGenre] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const [newReadings, setNewReadings] = useState<DraftReading[]>([]);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editStatus, setEditStatus] = useState<BookStatus>("Want to read");
  const [editRating, setEditRating] = useState(0);
  const [editTotalPages, setEditTotalPages] = useState("");
  const [editCurrentPage, setEditCurrentPage] = useState("0");

  const [editGenre, setEditGenre] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [editRemoveCover, setEditRemoveCover] = useState(false);
  const [editCoverUrl, setEditCoverUrl] = useState("");

  const loadBooks = useCallback(async (ownerId: string) => {
    setIsLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("books")
      .select("id, title, author, status, rating, genre, notes, cover_id, custom_cover_url, custom_cover_path, reading_version, total_pages, current_page")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Couldn't load your books: ${error.message}`);
      setIsLoading(false);
      return;
    }

    
const loadedBooks = await Promise.all(
  (data ?? []).map(async (book) => {
    let signedCoverUrl: string | null = null;

    if (book.custom_cover_path) {
      const { data: signedData, error: signedError } =
        await supabase.storage
          .from("book-covers")
          .createSignedUrl(book.custom_cover_path, 3600);

      if (!signedError) {
        signedCoverUrl = signedData.signedUrl;
      }
    }

    return decorateBook({
      id: book.id,
      title: book.title,
      author: book.author,
      status: book.status as BookStatus,
      reading_version: book.reading_version,
      rating: book.rating,
      genre: book.genre,
      coverId: book.cover_id,
      custom_cover_url: signedCoverUrl ?? book.custom_cover_url,
      custom_cover_path: book.custom_cover_path,
      notes: book.notes,
      total_pages: book.total_pages,
      current_page: book.current_page,
    });
  })
);

setBooks(loadedBooks);

    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;

      if (error || !data.session) {
        router.replace("/login");
        return;
      }

      const currentUserId = data.session.user.id;
      setUserId(currentUserId);
      await loadBooks(currentUserId);
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setUserId(null);
        router.replace("/login");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadBooks, router]);

  
  
useEffect(() => {
  if (!userId || books.length === 0) return;

  let cancelled = false;

  async function findMissingCovers() {
    for (const book of books) {
      if (
        book.coverId != null ||
        attemptedCoverLookups.current.has(book.id)
      ) {
        continue;
      }

      attemptedCoverLookups.current.add(book.id);

      try {
        const params = new URLSearchParams({
          title: book.title,
          author:
            book.author === "Unknown author" ? "" : book.author,
          fields: "title,author_name,cover_i,language",
          limit: "10",
        });

        const response = await fetch(
          `https://openlibrary.org/search.json?${params.toString()}`
        );

        if (!response.ok) continue;

        const result: {
          docs?: {
            title?: string;
            author_name?: string[];
            cover_i?: number;
            language?: string[];
          }[];
        } = await response.json();

        const normalize = (value: string) =>
          value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

        const wantedTitle = normalize(book.title);
        const wantedAuthor = normalize(book.author);

        const candidates = (result.docs ?? []).filter((candidate) => {
          if (
            typeof candidate.cover_i !== "number" ||
            !candidate.title
          ) {
            return false;
          }

          const foundTitle = normalize(candidate.title);

          const titleMatches =
            foundTitle === wantedTitle ||
            foundTitle.includes(wantedTitle) ||
            wantedTitle.includes(foundTitle);

          if (!titleMatches) return false;

          if (book.author !== "Unknown author") {
            const authors = candidate.author_name ?? [];

            const authorMatches = authors.some((author) => {
              const foundAuthor = normalize(author);

              return (
                foundAuthor === wantedAuthor ||
                foundAuthor.includes(wantedAuthor) ||
                wantedAuthor.includes(foundAuthor)
              );
            });

            if (!authorMatches) return false;
          }

          return true;
        });

        // Prefer English editions, then show other matching editions.
const sortedCandidates = [...candidates].sort((a, b) => {
  const aEnglish = a.language?.includes("eng") ? 1 : 0;
  const bEnglish = b.language?.includes("eng") ? 1 : 0;
  return bEnglish - aEnglish;
});

const coverIds = Array.from(
  new Set(
    sortedCandidates
      .map((candidate) => candidate.cover_i)
      .filter((id): id is number => typeof id === "number")
  )
);

if (!cancelled && coverIds.length > 0) {
  setCoverSuggestions((current) => ({
    ...current,
    [book.id]: coverIds,
  }));
}
      } catch (error) {
        console.error("Couldn't look up book cover:", {
          book: book.title,
          errorMessage:
          error instanceof Error ? error.message : String(error),
      });
    }
  }
}

  void findMissingCovers();

  return () => {
    cancelled = true;
  };
}, [books, userId]);

useEffect(() => {
  if (!userId || editingBookId !== null) return;

  const ownerId = userId;
  let cancelled = false;

  async function loadReadingDates() {
    const { data, error } = await supabase
      .from("book_readings")
      .select("book_id, start_date, end_date")
      .eq("owner_id", ownerId);

    if (cancelled || error) return;

    const latest: Record<string, string> = {};

    for (const row of data ?? []) {
      const date = (row.end_date ?? row.start_date) as string;
      const bookId = row.book_id as string;

      if (!latest[bookId] || date > latest[bookId]) {
        latest[bookId] = date;
      }
    }

    setReadingDates(latest);
  }

  void loadReadingDates();

  return () => {
    cancelled = true;
  };
}, [userId, editingBookId, books.length]);


async function approveCover(book: Book) {
  const coverId = coverSuggestions[book.id]?.[0];

  if (coverId == null || !userId || savingCoverFor !== null) return;

  setSavingCoverFor(book.id);
  setMessage("");

  try {
    const { error } = await supabase
      .from("books")
      .update({ cover_id: coverId })
      .eq("id", book.id)
      .eq("owner_id", userId);

    if (error) {
      setMessage(`Couldn't save the cover: ${error.message}`);
      return;
    }

    setBooks((current) =>
      current.map((item) =>
        item.id === book.id ? { ...item, coverId } : item
      )
    );

    setCoverSuggestions((current) => {
      const next = { ...current };
      delete next[book.id];
      return next;
    });

    setMessage(`Cover saved for "${book.title}".`);
  } finally {
    setSavingCoverFor(null);
  }
}


async function saveManualCoverUrl(book: Book) {
  const url = manualCoverUrl[book.id]?.trim();

  if (!url || !userId || savingCoverFor !== null) return;

  try {
    const parsedUrl = new URL(url);

    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      setMessage("Please enter a valid image URL starting with http:// or https://.");
      return;
    }
  } catch {
    setMessage("Please enter a valid image URL.");
    return;
  }

  setSavingCoverFor(book.id);
  setMessage("");

  try {
    const { error } = await supabase
      .from("books")
      .update({
        custom_cover_url: url,
        custom_cover_path: null,
      })
      .eq("id", book.id)
      .eq("owner_id", userId);

    if (error) {
      setMessage(`Couldn't save the manual cover: ${error.message}`);
      return;
    }

    setBooks((current) =>
      current.map((item) =>
        item.id === book.id
          ? { ...item, custom_cover_url: url, custom_cover_path: null }
          : item
      )
    );

    setCoverSuggestions((current) => {
      const next = { ...current };
      delete next[book.id];
      return next;
    });

    setMessage(`Manual cover saved for "${book.title}".`);
  } finally {
    setSavingCoverFor(null);
  }
}


async function uploadBookCover(book: Book, file: File) {
  if (!userId || uploadingCoverFor !== null) return;

  if (!file.type.startsWith("image/")) {
    setMessage("Please choose an image file.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    setMessage("Please choose an image smaller than 5 MB.");
    return;
  }

  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeExtension = /^[a-z0-9]+$/.test(extension) ? extension : "jpg";
  const path = `${userId}/${book.id}-${Date.now()}.${safeExtension}`;

  setUploadingCoverFor(book.id);
  setMessage("");

  try {
    const { error: uploadError } = await supabase.storage
      .from("book-covers")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: true,
        contentType: file.type,
      });

    if (uploadError) {
      setMessage(`Couldn't upload the cover: ${uploadError.message}`);
      return;
    }

    const { error: updateError } = await supabase
      .from("books")
      .update({
        custom_cover_path: path,
        custom_cover_url: null,
      })
      .eq("id", book.id)
      .eq("owner_id", userId);

    if (updateError) {
      setMessage(`Image uploaded, but couldn't save it to the book: ${updateError.message}`);
      return;
    }

    
const { data: signedData, error: signedError } = await supabase.storage
  .from("book-covers")
  .createSignedUrl(path, 3600);

if (signedError) {
  setMessage(
    `Cover uploaded and saved, but couldn't display it yet: ${signedError.message}`
  );
  return;
}

setBooks((current) =>
  current.map((item) =>
    item.id === book.id
      ? {
          ...item,
          custom_cover_path: path,
          custom_cover_url: signedData.signedUrl,
        }
      : item
  )
);


    setCoverSuggestions((current) => {
      const next = { ...current };
      delete next[book.id];
      return next;
    });

    setMessage(`Cover uploaded for "${book.title}".`);
  } finally {
    setUploadingCoverFor(null);
  }
}


function skipCover(bookId: string) {
  setCoverSuggestions((current) => {
    const remaining = current[bookId] ?? [];

    if (remaining.length <= 1) {
      return current;
    }

    return {
      ...current,
      [bookId]: remaining.slice(1),
    };
  });
}


const readingVersionOptions = [
  "Physical copy",
  "Ebook",
  "Audiobook",
  "Library book",
  "Immersive reading",
];

async function saveReadingVersion(book: Book, version: string) {
  if (!userId) return;

  const { error } = await supabase
    .from("books")
    .update({ reading_version: version || null })
    .eq("id", book.id)
    .eq("owner_id", userId);

  if (error) {
    setMessage(`Couldn't save reading version: ${error.message}`);
    return;
  }

  setBooks((current) =>
    current.map((item) =>
      item.id === book.id
        ? { ...item, reading_version: version || null }
        : item
    )
  );

  setMessage(`Reading version updated for "${book.title}".`);
}

  const duplicateBook = useMemo(() => {
    const title = normalizeKey(newTitle);
    if (!title) return null;

    const author = normalizeKey(newAuthor);

    return (
      books.find(
        (book) =>
          normalizeKey(book.title) === title &&
          (author === "" || normalizeKey(book.author) === author)
      ) ?? null
    );
  }, [books, newTitle, newAuthor]);

  const counts = {
    all: books.length,
    reading: books.filter((book) => book.status === "Reading").length,
    rereading: books.filter((book) => book.status === "Rereading").length,
    read: books.filter((book) => book.status === "Read").length,
    wishlist: books.filter((book) => book.status === "Want to read").length,
    stopped: books.filter((book) => book.status === "Stopped reading").length,
  };

  async function addFromSearch(result: OLResult) {
    if (!userId || isSaving) return;

    const title = result.title.trim();
    const author = (result.author ?? "").trim() || "Unknown author";

    const already = books.some(
      (book) =>
        normalizeKey(book.title) === normalizeKey(title) &&
        normalizeKey(book.author) === normalizeKey(author)
    );

    if (
      already &&
      !window.confirm(`"${title}" is already in your library. Add it again anyway?`)
    ) {
      return;
    }

    setIsSaving(true);
    setSearchMessage("");
    setMessage("");

    const { data, error } = await supabase
      .from("books")
      .insert({
        owner_id: userId,
        title: title.slice(0, 300),
        author: author.slice(0, 300),
        status: searchStatus,
        rating: 0,
        cover_id: result.cover_id,
      })
      .select("id, title, author, status, rating, genre, notes, cover_id, custom_cover_url, custom_cover_path, reading_version, total_pages, current_page")
      .single();

    if (error || !data) {
      setIsSaving(false);
      setSearchMessage(`Couldn't add the book: ${error?.message ?? "unknown error"}`);
      return;
    }

    if (searchStatus === "Reading") {
      const problem = await startReadingToday(data.id);
      if (problem) console.error("Couldn't set the start date:", problem);
    }

    setIsSaving(false);

    setBooks((current) => [
      decorateBook({
        id: data.id,
        title: data.title,
        author: data.author,
        status: data.status as BookStatus,
        rating: data.rating,
        genre: data.genre,
        coverId: data.cover_id,
        custom_cover_url: data.custom_cover_url,
        custom_cover_path: data.custom_cover_path,
        reading_version: data.reading_version,
        notes: data.notes,
        total_pages: data.total_pages,
        current_page: data.current_page,
      }),
      ...current,
    ]);

    setSearchMessage(`"${title}" was added to your library. You can search for another.`);
  }

  async function addBook(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!userId || isSaving) return;

  const title = newTitle.trim();
  const author = newAuthor.trim() || "Unknown author";

  if (!title) {
    setMessage("Please enter a book title.");
    return;
  }

  const alreadyHave = books.some(
    (book) =>
      normalizeKey(book.title) === normalizeKey(title) &&
      (newAuthor.trim() === "" ||
        normalizeKey(book.author) === normalizeKey(author))
  );

  if (
    alreadyHave &&
    !window.confirm(
      `"${title}" is already in your library. Add it again anyway?`
    )
  ) {
    return;
  }

  setIsSaving(true);
  setMessage("");

  const { data, error } = await supabase
    .from("books")
    .insert({
  owner_id: userId,
  title,
  author,
  status: newStatus,
  rating: newRating,
  genre: newGenre.trim() || null,
  notes: newNotes.trim() || null,
})
    .select("id, title, author, status, rating, genre, notes, cover_id, custom_cover_url, reading_version, total_pages, current_page")
    .single();

  setIsSaving(false);

  if (error) {
    setMessage(`Couldn't save your book: ${error.message}`);
    return;
  }

    if (newReadings.length > 0) {
    const { error: readingsError } = await supabase
      .from("book_readings")
      .insert(
        newReadings.map((reading) => ({
          book_id: data.id,
          owner_id: userId,
          start_date: reading.start_date,
          end_date: reading.end_date,
        }))
      );

    if (readingsError) {
      console.error("Couldn't save reading dates:", readingsError.message);
    }
  }

  setBooks((current) => [
    decorateBook({
      id: data.id,
      title: data.title,
      author: data.author,
      status: data.status as BookStatus,
      reading_version: data.reading_version,
      rating: data.rating,
      genre: data.genre,
      coverId: data.cover_id,
      custom_cover_url: data.custom_cover_url,
      notes: data.notes,
      total_pages: data.total_pages,
      current_page: data.current_page,
    }),
    ...current,
  ]);

  setFilter("All books");
  setSearch("");
  setNewTitle("");
  setNewAuthor("");
  setNewStatus("Want to read");
  setNewRating(0);
  setNewGenre("");
  setNewNotes("");
  setNewReadings([]);
  setIsAddFormOpen(false);
  setMessage(`"${title}" was added to your bookshelf.`);
}

function startEditing(book: Book) {
  setEditingBookId(book.id);
  setEditTitle(book.title);
  setEditAuthor(book.author);
  setEditStatus(book.status);
  setEditRating(book.rating);
  setEditCoverFile(null);
  setEditRemoveCover(false);
  setEditCoverUrl("");
  
setEditTotalPages(
  book.total_pages == null ? "" : String(book.total_pages)
);
setEditCurrentPage(String(book.current_page ?? 0));
  setEditGenre(book.genre ?? "");
  setEditNotes(book.notes ?? "");
  setMessage("");
}

function cancelEditing() {
  setEditingBookId(null);
  setEditTitle("");
  setEditAuthor("");
  setEditStatus("Want to read");
  setEditRating(0);
  setEditGenre("");
  setEditNotes("");
  setEditCoverUrl("");
}

async function saveBookEdits(
  event: React.FormEvent<HTMLFormElement>
) {
  event.preventDefault();

  if (!editingBookId || !userId) return;
    const previousStatus = books.find((item) => item.id === editingBookId)?.status;

  const title = editTitle.trim();
  const author = editAuthor.trim() || "Unknown author";

  if (!title) {
    setMessage("Please enter a book title.");
    return;
  }

  setIsSaving(true);
  setMessage("");

  let customCoverUrl: string | null = 
    books.find((item) => item.id === editingBookId)?.custom_cover_url ?? null;

  if (editRemoveCover) customCoverUrl = null;

  if (editCoverFile) {
    try {
      customCoverUrl = await uploadCover (editCoverFile, userId);
    } catch (oploadError) {
      setIsSaving(false);
      setMessage(
        oploadError instanceof Error
          ? oploadError.message 
          : "Couldn't upload the cover."
      );
      return;
    }
  }
    const typedCoverUrl = editCoverUrl.trim();

    if (!editCoverFile && typedCoverUrl) {
      let validUrl = false;

      try {
        validUrl =
          new URL(typedCoverUrl).protocol === "https:" &&
          typedCoverUrl.length <= 2000;
      } catch {
        validUrl = false;
      }

      if (!validUrl) {
        setMessage("The cover link must be a valid address starting with https://");
        setIsSaving(false);
        return;
      }

      customCoverUrl = typedCoverUrl;
    }
  const { data, error } = await supabase
    .from("books")
    .update({
      title,
      author,
      status: editStatus,
      rating: editRating,
      genre: editGenre.trim() || null,
      notes: editNotes.trim() || null,
      total_pages:
       editTotalPages.trim() === ""
        ? null
        : Number(editTotalPages),
        current_page: Number(editCurrentPage || 0),
      custom_cover_url: customCoverUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("id", editingBookId)
    .eq("owner_id", userId)
    .select("id, title, author, status, rating, genre, notes, cover_id, custom_cover_url, reading_version, total_pages, current_page")
    .single();

  setIsSaving(false);

  if (error) {
    setMessage(`Couldn't update your book: ${error.message}`);
    return;
  }
    if (previousStatus !== "Reading" && editStatus === "Reading") {
    const problem = await startReadingToday(editingBookId);
    if (problem) console.error("Couldn't set the start date:", problem);
  }
    if (newStatus === "Reading") {
    const problem = await startReadingToday(data.id);
    if (problem) console.error("Couldn't set the start date:", problem);
  }

setBooks((current) =>
  current.map((book) =>
    book.id === data.id
      ? decorateBook({
          id: data.id,
          title: data.title,
          author: data.author,
          status: data.status as BookStatus,
          reading_version: data.reading_version,
          rating: data.rating,
          genre: data.genre,
          coverId: data.cover_id,
          custom_cover_url: data.custom_cover_url,
          notes: data.notes,
          total_pages: data.total_pages,
          current_page: data.current_page,
        })
      : book
  )
);


  cancelEditing();
  setMessage(`"${data.title}" was updated successfully.`);
}


  async function removeBook(book: Book) {
    if (!userId) return;

    const confirmed = window.confirm(
      `Remove "${book.title}" from your bookshelf?`
    );
    if (!confirmed) return;

    setMessage("");

    const { error } = await supabase
      .from("books")
      .delete()
      .eq("id", book.id)
      .eq("owner_id", userId);

    if (error) {
      setMessage(`Couldn't remove the book: ${error.message}`);
      return;
    }

    setBooks((current) => current.filter((item) => item.id !== book.id));
    setMessage(`"${book.title}" was removed.`);
  }

      async function savePage(book: Book, text: string) {
    if (!userId) return false;

    const value = Number(text);
    const max = book.total_pages ?? 0;

    if (text.trim() === "" || !Number.isInteger(value) || value < 0 || (max > 0 && value > max)) {
      setMessage(`Please enter a page between 0 and ${max}.`);
      return false;
    }

    if (value === book.current_page) return true;

    const { error } = await supabase
      .from("books")
      .update({ current_page: value })
      .eq("id", book.id)
      .eq("owner_id", userId);

    if (error) {
      setMessage(`Couldn't save your page: ${error.message}`);
      return false;
    }

    setBooks((current) =>
      current.map((item) => (item.id === book.id ? { ...item, current_page: value } : item))
    );
    return true;
  }

    async function finishReading(book: Book) {
    if (!userId) return;

    if (!window.confirm(`Mark "${book.title}" as finished today?`)) return;

    const problem = await finishReadingToday(book.id, book.total_pages);

    if (problem) {
      setMessage(`Couldn't finish the book: ${problem}`);
      return;
    }

    setBooks((current) =>
      current.map((item) =>
        item.id === book.id
          ? { ...item, status: "Read", current_page: book.total_pages ?? item.current_page }
          : item
      )
    );
    setMessage(`"${book.title}" is finished. Congratulations!`);
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(`Couldn't sign out: ${error.message}`);
      return;
    }

    router.replace("/login");
  }

  return (
    <main className="relative min-h-screen bg-[#F8F5EE] text-[#453B32]">
      <Link
  href="/cinema"
  className="absolute right-4 top-4 z-20 rounded-full bg-[#8E1F2F] px-4 py-2 text-sm font-medium text-white shadow-md hover:bg-[#A62A3C]"
>
  🎬 Cinema
</Link>
      <div className="mx-auto flex min-h-screen max-w-7xl">
        <aside className="hidden w-64 shrink-0 border-r border-[#E9E0D2] bg-[#F2EDE3] p-7 md:block">
          <div className="mb-12">
            <div className="mb-2 text-3xl">☕</div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight">
              The Reading Nook
            </h1>
            <p className="mt-2 text-sm italic text-[#897A68]">
              A little home for your books
            </p>
          </div>

          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#A29481]">
            Your library
          </p>
          <nav className="space-y-2">
            {["All books", "Reading", "Rereading", "Read", "Want to read", "Stopped reading"].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm transition ${
                  filter === item
                    ? "bg-[#E3D8C5] font-medium text-[#554533]"
                    : "text-[#827462] hover:bg-[#EAE2D5]"
                }`}
              >
                <span>
                  {item === "All books"
                    ? "▤"
                    : item === "Reading"
                      ? "◷"
                    :item === "Rereading"
                      ? "↻"
                      : item === "Read"
                        ? "✓"
                        : item === "Stopped reading"
                        ? "✕"
                        : "♡"}
                </span>
                {item}
              </button>
            ))}
          </nav>

          <div className="mt-12 rounded-2xl bg-[#E5DCCB] p-5">
            <div className="mb-3 text-2xl">🌿</div>
            <p className="font-serif text-lg">A room of your own</p>
            <p className="mt-2 text-sm leading-6 text-[#827462]">
              Every book holds a world. Keep the ones you love close.
            </p>
          </div>
        </aside>

        <section className="min-w-0 flex-1 p-5 sm:p-8 lg:p-12">
<header className="mb-10 flex flex-wrap items-start justify-between gap-4">
  <div>
    <p className="mb-2 text-sm text-[#9B866A]">
      YOUR PERSONAL LIBRARY
    </p>
    <h2 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">
      A shelf of stories.
    </h2>
    <p className="mt-3 text-[#8C7D6A]">
      A quiet place for every book and every thought.
    </p>
  </div>
  <img
    src="/decorations/girloncouch.png"
    alt=""
    className="ml-24 -mt-12 w-100 h-auto self-start object-contain"
    />

  <div className="flex flex-wrap items-start gap-2">
    
<Link
  href="/stats"
  className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
>
  Reading Stats ✨
</Link>

            <Link
      href="/friends"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Friends 🫱🏻‍🫲🏼
    </Link>
    
    <Link
      href="/lists"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Lists 🧾
    </Link>
    <Link
      href="/library"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Library 🏫
    </Link>

     <Link
      href="/films"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Films 🍿
    </Link>

    <Link
      href="/authors"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Authors ✍🏼
    </Link>

    <Link
      href="/series"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Series 📚
    </Link>

        <Link
      href="/dream-library"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Dream library 💭
    </Link>
    
    <Link
      href="/challenges"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Challenges 🎉
    </Link>

    
        <Link
      href="/calendar"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      Reading calendar 🗓️
    </Link>
    
    <Link
       href="/book-clubs"
       className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
     >
      Book clubs 👥
    </Link>

    <Link
      href="/surveys"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
      >
        My Book Surveys 📋
      </Link>
    
        <Link
      href="/profile"
      className="rounded-full border border-[#D8CCBA] px-4 py-3 text-sm text-[#75634D] transition hover:bg-[#EEE6D9]"
    >
      My profile 🪪
    </Link>

    <button
      type="button"
      onClick={() => {
        setAddMode("search");
        setSearchMessage("");
        setIsAddFormOpen(true);
      }}
      disabled={isSaving || isLoading}
      className="rounded-full bg-[#75634D] px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#5D4C39] disabled:opacity-60"
    >
      + Add a book
    </button>
  </div>
</header>

<MessageAlerts />
<CurrentClubReads />
<SeriesCelebration />
<SeriesBoosts />


            <PollNotifications />
          <div className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-6">
            <StatCard label="Total books" value={counts.all} icon="📚" />
            <StatCard label="Currently reading" value={counts.reading} icon="☕" />
            <StatCard label="Rereading" value={counts.rereading} icon="↻" />
            <StatCard label="Finished" value={counts.read} icon="🧸" />
            <StatCard label="In your library" value={counts.wishlist} icon="𓍢ִ໋🀦" />
            <StatCard label="Parted ways" value={counts.stopped} icon="🪦" />
          </div>

{isAddFormOpen && (
  <div className="mb-8 rounded-2xl border border-[#E4D9C8] bg-white/80 p-6 shadow-sm sm:p-8">
    <div className="mb-6 flex items-start justify-between gap-4">
      <div>
        <p className="text-sm text-[#9B866A]">A NEW STORY</p>
        <h3 className="mt-1 font-serif text-2xl">Add a book to your shelf</h3>
        <p className="mt-2 text-sm text-[#8C7D6A]">
          Every great reading journey starts somewhere.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setIsAddFormOpen(false)}
        className="rounded-full px-3 py-1 text-sm text-[#837461] hover:bg-[#F0E9DC]"
      >
        Cancel
      </button>
    </div>

    {addMode === "search" && (
      <div className="space-y-4">
        <label className="block text-sm font-medium">
          Add it as
          <select
            value={searchStatus}
            onChange={(event) => setSearchStatus(event.target.value as BookStatus)}
            className="mt-1 w-full rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 font-normal sm:max-w-xs"
          >
            <option value="Want to read">Want to read</option>
            <option value="Reading">Currently reading</option>
            <option value="Read">Finished reading</option>
          </select>
        </label>

        <OpenLibrarySearch actionLabel="Add" onPick={addFromSearch} busy={isSaving} />

        {searchMessage && (
          <p role="status" className="rounded-xl bg-[#F0F6EA] p-3 text-sm text-[#556B4A]">
            {searchMessage}
          </p>
        )}

        <button
          type="button"
          onClick={() => setAddMode("manual")}
          className="rounded-full border border-[#D8CCBA] px-5 py-3 text-sm text-[#75634D] hover:bg-[#EEE6D9]"
        >
          Can&apos;t find it? Add it manually
        </button>
      </div>
    )}

    {addMode === "manual" && (
      <button
        type="button"
        onClick={() => setAddMode("search")}
        className="mb-4 text-sm underline"
      >
        ← Back to search
      </button>
    )}

    <form 
    onSubmit={addBook}
    className={addMode === "manual" ? "space-y-5" : "hidden"}
    >
      <div>
        <label htmlFor="book-title" className="mb-2 block text-sm font-medium">
          Book title *
        </label>
        <input
          id="book-title"
          required
          autoFocus
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="e.g. The Secret Garden"
          className="w-full rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 outline-none focus:border-[#9B866A]"
        />
      </div>

      <div>
        <label htmlFor="book-author" className="mb-2 block text-sm font-medium">
          Author
        </label>
        <input
          id="book-author"
          value={newAuthor}
          onChange={(event) => setNewAuthor(event.target.value)}
          placeholder="e.g. Frances Hodgson Burnett"
          className="w-full rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 outline-none focus:border-[#9B866A]"
        />
      </div>

      {duplicateBook && (
        <p
          role="status"
          className="rounded-xl border border-[#E4D2A8] bg-[#FFF8E6] p-3 text-sm text-[#7A5B1E]"
        >
          You already have &quot;{duplicateBook.title}&quot; by{" "}
          {duplicateBook.author} in your library ({duplicateBook.status}).
          Check your shelf before adding it again.
        </p>
      )}
      
      <div>
        <label htmlFor="book-status" className="mb-2 block text-sm font-medium">
          Reading status
        </label>
        <select
          id="book-status"
          value={newStatus}
          onChange={(event) => setNewStatus(event.target.value as BookStatus)}
          className="w-full rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 outline-none focus:border-[#9B866A]"
        >
          <option value="Want to read">Want to read</option>
          <option value="Reading">Currently reading</option>
          <option value="Read">Finished reading</option>
          <option value="Stopped reading">Stopped reading</option>
        </select>
      </div>

            <div>
        <p className="mb-2 block text-sm font-medium">Your rating</p>
        <StarRating value={newRating} onChange={setNewRating} />
      </div>

            <div>
        <p className="mb-2 block text-sm font-medium">
          Reading dates{" "}
          <span className="font-normal text-[#9B8B78]">(optional)</span>
        </p>
        <ReadingDatesDraft value={newReadings} onChange={setNewReadings} />
      </div>

      <div>
        <label htmlFor="book-genre" className="mb-2 block text-sm font-medium">
          Genre <span className="font-normal text-[#9B8B78]">(optional)</span>
        </label>
        <input
          id="book-genre"
          value={newGenre}
          onChange={(event) => setNewGenre(event.target.value)}
          placeholder="e.g. Fantasy, Mystery, Romance"
          className="w-full rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 outline-none focus:border-[#9B866A]"
        />
      </div>

      <div>
        <label htmlFor="book-notes" className="mb-2 block text-sm font-medium">
          Personal notes <span className="font-normal text-[#9B8B78]">(optional)</span>
        </label>
        <textarea
          id="book-notes"
          value={newNotes}
          onChange={(event) => setNewNotes(event.target.value)}
          placeholder="Thoughts, favorite moments, or things you want to remember..."
          rows={4}
          className="w-full resize-y rounded-xl border border-[#E4D9C8] bg-[#FDFBF7] px-4 py-3 outline-none focus:border-[#9B866A]"
        />
      </div>

      <div className="flex flex-wrap gap-3 pt-2">
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-full bg-[#75634D] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#5D4C39] disabled:opacity-60"
        >
          {isSaving ? "Saving..." : "Save to my shelf"}
        </button>

        <button
          type="button"
          onClick={() => setIsAddFormOpen(false)}
          className="rounded-full border border-[#D8CCBA] px-6 py-3 text-sm text-[#75634D] hover:bg-[#EEE6D9]"
        >
          Cancel
        </button>
      </div>
    </form>
  </div>
)}

          {message && (
            <p
              role="status"
              className="mb-6 rounded-xl border border-[#E4D9C8] bg-white/70 p-4 text-sm"
            >
              {message}
            </p>
          )}

          <TbrCard
  refreshKey={`${books.length}-${counts.reading}-${counts.rereading}-${counts.read}-${counts.wishlist}-${counts.stopped}-${editingBookId ?? "idle"}`}
  onLibraryChanged={() => {
    if (userId) void loadBooks(userId);
  }}
/>

          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-serif text-2xl">Your bookshelf</h3>
              <p className="mt-1 text-sm text-[#9B8B78]">
                A collection that is yours alone.
              </p>
            </div>
            <label className="flex w-full max-w-xs items-center gap-2 rounded-full border border-[#E4D9C8] bg-white/70 px-4 py-3">
              <span className="text-[#A0917D]">⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a book or author..."
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#B0A392]"
              />
            </label>
          </div>

          <div className="mb-6 flex flex-wrap gap-2">
            {["All books", "Reading", "Rereading", "Read", "Want to read", "Stopped reading"].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  filter === item
                    ? "border-[#75634D] bg-[#75634D] text-white"
                    : "border-[#E3D8C8] bg-white/50 text-[#837461] hover:bg-[#EEE6D9]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {(filter === "Read" || filter === "Rereading") && (
  <div className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#837461]">
    <label htmlFor="date-order">Sort by reading date:</label>
    <select
      id="date-order"
      value={dateOrder}
      onChange={(event) =>
        setDateOrder(event.target.value as "newest" | "oldest")
      }
      className="rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#4A3B2B] outline-none focus:border-[#8B6F47]"
    >
      <option value="newest">Most recent first</option>
      <option value="oldest">Oldest first</option>
    </select>
  </div>
)}

{(filter === "Reading" || filter === "Want to read" || filter === "Stopped reading") && (
  <p className="mb-6 text-sm text-[#9B8B78]">Sorted alphabetically (A–Z)</p>
)}
{filter === "Stopped reading" && (
  <div className="mb-6 rounded-2xl border border-[#E4D9C8] bg-[#FBF6EC] p-5">
    <p className="text-xl">🪦</p>
    <p className="mt-2 font-serif text-lg">The did-not-finish shelf</p>
    <p className="mt-1 text-sm leading-6 text-[#756B5D]">
      I have parted ways with these books for my mental health, and because
      life is too short to finish books that aren&apos;t it.
    </p>
  </div>
)}
          {isLoading ? (
            <div className="rounded-2xl border border-dashed border-[#DCCFBD] p-12 text-center">
              <div className="mb-3 text-3xl">📖</div>
              <p className="font-serif text-xl">Opening your bookshelf...</p>
            </div>
          ) : filteredBooks.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredBooks.map((book) => (
                <article
                  key={book.id}
                  className="group rounded-2xl border border-[#EBE2D5] bg-white/70 p-4 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-[#6D5940]/5"
                >
                  
                  <Link
  href={`/books/${book.id}`}
  className="relative flex h-48 items-center justify-center overflow-hidden rounded-xl shadow-inner"
  style={{ backgroundColor: book.color }}
>
  {(() => {
    const coverSrc = book.custom_cover_url
      ? book.custom_cover_url
      : book.coverId != null
        ? `https://covers.openlibrary.org/b/id/${book.coverId}-M.jpg`
        : null;

    if (!coverSrc) return null;

    return (
      <>
        <img
          src={coverSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-125 object-cover blur-xl"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-black/10" aria-hidden="true" />
        <img
          src={coverSrc}
          alt={`Cover of ${book.title}`}
          className="relative h-full w-full object-contain drop-shadow-lg"
          loading="lazy"
        />
      </>
    );
  })()}

  {!book.custom_cover_url && book.coverId == null && (
      <div
      className="flex h-36 w-28 flex-col items-center justify-center border border-white/50 px-3 text-center text-white shadow-lg"
      style={{ backgroundColor: book.color }}
    >
      <span className="mb-3 text-xs tracking-[0.3em] opacity-80">
        ✦ ✦ ✦
      </span>
      <span className="font-serif text-3xl">{book.initials}</span>
      <span className="mt-3 text-xs tracking-widest opacity-80">
        A STORY
      </span>
    </div>
  )}
</Link>

                   

{book.coverId == null &&
  !book.custom_cover_url &&
  !book.custom_cover_path && (
  <div className="mt-3 rounded-xl border border-[#DCCFBD] bg-[#FBF8F2] p-3">
    {(coverSuggestions[book.id]?.length ?? 0) > 0 && (
      <>
        <p className="mb-2 text-sm font-medium text-[#75634D]">
          Suggested cover — check the language and edition
        </p>

        <img
          src={`https://covers.openlibrary.org/b/id/${coverSuggestions[book.id][0]}-M.jpg`}
          alt={`Suggested cover for ${book.title}`}
          className="mb-3 h-36 w-auto rounded object-contain"
          loading="lazy"
        />

        <div className="relative z-10 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              skipCover(book.id);
            }}
            disabled={savingCoverFor !== null}
            className="cursor-pointer rounded-full border border-[#D8CCBA] bg-white px-4 py-2 text-sm text-[#75634D] hover:bg-[#EEE6D9] disabled:opacity-60"
          >
            Skip
          </button>

          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              approveCover(book);
            }}
            disabled={savingCoverFor !== null}
            className="cursor-pointer rounded-full bg-[#75634D] px-4 py-2 text-sm text-white hover:bg-[#5D4C39] disabled:opacity-60"
          >
            {savingCoverFor === book.id ? "Saving..." : "Use this cover"}
          </button>
        </div>
      </>
    )}

    <div className="mt-4 border-t border-[#DCCFBD] pt-3">
      <label
        htmlFor={`manual-cover-url-${book.id}`}
        className="mb-2 block text-sm font-medium text-[#75634D]"
      >
        { (coverSuggestions[book.id]?.length ?? 0) > 0
          ? "None of these covers is right? Paste an image URL"
          : "No suggested covers? Paste an image URL"}
      </label>

      <input
        id={`manual-cover-url-${book.id}`}
        type="url"
        value={manualCoverUrl[book.id] ?? ""}
        onChange={(event) =>
          setManualCoverUrl((current) => ({
            ...current,
            [book.id]: event.target.value,
          }))
        }
        placeholder="https://example.com/cover.jpg"
        className="w-full rounded-lg border border-[#D8CCBA] bg-white px-3 py-2 text-sm text-[#4A4035]"
      />

      <button
        type="button"
        onClick={() => saveManualCoverUrl(book)}
        disabled={
          !manualCoverUrl[book.id]?.trim() ||
          savingCoverFor !== null
        }
        className="mt-2 cursor-pointer rounded-full border border-[#D8CCBA] bg-white px-4 py-2 text-sm text-[#75634D] hover:bg-[#EEE6D9] disabled:opacity-60"
      >
        {savingCoverFor === book.id ? "Saving..." : "Save image URL"}
      </button>
    </div>

    <div className="mt-4 border-t border-[#DCCFBD] pt-3">
      <label
        htmlFor={`upload-cover-${book.id}`}
        className="mb-2 block text-sm font-medium text-[#75634D]"
      >
        Or upload a cover image from your computer
      </label>

      <input
        id={`upload-cover-${book.id}`}
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            void uploadBookCover(book, file);
          }

          event.currentTarget.value = "";
        }}
        disabled={uploadingCoverFor !== null}
        className="block w-full text-sm text-[#75634D] file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-[#75634D] file:px-4 file:py-2 file:text-white disabled:opacity-60"
      />

      {uploadingCoverFor === book.id && (
        <p className="mt-2 text-sm text-[#75634D]">
          Uploading cover...
        </p>
      )}
    </div>
  </div>
)}


    

{book.total_pages != null && book.total_pages > 0 && (
  <div className="mt-3">
    <div className="mb-1 flex items-center justify-between text-xs text-[#786B5D]">
      <span>Reading progress</span>
      <span>
        {Math.round(
          (book.current_page / book.total_pages) * 100
        )}%
      </span>
    </div>

    <div className="h-2 overflow-hidden rounded-full bg-[#E8DFD2]">
      <div
        className="h-full rounded-full bg-[#8A9A78] transition-all"
        style={{
          width: `${Math.min(
            100,
            Math.round(
              (book.current_page / book.total_pages) * 100
            )
          )}%`,
        }}
      />
    </div>

        {book.status === "Reading" ? (
      <label className="mt-1 flex items-center gap-1 text-xs text-[#786B5D]">
        Page
        <input
          key={`${book.id}-${book.current_page}`}
          type="number"
          min="0"
          max={book.total_pages}
          defaultValue={book.current_page}
          onBlur={(event) => {
            const input = event.currentTarget;
            void savePage(book, input.value).then((ok) => {
              if (!ok) input.value = String(book.current_page);
            });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          aria-label={`Current page of ${book.title}`}
          className="w-16 rounded-md border border-[#D8CCBA] bg-white px-2 py-0.5 text-xs"
        />
        of {book.total_pages}
      </label>
    ) : (
      <p className="mt-1 text-xs text-[#786B5D]">
        Page {book.current_page} of {book.total_pages}
      </p>
    )}
  </div>
)}


                  <div className="px-1 pb-1 pt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#F0E9DC] px-3 py-1 text-xs text-[#83715A]">
                        {book.status}
                      </span>
                      <button
                        onClick={() => removeBook(book)}
                        aria-label={`Remove ${book.title}`}
                        title="Remove book"
                        className="text-xs text-[#AA9A86] opacity-70 hover:text-red-700 hover:opacity-100"
                      >
                        Remove
                      </button>
                    </div>
                    <h4 className="font-serif text-xl font-medium">
                      {book.title}
                    </h4>
                    <p className="mt-1 text-sm text-[#968672]">
                      {book.author}
                    </p>

                    
<div className="mt-3">
  <label
    htmlFor={`reading-version-${book.id}`}
    className="mb-1 block text-sm font-medium text-[#75634D]"
  >
    Which version are you reading?
  </label>

  <select
    id={`reading-version-${book.id}`}
    value={book.reading_version ?? ""}
    onChange={(event) =>
      void saveReadingVersion(book, event.target.value)
    }
    className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm text-[#75634D] outline-none focus:border-[#9B866A]"
  >
    <option value="">Choose a version</option>
    {readingVersionOptions.map((version) => (
      <option key={version} value={version}>
        {version}
      </option>
    ))}
  </select>
</div>

                    
                    {book.genre && (
                      <span className="mt-3 inline-block rounded-full bg-[#E8E1D4] px-3 py-1 text-xs text-[#75634D]">
                        {book.genre}
                      </span>
                    )}

                    {book.notes && (
                      <div className="mt-3 rounded-xl bg-[#F8F5EE] p-3">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#9B866A]">
                          My reading notes
                        </p>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-[#756B5D]">
                          {book.notes}
                        </p>
                      </div>
                    )}
                    
<div
  className="mt-3 flex items-center gap-1 text-sm text-[#AA8650]"
  aria-label={`${book.rating} out of 5 stars`}
>
  {Array.from({ length: 5 }, (_, index) => {
    const fill = Math.max(0, Math.min(1, book.rating - index));

    return (
      <span
        key={index}
        className="relative inline-block"
        aria-hidden="true"
      >
        <span className="text-[#D8CEBD]">★</span>
        <span
          className="absolute inset-y-0 left-0 overflow-hidden text-[#AA8650]"
          style={{ width: `${fill * 100}%` }}
        >
          ★
        </span>
      </span>
    );
  })}
</div>

{editingBookId !== book.id && <ReadingDates key={'${book.id}-${book.status}'} bookId={book.id} />}

                    
                    {editingBookId === book.id && (
                      <form
                        onSubmit={saveBookEdits}
                        className="mt-4 space-y-4 rounded-2xl border border-[#E9E0D2] bg-[#FBF8F2] p-4"
                      >
                        <h3 className="font-serif text-lg text-[#75634D]">
                          Edit your book
                        </h3>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            Book title
                          </label>
                          <input
                            value={editTitle}
                            onChange={(event) =>
                              setEditTitle(event.target.value)
                            }
                            required
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#C8AE86]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            Author
                          </label>
                          <input
                            value={editAuthor}
                            onChange={(event) =>
                              setEditAuthor(event.target.value)
                            }
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#C8AE86]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            Reading status
                          </label>
                          <select
                            value={editStatus}
                            onChange={(event) =>
                              setEditStatus(event.target.value as BookStatus)
                            }
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                          >
                            <option value="Want to read">Want to read</option>
                            <option value="Reading">Reading</option>
                            <option value="Rereading">Rereading</option>  
                            <option value="Read">Read</option>
                            <option value="Stopped reading">Stopped reading</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            Rating
                          </label>
                          <select
                            value={editRating}
                            onChange={(event) =>
                              setEditRating(Number(event.target.value))
                            }
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                          >
                            <option value={0}>Not rated</option>
                            {Array.from({ length: 17 }, (_, index) => {
  const rating = 1 + index / 4;
  const ratingLabel = rating
    .toFixed(2)
    .replace(/0+$/, "")
    .replace(/\.$/, "");

  return (
    <option key={rating} value={rating}>
      {ratingLabel} {rating === 1 ? "star" : "stars"}
    </option>
  );
})}
                          </select>
                        </div>
                                  <CoverField
                          title={book.title}
                          customUrl={book.custom_cover_url ?? null}
                          coverId={book.coverId ?? null}
                          file={editCoverFile}
                          remove={editRemoveCover}
                          onFileChange={setEditCoverFile}
                          onRemoveChange={setEditRemoveCover}
                          url={editCoverUrl}
                          onUrlChange={setEditCoverUrl}
                        />

<ReadingDates bookId={book.id} editable />
<ClubBookLink bookId={book.id} />
<OwnershipField bookId={book.id} />

<div>
  <label className="mb-1 block text-sm font-medium">
    Total pages
  </label>
  <input
    type="number"
    min="1"
    value={editTotalPages}
    onChange={(event) =>
      setEditTotalPages(event.target.value)
    }
    placeholder="e.g. 320"
    className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
  />
</div>

<div>
  <label className="mb-1 block text-sm font-medium">
    Current page
  </label>
  <input
    type="number"
    min="0"
    value={editCurrentPage}
    onChange={(event) =>
      setEditCurrentPage(event.target.value)
    }
    placeholder="e.g. 126"
    className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
  />
</div>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            Genre
                          </label>
                          <input
                            value={editGenre}
                            onChange={(event) =>
                              setEditGenre(event.target.value)
                            }
                            placeholder="e.g. Fantasy, Romance"
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm text-[#75634D]">
                            My reading notes
                          </label>
                          <textarea
                            value={editNotes}
                            onChange={(event) =>
                              setEditNotes(event.target.value)
                            }
                            rows={4}
                            placeholder="Your thoughts about this book..."
                            className="w-full rounded-xl border border-[#DCCFBD] bg-white px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="rounded-xl bg-[#8B7355] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#75634D] disabled:opacity-50"
                          >
                            {isSaving ? "Saving..." : "Save changes"}
                          </button>

                          <button
                            type="button"
                            onClick={cancelEditing}
                            disabled={isSaving}
                            className="rounded-xl border border-[#DCCFBD] px-4 py-2 text-sm text-[#75634D] transition hover:bg-[#F0E8DB]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                                        {book.status === "Reading" && (
                      <button
                        type="button"
                        onClick={() => void finishReading(book)}
                        className="mr-2 mt-4 rounded-xl bg-[#65795A] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#536849]"
                      >
                        ✓ Finished reading
                      </button>
                    )}

                    <button
                    type="button"
                    onClick={() => startEditing(book)}
                    className="mt-4 rounded-xl border border-[#DCCFBD] px-4 py-2 text-sm font-medium text-[#75634D] transition hover:bg-[#F0E8DB]"
                    >
                      ✏️ Edit book
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#DCCFBD] p-12 text-center">
              <div className="mb-3 text-3xl">📖</div>
              <p className="font-serif text-xl">
                {search || filter !== "All books"
                  ? "No books found"
                  : "Your shelf is waiting"}
              </p>
              <p className="mt-2 text-sm text-[#968672]">
                {search || filter !== "All books"
                  ? "Try another search or filter."
                  : "Add your first book to begin your collection."}
              </p>
            </div>
          )}

          <footer className="mt-16 border-t border-[#E7DDCF] py-6 text-center text-sm text-[#A0917E]">
            Made with a little warmth and a love of stories.
          </footer>
        </section>
      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E9E0D2] bg-white/60 p-5">
      <div className="mb-4 text-xl">{icon}</div>
      <p className="text-sm text-[#93836F]">{label}</p>
      <p className="mt-1 font-serif text-3xl">{value}</p>
    </div>
  );
}