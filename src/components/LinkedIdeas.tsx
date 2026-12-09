"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import WheelCard from "@/components/WheelCard";
import ReadathonCard from "@/components/ReadathonCard";
import MarathonCard from "@/components/MarathonCard";

export default function LinkedIdeas({ challengeId }: { challengeId: string }) {
  const [wheels, setWheels] = useState<string[]>([]);
  const [readathons, setReadathons] = useState<string[]>([]);
  const [marathons, setMarathons] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data: w } = await supabase.from("challenge_wheels").select("id").eq("challenge_id", challengeId);
      const { data: r } = await supabase.from("readathons").select("id").eq("challenge_id", challengeId);
      const { data: m } = await supabase.from("reading_marathons").select("id").eq("challenge_id", challengeId);

      if (cancelled) return;
      setWheels((w ?? []).map((item) => item.id as string));
      setReadathons((r ?? []).map((item) => item.id as string));
      setMarathons((m ?? []).map((item) => item.id as string));
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [challengeId]);

  if (wheels.length + readathons.length + marathons.length === 0) return null;

  return (
    <div className="mt-6 space-y-6">
      {wheels.map((id) => <WheelCard key={id} id={id} embedded />)}
      {readathons.map((id) => <ReadathonCard key={id} id={id} embedded />)}
      {marathons.map((id) => <MarathonCard key={id} id={id} embedded />)}
      <p className="text-xs text-[#8C7D6A]">
        Only you see these. Other readers in the challenge don&apos;t.
      </p>
    </div>
  );
}