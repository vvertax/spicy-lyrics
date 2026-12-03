export async function EdgeIntake() { return new Response(null, { status: 503 }); }
export async function EdgeLookup(selector?: string) {
  if (selector === "config" && new URL(location.href).searchParams.has("winter")) {
    return Response.json({ pebbles: { enabled: true, cacheDays: 3 } });
  }
  return new Response(null, { status: 503 });
}