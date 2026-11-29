export async function EdgeIntake() { return new Response(null, { status: 503 }); }
export async function EdgeLookup(){return {ok:false,status:0,data:null};}