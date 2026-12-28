import { notFound } from "next/navigation";
import Draft from "./Draft";

export const dynamic = "force-dynamic";
export const metadata = { title: "Borrador · SOMA", robots: { index: false, follow: false } };

export default function Page() {
  if (process.env.SOMA_LOCAL_CATALOG !== "1") notFound();
  return <Draft />;
}
