import { Suspense } from "react";
import CinemaPeople from "@/components/CinemaPeople";

export default function DirectorsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#1A1216] p-8 text-[#F3E6D0]">Loading...</main>}>
      <CinemaPeople role="director" />
    </Suspense>
  );
}