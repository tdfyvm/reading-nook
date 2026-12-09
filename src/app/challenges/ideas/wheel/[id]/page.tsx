"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import WheelCard from "@/components/WheelCard";

function WheelContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  return (
    <main className="min-h-screen bg-[#F8F5EE] px-6 py-10 text-[#453B32]">
      <div className="mx-auto max-w-4xl">
        <Link href="/challenges/ideas" className="text-sm text-[#806b55] hover:text-[#4b3828]">
          ← Back to challenge ideas
        </Link>
        <div className="mt-6">
          <WheelCard id={params.id} onDeleted={() => router.push("/challenges/ideas")} />
        </div>
      </div>
    </main>
  );
}

export default function WheelPage() {
  return (
    <Suspense fallback={<main className="p-8">Loading...</main>}>
      <WheelContent />
    </Suspense>
  );
}