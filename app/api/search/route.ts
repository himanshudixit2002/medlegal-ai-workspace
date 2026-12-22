import { HttpError, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const GET = route(async (request) => {
  await requireMember();
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 200) throw new HttpError(400, "Search for 2 to 200 characters.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_records", { p_query: query, p_limit: 20 });
  if (error) throwDatabaseError(error);
  return Response.json(data);
});
