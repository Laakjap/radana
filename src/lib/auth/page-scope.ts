// Studio pages: the same wall as the API (withClinic), with redirects instead of JSON.
import { redirect } from "next/navigation";
import { withClinic, requireStudioLogin } from "./clinic-scope";
import { HttpError } from "./errors";

export async function clinicPage() {
  try {
    return { ctx: await withClinic(), error: null };
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    if (e.status === 401) redirect("/studio");
    if (e.status === 409 || e.status === 404) redirect("/studio/choose");
    return { ctx: null, error: e.message };
  }
}

export async function loginPage() {
  try {
    return await requireStudioLogin();
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect("/studio");
    throw e;
  }
}
