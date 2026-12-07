"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Answer = { text: string; username: string | null };

type Question = {
  id: string;
  question: string;
  position: number;
  answers: Answer[] | null;
};

type Survey = {
  phase: "not_set" | "upcoming" | "open" | "closed";
  end_date: string | null;
  opens_on: string | null;
  closes_on: string | null;
  is_owner: boolean;
  my_answered: boolean;
  response_count: number;
  member_count: number;
  questions: Question[];
};

const MAX_QUESTIONS = 15;

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ClubBookSurvey({
  clubBookId,
  isOwner,
}: {
  clubBookId: string;
  isOwner: boolean;
}) {
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [newQuestion, setNewQuestion] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc("get_club_survey", {
      p_club_book_id: clubBookId,
    });

    if (loadError) {
      setError("Couldn't load the survey: " + loadError.message);
    } else {
      setSurvey(data as Survey);
    }
    setLoading(false);
  }, [clubBookId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(
    action: () => PromiseLike<{ error: { message: string } | null }>,
    done: string
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");

    const { error: actionError } = await action();

    setBusy(false);

    if (actionError) {
      setError(actionError.message);
      return false;
    }

    setMessage(done);
    await load();
    return true;
  }

  async function saveQuestion(questionId: string | null, text: string, position: number) {
    if (!text.trim()) return;

    const ok = await run(
      () =>
        supabase.rpc("save_book_review_question", {
          p_club_book_id: clubBookId,
          p_question_id: questionId,
          p_question: text.trim(),
          p_position: position,
        }),
      "Question saved."
    );

    if (ok) {
      setNewQuestion("");
      setEditingId(null);
      setEditingText("");
    }
  }

  async function deleteQuestion(questionId: string) {
    if (!window.confirm("Delete this question?")) return;

    await run(
      () =>
        supabase.rpc("delete_book_review_question", { p_question_id: questionId }),
      "Question deleted."
    );
  }

  async function submit() {
    if (!survey) return;

    const missing = survey.questions.some((q) => !answers[q.id]?.trim());

    if (missing) {
      setError("Please answer every question.");
      return;
    }

    if (
      !window.confirm(
        "Send your answers? You can't change them afterwards."
      )
    ) {
      return;
    }

    await run(
      () =>
        supabase.rpc("submit_club_survey", {
          p_club_book_id: clubBookId,
          p_answers: survey.questions.map((q) => ({
            question_id: q.id,
            answer: answers[q.id].trim(),
          })),
        }),
      "Thanks, your answers are saved."
    );
  }

  if (loading) return null;
  if (!survey) {
    return error ? (
      <p role="alert" className="mt-3 text-xs text-red-700">
        {error}
      </p>
    ) : null;
  }

  const hasQuestions = survey.questions.length > 0;
  const locked = survey.response_count > 0;

  // Members only see a survey that has something to show
  if (!isOwner) {
    if (survey.phase === "not_set") return null;
    if (survey.phase === "closed" && !hasQuestions) return null;
    if (survey.phase === "upcoming" && survey.opens_on) {
      return (
        <p className="mt-4 text-xs text-[#8C7D6A]">
          Book survey opens on {formatDate(survey.opens_on)}.
        </p>
      );
    }
  }

  const status =
    survey.phase === "not_set"
      ? "Set an end date for this book. The survey opens a week before it and closes a week after."
      : survey.phase === "upcoming"
        ? `Opens ${formatDate(survey.opens_on as string)}, closes ${formatDate(survey.closes_on as string)}.`
        : survey.phase === "open"
          ? `Open until ${formatDate(survey.closes_on as string)}.`
          : `Closed on ${formatDate(survey.closes_on as string)}.`;

  const canAnswer =
    survey.phase === "open" && !survey.my_answered && hasQuestions;

  return (
    <div className="mt-4 rounded-xl border border-[#E4D9C8] bg-white p-4">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="font-serif text-lg">
          Book survey{" "}
          <span
            className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
              survey.phase === "open"
                ? "bg-green-100 text-green-800"
                : "bg-[#E8E1D4] text-[#75634D]"
            }`}
          >
            {survey.phase === "open"
              ? "Open"
              : survey.phase === "closed"
                ? "Closed"
                : survey.phase === "upcoming"
                  ? "Soon"
                  : "Not set"}
          </span>
        </span>
        <span className="text-sm underline">{open ? "Hide" : "Show"}</span>
      </button>

      <p className="mt-1 text-xs text-[#8C7D6A]">{status}</p>

      {open && (
        <div className="mt-4 space-y-4">
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-sm text-green-800">
              {message}
            </p>
          )}

          {survey.phase !== "not_set" && survey.phase !== "upcoming" && (
            <p className="text-xs text-[#8C7D6A]">
              {survey.response_count} of {survey.member_count} members answered.
            </p>
          )}

          {canAnswer && (
            <div className="space-y-4 rounded-lg bg-[#FAF5ED] p-4">
              <h4 className="font-medium">Your answers</h4>

              {survey.questions.map((question, index) => (
                <label key={question.id} className="block text-sm">
                  <span className="font-medium">
                    {index + 1}. {question.question}
                  </span>
                  <textarea
                    value={answers[question.id] ?? ""}
                    onChange={(event) =>
                      setAnswers((current) => ({
                        ...current,
                        [question.id]: event.target.value,
                      }))
                    }
                    maxLength={2000}
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-[#DCCFBD] bg-white p-3 font-normal"
                  />
                </label>
              ))}

              <p className="text-xs text-[#8C7D6A]">
                You can answer once and can&apos;t change your answers. After
                the survey closes, members see everyone&apos;s answers without
                names. The club owner sees who wrote what.
              </p>

              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy}
                className="rounded-full bg-[#65795A] px-5 py-2 text-sm text-white hover:bg-[#536849] disabled:opacity-50"
              >
                {busy ? "Sending..." : "Send my answers"}
              </button>
            </div>
          )}

          {survey.phase === "open" && survey.my_answered && (
            <p className="rounded-lg bg-[#F0F6EA] p-3 text-sm text-[#556B4A]">
              You&apos;ve answered. The summary appears when the survey closes
              on {formatDate(survey.closes_on as string)}.
            </p>
          )}

          {survey.phase === "open" && !hasQuestions && (
            <p className="text-sm italic text-[#8C7D6A]">
              No questions yet.
            </p>
          )}

          {survey.phase === "closed" && hasQuestions && (
            <div className="space-y-5">
              <h4 className="font-serif text-lg">Summary</h4>
              {survey.questions.map((question, index) => (
                <section key={question.id}>
                  <p className="text-sm font-medium">
                    {index + 1}. {question.question}
                  </p>
                  {(question.answers ?? []).length === 0 ? (
                    <p className="mt-1 text-sm italic text-[#8C7D6A]">
                      No answers.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {(question.answers ?? []).map((answer, i) => (
                        <li
                          key={i}
                          className="rounded-lg bg-[#FAF5ED] p-3 text-sm"
                        >
                          {answer.username && (
                            <p className="text-xs font-medium text-[#8C7D6A]">
                              {answer.username}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap leading-6">
                            {answer.text}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}

          {isOwner && (
            <div className="space-y-3 border-t border-[#EEE2D1] pt-4">
              <h4 className="font-medium">Questions (owner)</h4>

              {locked && (
                <p className="text-xs text-[#9B6A1F]">
                  Members have already answered, so the questions are locked.
                </p>
              )}

              {!hasQuestions && (
                <p className="text-sm text-[#8C7D6A]">
                  No questions yet. Add the first one below. Members see them
                  when the survey opens.
                </p>
              )}

              <ul className="space-y-2">
                {survey.questions.map((question) => (
                  <li key={question.id} className="rounded-lg bg-[#FAF5ED] p-3">
                    {editingId === question.id ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingText}
                          onChange={(event) => setEditingText(event.target.value)}
                          rows={2}
                          className="w-full rounded-lg border border-[#DCCFBD] bg-white p-2 text-sm"
                        />
                        <div className="flex gap-3 text-sm">
                          <button
                            type="button"
                            onClick={() =>
                              void saveQuestion(question.id, editingText, question.position)
                            }
                            disabled={busy || !editingText.trim()}
                            className="underline disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="underline"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="flex-1 text-sm">{question.question}</p>
                        {!locked && (
                          <div className="flex gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(question.id);
                                setEditingText(question.question);
                              }}
                              className="underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteQuestion(question.id)}
                              disabled={busy}
                              className="text-red-700 underline disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {!locked && survey.questions.length < MAX_QUESTIONS && (
                <div className="space-y-2">
                  <textarea
                    value={newQuestion}
                    onChange={(event) => setNewQuestion(event.target.value)}
                    rows={2}
                    placeholder="Write a question about this book..."
                    className="w-full rounded-lg border border-[#DCCFBD] bg-white p-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void saveQuestion(null, newQuestion, survey.questions.length)
                    }
                    disabled={busy || !newQuestion.trim()}
                    className="rounded-full bg-[#65795A] px-4 py-2 text-sm text-white disabled:opacity-50"
                  >
                    Add question
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}