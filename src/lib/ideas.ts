import { supabase } from "@/lib/supabase";

export type ChallengeOption = { id: string; title: string };

export async function loadChallengeOptions(): Promise<{
  options: ChallengeOption[];
  error: string;
}> {
  const { data, error } = await supabase.rpc("get_my_challenges");

  if (error) return { options: [], error: error.message };

  return {
    options: ((data ?? []) as ChallengeOption[]).map((item) => ({
      id: item.id,
      title: item.title,
    })),
    error: "",
  };
}

export const PASTELS = [
  "#F7C6C7", "#FBE0B5", "#FFF1B8", "#CDE8C6",
  "#BFE3E8", "#CFCBF0", "#EBCBEF", "#F9D1E3",
];