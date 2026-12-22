import { getAgenda, getTasks } from "@/lib/agenda";
import { route } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { toIcs } from "@/lib/calendar";

export const GET = route(async (request) => {
  await requireMember();
  const items = (await getAgenda(await getTasks())).filter((item) => !item.done);
  return new Response(toIcs(items, new URL(request.url).origin, new Date()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="medlegal-calendar.ics"',
      "Cache-Control": "private, no-store",
    },
  });
});
