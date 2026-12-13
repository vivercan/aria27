import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/session";
import Senal from "./Senal";

export const metadata = { title: "Señal · ARIA27" };

export default async function SenalPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySession(token);
  if (!session) redirect("/");
  return (
    <Senal
      key={session.email}
      preferenceKey={`aria27.senal.${session.email.toLowerCase()}`}
    />
  );
}
